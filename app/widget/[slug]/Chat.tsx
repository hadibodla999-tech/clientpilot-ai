"use client";
import { useState } from "react";

type Msg = { role: "user" | "assistant"; content: string };
type Slot = { startsAt: string; endsAt: string };

export default function Chat({
  businessId, name, timezone, depositCents,
}: { businessId: string; name: string; timezone: string; depositCents: number }) {
  const [messages, setMessages] = useState<Msg[]>([{ role: "assistant", content: `Hi! Ask me anything about ${name}.` }]);
  const [leadId, setLeadId] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [slots, setSlots] = useState<Slot[]>([]);
  const [note, setNote] = useState("");

  async function send(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const text = String(new FormData(form).get("text")).trim();
    if (!text || busy) return;
    form.reset();
    const next: Msg[] = [...messages, { role: "user", content: text }];
    setMessages(next);
    setBusy(true);
    // The greeting is UI-only; the API wants the conversation to start with the visitor.
    const res = await fetch("/api/widget/chat", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ businessId, messages: next.slice(1), leadId }),
    });
    const data = res.ok ? await res.json() : null;
    setBusy(false);
    if (!data) return setMessages([...next, { role: "assistant", content: "Sorry, something went wrong. Try again." }]);
    setLeadId(data.leadId);
    setMessages([...next, { role: "assistant", content: data.reply }]);
  }

  async function loadSlots(date: string) {
    setNote("");
    if (!date) return setSlots([]);
    const res = await fetch(`/api/widget/slots?businessId=${businessId}&date=${date}`);
    const data = res.ok ? await res.json() : null;
    setSlots(data?.slots ?? []);
    if (!data?.slots?.length) setNote("No free slots that day.");
  }

  async function book(startsAt: string) {
    const res = await fetch("/api/widget/book", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ businessId, leadId, startsAt }),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) return setNote(data?.error ?? "Booking failed");
    if (data.checkoutUrl) location.href = data.checkoutUrl;
    else {
      setSlots([]);
      setNote("Booked! See you then.");
    }
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <div className="flex-1 space-y-2 overflow-y-auto">
        {messages.map((m, i) => (
          <p key={i} className={`max-w-[85%] rounded p-2 text-sm ${m.role === "user" ? "ml-auto bg-black text-white" : "bg-gray-100"}`}>{m.content}</p>
        ))}
        {busy && <p className="text-sm text-gray-500">Typing…</p>}
      </div>
      <form onSubmit={send} className="flex gap-2">
        <input name="text" maxLength={2000} placeholder="Type a message" className="flex-1 rounded border p-2" />
        <button disabled={busy} className="rounded bg-black px-3 text-white disabled:opacity-50">Send</button>
      </form>
      <details className="rounded border p-2 text-sm" open={!!leadId}>
        <summary className="cursor-pointer">Book a call{depositCents > 0 && ` ($${(depositCents / 100).toFixed(2)} deposit)`}</summary>
        {leadId ? (
          <div className="mt-2 space-y-2">
            <input type="date" onChange={(e) => loadSlots(e.target.value)} className="rounded border p-1" />
            <div className="flex flex-wrap gap-2">
              {slots.map((s) => (
                <button key={s.startsAt} onClick={() => book(s.startsAt)} className="rounded border px-2 py-1 hover:bg-gray-100">
                  {new Date(s.startsAt).toLocaleTimeString("en-US", { timeZone: timezone, hour: "numeric", minute: "2-digit" })}
                </button>
              ))}
            </div>
            <p className="text-xs text-gray-500">Times in {timezone}. {note}</p>
          </div>
        ) : (
          <p className="mt-2 text-gray-500">Say hello and share your details in the chat first.</p>
        )}
      </details>
    </div>
  );
}
