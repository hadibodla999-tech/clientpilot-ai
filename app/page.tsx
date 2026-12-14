import Link from "next/link";
import Gyro from "@/components/Gyro";
import { createAdminClient } from "@/lib/supabase/admin";

const FEATURES = [
  ["Answers from your docs", "Upload FAQs once. The widget replies using only your knowledge base."],
  ["Qualifies every lead", "Name, contact, need, budget and timeline captured as validated JSON."],
  ["Books and collects deposits", "Visitors pick a free slot and pay a Stripe deposit in one flow."],
];

// Per-request: the demo link depends on DB contents, and build has no secrets.
export const dynamic = "force-dynamic";

async function demoSlug() {
  try {
    const { data } = await createAdminClient()
      .from("businesses").select("slug").order("created_at").limit(1).maybeSingle();
    return data?.slug;
  } catch {
    return undefined; // landing must render without a database
  }
}

export default async function Home() {
  const demo = await demoSlug();

  return (
    <main className="mx-auto flex min-h-screen max-w-6xl flex-col px-6 py-8">
      <header className="flex items-center justify-between">
        <span className="text-lg font-semibold tracking-tight">ClientPilot</span>
        <Link href="/login" className="text-sm text-muted hover:text-ink">Sign in</Link>
      </header>

      <section className="grid flex-1 items-center gap-10 py-12 md:grid-cols-2">
        <div className="space-y-6">
          <h1 className="text-5xl font-semibold leading-[1.05] tracking-tight md:text-6xl">
            A front desk for your website that never sleeps.
          </h1>
          <p className="max-w-md text-lg leading-relaxed text-muted">
            Visitors get answers from your own documents. The ones worth calling get booked, with a deposit if you want one.
          </p>
          <div className="flex flex-wrap gap-4 pt-2">
            <Link href="/login" className="btn">Get started</Link>
            {demo && <Link href={`/widget/${demo}`} className="btn btn-light">Try the live demo</Link>}
          </div>
        </div>
        <div className="flex justify-center"><Gyro /></div>
      </section>

      <section className="grid gap-8 border-t border-line pt-8 md:grid-cols-3">
        {FEATURES.map(([title, text]) => (
          <div key={title}>
            <h2 className="mb-1 font-medium">{title}</h2>
            <p className="max-w-xs text-sm leading-relaxed text-muted">{text}</p>
          </div>
        ))}
      </section>
    </main>
  );
}
