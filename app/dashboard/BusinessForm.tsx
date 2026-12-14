import { saveBusiness } from "./actions";

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

type Business = {
  id: string; name: string; slug: string; timezone: string; slot_duration_mins: number;
  deposit_cents: number; weekly_hours: Record<string, [string, string]>;
};

export default function BusinessForm({ b }: { b: Business }) {
  const input = "rounded border p-2";
  return (
    <form action={saveBusiness} className="grid max-w-xl gap-3">
      <input type="hidden" name="id" value={b.id} />
      <label className="grid gap-1">Name<input name="name" defaultValue={b.name} required className={input} /></label>
      <label className="grid gap-1">Slug (widget URL)<input name="slug" defaultValue={b.slug} required pattern="[a-z0-9\-]{3,40}" className={input} /></label>
      <label className="grid gap-1">Timezone (IANA)<input name="timezone" defaultValue={b.timezone} required className={input} /></label>
      <label className="grid gap-1">Slot length (minutes)<input name="slot_duration_mins" type="number" min={5} max={480} defaultValue={b.slot_duration_mins} required className={input} /></label>
      <label className="grid gap-1">Deposit (USD, 0 = free call)<input name="deposit_cents" type="number" min={0} step="0.01" defaultValue={b.deposit_cents / 100} required className={input} /></label>
      <fieldset className="grid gap-2">
        <legend className="mb-1">Weekly hours</legend>
        {DAYS.map((label, d) => {
          const h = b.weekly_hours[String(d)];
          return (
            <div key={d} className="flex items-center gap-2">
              <label className="flex w-20 items-center gap-2">
                <input type="checkbox" name={`open${d}`} defaultChecked={!!h} />{label}
              </label>
              <input type="time" name={`from${d}`} defaultValue={h?.[0] ?? "09:00"} className={input} />
              <span>to</span>
              <input type="time" name={`to${d}`} defaultValue={h?.[1] ?? "17:00"} className={input} />
            </div>
          );
        })}
      </fieldset>
      <button className="self-start rounded bg-black px-4 py-2 text-white">Save</button>
    </form>
  );
}
