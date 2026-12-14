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
      <div className="sheet flex min-h-0 flex-1 flex-col gap-3 p-4">
      <h1 className="font-semibold tracking-tight">{b.name}</h1>
      {paid === "1" && <p role="status" className="rounded-xl bg-white p-2 text-sm text-ink shadow-[0_6px_14px_-8px_#11224a55]">Deposit received. Your booking is confirmed.</p>}
      {paid === "0" && <p role="status" className="rounded-xl bg-white p-2 text-sm text-brass shadow-[0_6px_14px_-8px_#11224a55]">Payment canceled. Your slot is held but unpaid.</p>}
      <Chat businessId={b.id} name={b.name} timezone={b.timezone} depositCents={b.deposit_cents} />
      </div>
    </main>
  );
}
