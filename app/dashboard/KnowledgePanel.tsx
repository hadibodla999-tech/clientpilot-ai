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
      <form onSubmit={add} className="flex flex-col gap-3">
        <input name="title" required maxLength={200} placeholder="Source title (e.g. Pricing FAQ)" className="rounded border p-2" />
        <textarea name="content" required rows={8} maxLength={100000} placeholder="Paste FAQ, pricing, policies…" className="rounded border p-2" />
        <button disabled={busy} className="self-start rounded bg-black px-4 py-2 text-white disabled:opacity-50">
          {busy ? "Working…" : "Add to knowledge base"}
        </button>
        {msg && <p className="text-sm text-red-600">{msg}</p>}
      </form>
      <ul className="divide-y rounded border">
        {sources.length === 0 && <li className="p-3 text-sm text-gray-500">No sources yet.</li>}
        {sources.map((s) => (
          <li key={s.title} className="flex items-center justify-between p-3">
            <span>{s.title} <span className="text-sm text-gray-500">({s.chunks} chunks)</span></span>
            <button disabled={busy} onClick={() => call("DELETE", { sourceTitle: s.title })} className="text-sm text-red-600 underline">
              Delete
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
