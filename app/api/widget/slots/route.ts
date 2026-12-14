import { limited } from "@/lib/rate-limit";
import { SlotsQuerySchema, WeeklyHoursSchema } from "@/lib/schemas/api";
import { freeSlots } from "@/lib/slots";
import { createAdminClient } from "@/lib/supabase/admin";

export async function GET(req: Request) {
  if (limited(req)) return Response.json({ error: "Too many requests" }, { status: 429 });
  const parsed = SlotsQuerySchema.safeParse(Object.fromEntries(new URL(req.url).searchParams));
  if (!parsed.success) return Response.json({ error: "Invalid request" }, { status: 400 });
  const { businessId, date } = parsed.data;

  const db = createAdminClient();
  const { data: b } = await db
    .from("businesses").select("weekly_hours, slot_duration_mins, timezone").eq("id", businessId).maybeSingle();
  if (!b) return Response.json({ error: "Business not found" }, { status: 404 });
  const hours = WeeklyHoursSchema.safeParse(b.weekly_hours);
  if (!hours.success) return Response.json({ slots: [] });

  // Pad a day each side: the business-local day can straddle two UTC days.
  const from = new Date(Date.parse(`${date}T00:00:00Z`) - 86_400_000).toISOString();
  const to = new Date(Date.parse(`${date}T00:00:00Z`) + 2 * 86_400_000).toISOString();
  const { data: booked } = await db
    .from("bookings").select("starts_at").eq("business_id", businessId).eq("status", "confirmed")
    .gte("starts_at", from).lt("starts_at", to);

  return Response.json({
    slots: freeSlots(date, hours.data, b.slot_duration_mins, b.timezone, (booked ?? []).map((r) => r.starts_at)),
  });
}
