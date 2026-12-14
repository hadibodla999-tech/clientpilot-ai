import { notFound } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import Chat from "./Chat";

export default async function Widget({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ paid?: string }>;
}) {
  const [{ slug }, { paid }] = await Promise.all([params, searchParams]);
  const { data: b } = await createAdminClient()
    .from("businesses").select("id, name, timezone, deposit_cents").eq("slug", slug).maybeSingle();
  if (!b) notFound();

  return (
    <main className="mx-auto flex h-screen max-w-md flex-col p-3">
      {paid === "1" && <p className="mb-2 rounded bg-green-100 p-2 text-sm text-green-800">Deposit received. Your booking is confirmed.</p>}
      {paid === "0" && <p className="mb-2 rounded bg-yellow-100 p-2 text-sm text-yellow-800">Payment canceled. Your slot is held but unpaid.</p>}
      <Chat businessId={b.id} name={b.name} timezone={b.timezone} depositCents={b.deposit_cents} />
    </main>
  );
}
