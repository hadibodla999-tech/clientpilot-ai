import { after } from "next/server";
import { generateText } from "ai";
import { z } from "zod";
import { chatModel, embedText768, extractModel } from "@/lib/ai/gemini";
import { limited } from "@/lib/rate-limit";
import { ChatSchema } from "@/lib/schemas/api";
import { createAdminClient } from "@/lib/supabase/admin";

export const maxDuration = 30;

// Output.object throws AI_NoOutputGeneratedError on Gemini 3, so parse raw JSON ourselves.
const ExtractSchema = z.object({
  name: z.string().nullable(), email: z.string().nullable(), phone: z.string().nullable(),
  intent: z.string().nullable(), budget: z.string().nullable(), timeline: z.string().nullable(),
});

export async function POST(req: Request) {
  try {
    return await handle(req);
  } catch (e) {
    const timedOut = e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError");
    return Response.json(
      { error: timedOut ? "The assistant took too long. Please try again." : "Something went wrong" },
      { status: timedOut ? 504 : 500 },
    );
  }
}

async function handle(req: Request) {
  if (limited(req)) return Response.json({ error: "Too many requests" }, { status: 429 });
  const parsed = ChatSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Invalid request" }, { status: 400 });
  const { businessId, messages, leadId } = parsed.data;

  const db = createAdminClient();
  const { data: business } = await db
    .from("businesses").select("id, name").eq("id", businessId).maybeSingle();
  if (!business) return Response.json({ error: "Business not found" }, { status: 404 });

  const last = messages.findLast((m) => m.role === "user");
  if (!last) return Response.json({ error: "No user message" }, { status: 400 });

  const { data: chunks, error } = await db.rpc("match_knowledge_chunks", {
    query_embedding: await embedText768(last.content),
    target_business_id: businessId,
    match_count: 4,
  });
  if (error) return Response.json({ error: "Search failed" }, { status: 500 });
  const context = (chunks ?? []).map((c: { content: string }) => c.content).join("\n---\n");

  // Lead row is written before replying so the returned id is always real.
  const ensureLead = async () => {
    const existing = leadId
      ? (await db.from("leads").select("id, qualified, name, email, phone, intent, budget, timeline").eq("id", leadId).eq("business_id", businessId).maybeSingle()).data
      : null;
    if (existing) return existing;
    const { data, error } = await db.from("leads").insert({ business_id: businessId }).select("id, qualified, name, email, phone, intent, budget, timeline").single();
    if (error) console.error("lead insert failed", error);
    return data;
  };

  const [{ text }, existingLead] = await Promise.all([
    generateText({
      model: chatModel(),
      system:
        `You are the assistant for ${business.name}. Answer in 1-3 short sentences using ONLY the context below. ` +
        `If the context does not answer, say you don't know and offer to take their details. ` +
        `Politely collect name, email, what they need, budget and timeline, then offer to book a call.\n\nContext:\n${context}`,
      messages,
      maxOutputTokens: 1024,
      // Thinking tokens count against maxOutputTokens and truncated replies mid-sentence.
      providerOptions: { google: { thinkingConfig: { thinkingLevel: "minimal" } } },
      abortSignal: AbortSignal.timeout(12_000),
    }),
    ensureLead(),
  ]);

  if (existingLead) {
    after(async () => {
      try {
        const { text: raw } = await generateText({
          model: extractModel(),
          system:
            "Extract lead details from the conversation. Return ONLY a raw JSON object, no markdown, with keys " +
            "name, email, phone, intent, budget, timeline. Each value is a string, or null if the visitor has not stated it.",
          messages: [...messages, { role: "assistant", content: text }],
          maxOutputTokens: 400,
          maxRetries: 0,
          providerOptions: { google: { thinkingConfig: { thinkingLevel: "minimal" } } },
          abortSignal: AbortSignal.timeout(8_000),
        });
        let json: unknown = null;
        try { json = JSON.parse(raw.replace(/^\s*```(?:json)?\s*|\s*```\s*$/g, "")); } catch {}
        const p = ExtractSchema.safeParse(json);
        if (!p.success) return void console.error("[extractLead] bad output:", raw);
        const output = p.data;
        // Later turns must not null out fields captured earlier.
        const lead = {
          name: output.name ?? existingLead.name,
          email: output.email ?? existingLead.email,
          phone: output.phone ?? existingLead.phone,
          intent: output.intent ?? existingLead.intent,
          budget: output.budget ?? existingLead.budget,
          timeline: output.timeline ?? existingLead.timeline,
        };
        const qualified = Boolean((lead.email || lead.phone) && (lead.intent || lead.budget || lead.timeline));
        const { error } = await db.from("leads")
          .update({ ...lead, qualified, raw_json: output }).eq("id", existingLead.id).eq("business_id", businessId);
        if (error) console.error("lead update failed", error);
      } catch (e) {
        console.error("[extractLead]", e);
      }
    });
  }

  return Response.json({
    reply: text,
    leadId: existingLead?.id ?? null,
    qualified: Boolean(existingLead?.qualified ?? false),
  });
}
