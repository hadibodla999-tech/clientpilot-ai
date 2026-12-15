import { after } from "next/server";
import { generateObject, generateText } from "ai";
import { chatModel, embedText768, extractModel } from "@/lib/ai/gemini";
import { limited } from "@/lib/rate-limit";
import { ChatSchema } from "@/lib/schemas/api";
import { LeadSchema } from "@/lib/schemas/lead";
import { createAdminClient } from "@/lib/supabase/admin";

export const maxDuration = 30;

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
      ? (await db.from("leads").select("id, qualified").eq("id", leadId).eq("business_id", businessId).maybeSingle()).data
      : null;
    if (existing) return existing;
    const { data, error } = await db.from("leads").insert({ business_id: businessId }).select("id, qualified").single();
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
      maxOutputTokens: 350,
      providerOptions: { google: { thinkingConfig: { thinkingLevel: "low" } } },
      abortSignal: AbortSignal.timeout(12_000),
    }),
    ensureLead(),
  ]);

  if (existingLead) {
    after(async () => {
      try {
        const { object: lead } = await generateObject({
          model: extractModel(),
          schema: LeadSchema,
          system:
            "Extract lead details from the conversation. Use null for anything the visitor has not stated. " +
            "qualified is true only when contact info, a clear need, and budget or timeline are all given.",
          messages: [...messages, { role: "assistant", content: text }],
          abortSignal: AbortSignal.timeout(8_000),
        });
        const { error } = await db.from("leads")
          .update({ ...lead, raw_json: lead }).eq("id", existingLead.id).eq("business_id", businessId);
        if (error) console.error("lead update failed", error);
      } catch (e) {
        console.error("lead extraction failed", e);
      }
    });
  }

  return Response.json({
    reply: text,
    leadId: existingLead?.id ?? null,
    qualified: Boolean(existingLead?.qualified ?? false),
  });
}
