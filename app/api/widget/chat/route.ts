import { generateObject, generateText } from "ai";
import { chatModel, embedText768, extractModel } from "@/lib/ai/gemini";
import { limited } from "@/lib/rate-limit";
import { ChatSchema } from "@/lib/schemas/api";
import { LeadSchema } from "@/lib/schemas/lead";
import { createAdminClient } from "@/lib/supabase/admin";

export async function POST(req: Request) {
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

  const [{ text }, { object: lead }] = await Promise.all([
    generateText({
      model: chatModel(),
      system:
        `You are the assistant for ${business.name}. Answer in 1-3 short sentences using ONLY the context below. ` +
        `If the context does not answer, say you don't know and offer to take their details. ` +
        `Politely collect name, email, what they need, budget and timeline, then offer to book a call.\n\nContext:\n${context}`,
      messages,
    }),
    generateObject({
      model: extractModel(),
      schema: LeadSchema,
      system:
        "Extract lead details from the conversation. Use null for anything the visitor has not stated. " +
        "qualified is true only when contact info, a clear need, and budget or timeline are all given.",
      messages,
    }),
  ]);

  const row = { business_id: businessId, ...lead, raw_json: lead };
  const query = leadId
    ? db.from("leads").update(row).eq("id", leadId).eq("business_id", businessId)
    : db.from("leads").insert(row);
  const { data: saved } = await query.select("id").maybeSingle();
  if (!saved) return Response.json({ error: "Lead not saved" }, { status: 500 });

  return Response.json({ reply: text, leadId: saved.id, qualified: lead.qualified });
}
