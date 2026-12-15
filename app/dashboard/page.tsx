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
  const th = "py-2 pr-4 text-left text-sm font-medium text-muted";
  const td = "py-3 pr-4";

  return (
    <main className="mx-auto max-w-5xl space-y-8 p-6">
      <header className="flex items-center justify-between">
        <div>
          <p className="text-sm text-muted">ClientPilot</p>
          <h1 className="text-2xl font-semibold tracking-tight">{b.name}</h1>
        </div>
        <form action={signOut}><button className="text-sm text-muted hover:text-ink">Sign out</button></form>
      </header>
      <nav className="flex gap-6">
        {TABS.map((t) => (
          <Link key={t} href={`?tab=${t}`} aria-current={tab === t ? "page" : undefined}
            className={`border-b-2 pb-1 capitalize transition-colors ${tab === t ? "border-signal font-medium" : "border-transparent text-muted hover:text-ink"}`}>
            {t === "leads" ? "Leads & bookings" : t}
          </Link>
        ))}
      </nav>

      <div className="stack">
        <div key={tab} className="enter sheet p-8">
          {tab === "business" && <BusinessForm b={{ ...b, weekly_hours: hours }} />}
          {tab === "knowledge" && <KnowledgePanel businessId={b.id} sources={sources} />}
          {tab === "leads" && (
            <div className="space-y-10">
              <section>
                <h2 className="mb-2 text-lg font-medium">Leads</h2>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead><tr className="border-b border-line"><th className={th}>Name</th><th className={th}>Email</th><th className={th}>Phone</th><th className={th}>Intent</th><th className={th}>Budget</th><th className={th}>Timeline</th><th className={th}>Status</th></tr></thead>
                    <tbody className="divide-y divide-line">
                      {(leads ?? []).map((l) => (
                        <tr key={l.id}>
                          <td className={td}>{l.name ?? "—"}</td><td className={td}>{l.email ?? "—"}</td><td className={td}>{l.phone ?? "—"}</td>
                          <td className={td}>{l.intent ?? "—"}</td><td className={td}>{l.budget ?? "—"}</td><td className={td}>{l.timeline ?? "—"}</td>
                          <td className={td}>
                            <span className="inline-flex items-center gap-2">
                              <span className={`size-2 rounded-full ${l.qualified ? "bg-signal" : "bg-line"}`} />{l.qualified ? "Qualified" : "New"}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {!leads?.length && <p className="py-3 text-sm text-muted">No leads yet. They appear here once visitors chat with your widget.</p>}
              </section>
              <section>
                <h2 className="mb-2 text-lg font-medium">Bookings</h2>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead><tr className="border-b border-line"><th className={th}>Starts</th><th className={th}>Ends</th><th className={th}>Status</th><th className={th}>Payment</th></tr></thead>
                    <tbody className="divide-y divide-line">
                      {(bookings ?? []).map((k) => (
                        <tr key={k.id}>
                          <td className={td}>{fmt(k.starts_at, b.timezone)}</td><td className={td}>{fmt(k.ends_at, b.timezone)}</td>
                          <td className={td}>{k.status}</td><td className={td}>{k.payment_status}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {!bookings?.length && <p className="py-3 text-sm text-muted">No bookings yet.</p>}
              </section>
            </div>
          )}
          {tab === "embed" && (
            <section className="space-y-4">
              <p>Live widget: <a className="text-signal underline" href={link} target="_blank" rel="noreferrer">{link}</a></p>
              <pre className="overflow-x-auto rounded-xl bg-ink p-4 text-sm text-paper">{snippet}</pre>
              <CopyButton text={snippet} />
            </section>
          )}
        </div>
      </div>
    </main>
  );
}
