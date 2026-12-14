import Link from "next/link";
import { redirect } from "next/navigation";
import { WeeklyHoursSchema } from "@/lib/schemas/api";
import { createClient } from "@/lib/supabase/server";
import { signOut } from "./actions";
import BusinessForm from "./BusinessForm";
import CopyButton from "./CopyButton";
import KnowledgePanel from "./KnowledgePanel";

const TABS = ["business", "knowledge", "leads", "embed"] as const;
const COLUMNS = "id, name, slug, timezone, slot_duration_mins, deposit_cents, weekly_hours";
const fmt = (iso: string, tz: string) => new Date(iso).toLocaleString("en-US", { timeZone: tz });

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab = "business" } = await searchParams;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  let { data: b } = await supabase.from("businesses").select(COLUMNS).limit(1).maybeSingle();
  if (!b) {
    // First visit: seed a Mon-Fri 9-5 business the owner can edit.
    const { data } = await supabase
      .from("businesses")
      .insert({
        owner_id: user.id, name: "My Business", slug: `biz-${crypto.randomUUID().slice(0, 8)}`,
        weekly_hours: Object.fromEntries([1, 2, 3, 4, 5].map((d) => [String(d), ["09:00", "17:00"]])),
      })
      .select(COLUMNS).single();
    b = data;
  }
  if (!b) throw new Error("Could not load business");

  const [{ data: chunks }, { data: leads }, { data: bookings }] = await Promise.all([
    supabase.from("knowledge_chunks").select("source_title").eq("business_id", b.id),
    supabase.from("leads").select("id, name, email, phone, intent, budget, timeline, qualified").eq("business_id", b.id).order("created_at", { ascending: false }),
    supabase.from("bookings").select("id, starts_at, ends_at, status, payment_status").eq("business_id", b.id).order("starts_at", { ascending: false }),
  ]);

  const counts = new Map<string, number>();
  (chunks ?? []).forEach((c) => counts.set(c.source_title ?? "Untitled", (counts.get(c.source_title ?? "Untitled") ?? 0) + 1));
  const sources = [...counts].map(([title, n]) => ({ title, chunks: n }));

  const hours = WeeklyHoursSchema.catch({}).parse(b.weekly_hours);
  const app = process.env.NEXT_PUBLIC_APP_URL;
  const link = `${app}/widget/${b.slug}`;
  const snippet = `<iframe src="${link}" style="width:400px;height:640px;border:0" title="${b.name} assistant"></iframe>`;
  const th = "p-2 text-left font-medium";

  return (
    <main className="mx-auto max-w-4xl space-y-6 p-6">
      <header className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">{b.name}</h1>
        <form action={signOut}><button className="text-sm underline">Sign out</button></form>
      </header>
      <nav className="flex gap-4 border-b">
        {TABS.map((t) => (
          <Link key={t} href={`?tab=${t}`} className={`pb-2 capitalize ${tab === t ? "border-b-2 border-black font-medium" : "text-gray-500"}`}>
            {t === "leads" ? "Leads & bookings" : t}
          </Link>
        ))}
      </nav>

      {tab === "business" && <BusinessForm b={{ ...b, weekly_hours: hours }} />}
      {tab === "knowledge" && <KnowledgePanel businessId={b.id} sources={sources} />}
      {tab === "leads" && (
        <div className="space-y-8">
          <section>
            <h2 className="mb-2 font-medium">Leads</h2>
            <table className="w-full text-sm">
              <thead><tr className="border-b"><th className={th}>Name</th><th className={th}>Email</th><th className={th}>Phone</th><th className={th}>Intent</th><th className={th}>Budget</th><th className={th}>Timeline</th><th className={th}>Status</th></tr></thead>
              <tbody>
                {(leads ?? []).map((l) => (
                  <tr key={l.id} className="border-b">
                    <td className="p-2">{l.name}</td><td className="p-2">{l.email}</td><td className="p-2">{l.phone}</td>
                    <td className="p-2">{l.intent}</td><td className="p-2">{l.budget}</td><td className="p-2">{l.timeline}</td>
                    <td className="p-2"><span className={`rounded px-2 py-0.5 ${l.qualified ? "bg-green-100 text-green-800" : "bg-gray-100"}`}>{l.qualified ? "Qualified" : "New"}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!leads?.length && <p className="p-2 text-sm text-gray-500">No leads yet.</p>}
          </section>
          <section>
            <h2 className="mb-2 font-medium">Bookings</h2>
            <table className="w-full text-sm">
              <thead><tr className="border-b"><th className={th}>Starts</th><th className={th}>Ends</th><th className={th}>Status</th><th className={th}>Payment</th></tr></thead>
              <tbody>
                {(bookings ?? []).map((k) => (
                  <tr key={k.id} className="border-b">
                    <td className="p-2">{fmt(k.starts_at, b.timezone)}</td><td className="p-2">{fmt(k.ends_at, b.timezone)}</td>
                    <td className="p-2">{k.status}</td><td className="p-2">{k.payment_status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!bookings?.length && <p className="p-2 text-sm text-gray-500">No bookings yet.</p>}
          </section>
        </div>
      )}
      {tab === "embed" && (
        <section className="space-y-4">
          <p>Live widget: <a className="underline" href={link} target="_blank">{link}</a></p>
          <pre className="overflow-x-auto rounded bg-gray-100 p-3 text-sm">{snippet}</pre>
          <CopyButton text={snippet} />
        </section>
      )}
    </main>
  );
}
