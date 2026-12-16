"use client";
import { useState } from "react";

type Msg = { role: "user" | "assistant"; content: string; isError?: boolean };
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
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 20_000);
    try {
      // The greeting is UI-only; the API wants the conversation to start with the visitor.
      const res = await fetch("/api/widget/chat", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ businessId, messages: next.slice(1).filter((m) => !m.isError).map(({ role, content }) => ({ role, content })), leadId }),
        signal: ctrl.signal,
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.reply) throw new Error(
        typeof data?.error === "string" && data.error.trim() ? data.error.trim() : "Unable to get a response right now. Please try again.",
      );
      if (data.leadId) setLeadId(data.leadId);
      setMessages([...next, { role: "assistant", content: data.reply }]);
    } catch (err) {
      const content = ctrl.signal.aborted
        ? "That took too long. Please try again."
        : err instanceof Error && err.message ? err.message : "Unable to get a response right now. Please try again.";
      setMessages([...next, { role: "assistant", content, isError: true }]);
    } finally {
      clearTimeout(timer);
      setBusy(false);
    }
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
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="flex-1 space-y-3 overflow-y-auto px-1 py-1" aria-live="polite">
        {messages.map((m, i) => (
          <p key={i} className={`max-w-[85%] rounded-2xl px-3.5 py-2 text-sm leading-relaxed whitespace-pre-wrap break-words ${m.role === "user"
            ? "ml-auto rounded-br-md bg-signal text-white shadow-[0_6px_14px_-6px_#2f5bea99]"
            : "rounded-bl-md bg-white shadow-[0_6px_14px_-8px_#11224a55]"}`}>{m.content}</p>
        ))}
        {busy && <p className="text-sm text-muted">Typing…</p>}
      </div>
      <form onSubmit={send} className="flex gap-2">
        <input name="text" maxLength={2000} placeholder="Type a message" aria-label="Message" className="field flex-1" />
        <button disabled={busy} className="btn">Send</button>
      </form>
      <details className="border-t border-line pt-3 text-sm" open={!!leadId}>
        <summary className="cursor-pointer font-medium">Book a call{depositCents > 0 && ` ($${(depositCents / 100).toFixed(2)} deposit)`}</summary>
        {leadId ? (
          <div className="mt-3 space-y-3">
            <input type="date" aria-label="Date" onChange={(e) => loadSlots(e.target.value)} className="field !w-auto" />
            <div className="flex flex-wrap gap-2">
              {slots.map((s) => (
                <button key={s.startsAt} onClick={() => book(s.startsAt)} className="btn btn-light btn-sm">
                  {new Date(s.startsAt).toLocaleTimeString("en-US", { timeZone: timezone, hour: "numeric", minute: "2-digit" })}
                </button>
              ))}
            </div>
            <p className="text-xs text-muted">Times in {timezone}. {note}</p>
          </div>
        ) : (
          <p className="mt-2 text-muted">Say hello and share your details in the chat first.</p>
        )}
      </details>
    </div>
  );
}
