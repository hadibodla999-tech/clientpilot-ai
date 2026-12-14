import Link from "next/link";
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
    <main className="mx-auto max-w-3xl space-y-12 p-6 py-20">
      <section className="space-y-4 text-center">
        <h1 className="text-4xl font-semibold">ClientPilot AI</h1>
        <p className="text-lg text-gray-600">An AI assistant for your website that answers questions, qualifies leads and books calls.</p>
        <div className="flex justify-center gap-3">
          <Link href="/login" className="rounded bg-black px-4 py-2 text-white">Get started</Link>
          <Link href="/dashboard" className="rounded border px-4 py-2">Dashboard</Link>
          {demo && <Link href={`/widget/${demo}`} className="rounded border px-4 py-2">Live demo</Link>}
        </div>
      </section>
      <section className="grid gap-4 sm:grid-cols-3">
        {FEATURES.map(([title, text]) => (
          <div key={title} className="rounded border p-4">
            <h2 className="mb-1 font-medium">{title}</h2>
            <p className="text-sm text-gray-600">{text}</p>
          </div>
        ))}
      </section>
    </main>
  );
}
