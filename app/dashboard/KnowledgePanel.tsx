"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";

export default function KnowledgePanel({
  businessId,
  sources,
}: {
  businessId: string;
  sources: { title: string; chunks: number }[];
}) {
  const router = useRouter();
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  async function call(method: "POST" | "DELETE", body: object) {
    setBusy(true);
    setMsg("");
    const res = await fetch("/api/knowledge", {
      method,
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ businessId, ...body }),
    });
    setBusy(false);
    if (!res.ok) return setMsg((await res.json().catch(() => null))?.error ?? "Request failed");
    router.refresh();
    return true;
  }

  async function add(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    if (await call("POST", { sourceTitle: f.get("title"), content: f.get("content") })) form.reset();
  }

  return (
    <div className="space-y-6">
      <form onSubmit={add} className="flex flex-col gap-4">
        <input name="title" required maxLength={200} placeholder="Source title (e.g. Pricing FAQ)" aria-label="Source title" className="field" />
        <textarea name="content" required rows={8} maxLength={100000} placeholder="Paste FAQ, pricing, policies…" aria-label="Content" className="field" />
        <button disabled={busy} className="btn self-start">
          {busy ? "Adding…" : "Add to knowledge base"}
        </button>
        {msg && <p role="alert" className="text-sm text-danger">{msg}</p>}
      </form>
      <ul className="divide-y divide-line border-t border-line">
        {sources.length === 0 && <li className="py-3 text-sm text-muted">No sources yet. Paste your first document above.</li>}
        {sources.map((s) => (
          <li key={s.title} className="flex items-center justify-between py-3">
            <span>{s.title} <span className="text-sm text-muted">{s.chunks} chunks</span></span>
            <button disabled={busy} onClick={() => call("DELETE", { sourceTitle: s.title })} className="text-sm text-danger hover:underline">
              Delete
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
