import { embedText768 } from "@/lib/ai/gemini";
import { DeleteKnowledgeSchema, KnowledgeSchema } from "@/lib/schemas/api";
import { createClient } from "@/lib/supabase/server";

const SIZE = 800;
const OVERLAP = 100;

function chunk(text: string) {
  const clean = text.replace(/\s+/g, " ").trim();
  const out: string[] = [];
  for (let i = 0; i < clean.length; i += SIZE - OVERLAP) {
    out.push(clean.slice(i, i + SIZE));
    if (i + SIZE >= clean.length) break;
  }
  return out;
}

export async function POST(req: Request) {
  const parsed = KnowledgeSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Invalid request" }, { status: 400 });
  const { businessId, sourceTitle, content } = parsed.data;

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });

  // RLS limits this to the user's own businesses.
  const { data: business } = await supabase
    .from("businesses").select("id").eq("id", businessId).eq("owner_id", user.id).maybeSingle();
  if (!business) return Response.json({ error: "Business not found" }, { status: 404 });

  const pieces = chunk(content);
  const rows = await Promise.all(
    pieces.map(async (c) => ({
      business_id: businessId,
      source_title: sourceTitle,
      content: c,
      embedding: await embedText768(c),
    })),
  );
  const { error } = await supabase.from("knowledge_chunks").insert(rows);
  if (error) return Response.json({ error: "Insert failed" }, { status: 500 });
  return Response.json({ chunks: rows.length });
}

export async function DELETE(req: Request) {
  const parsed = DeleteKnowledgeSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Invalid request" }, { status: 400 });
  const { businessId, sourceTitle } = parsed.data;

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });

  // RLS limits the delete to the user's own businesses.
  const { error } = await supabase
    .from("knowledge_chunks").delete().eq("business_id", businessId).eq("source_title", sourceTitle);
  if (error) return Response.json({ error: "Delete failed" }, { status: 500 });
  return Response.json({ ok: true });
}
