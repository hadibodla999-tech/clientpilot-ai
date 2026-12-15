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

  const { text } = await generateText({
    model: chatModel(),
    system:
      `You are the assistant for ${business.name}. Answer in 1-3 short sentences using ONLY the context below. ` +
      `If the context does not answer, say you don't know and offer to take their details. ` +
      `Politely collect name, email, what they need, budget and timeline, then offer to book a call.\n\nContext:\n${context}`,
    messages,
    maxOutputTokens: 350,
    providerOptions: { google: { thinkingConfig: { thinkingLevel: "low" } } },
    abortSignal: AbortSignal.timeout(12_000),
  });

  // Id is chosen here so the reply need not wait for the lead write.
  const id = leadId ?? crypto.randomUUID();
  after(async () => {
    const { object: lead } = await generateObject({
      model: extractModel(),
      schema: LeadSchema,
      system:
        "Extract lead details from the conversation. Use null for anything the visitor has not stated. " +
        "qualified is true only when contact info, a clear need, and budget or timeline are all given.",
      messages: [...messages, { role: "assistant", content: text }],
      abortSignal: AbortSignal.timeout(25_000),
    });
    const row = { business_id: businessId, ...lead, raw_json: lead };
    // shortcut: booking right after the first message could beat this insert, move to a queue if it bites.
    if (leadId) await db.from("leads").update(row).eq("id", leadId).eq("business_id", businessId);
    else await db.from("leads").insert({ id, ...row });
  });

  return Response.json({ reply: text, leadId: id });
}
