import { z } from "zod";
import { limited } from "@/lib/rate-limit";
import { WeeklyHoursSchema } from "@/lib/schemas/api";
import { SlotRequestSchema } from "@/lib/schemas/lead";
import { freeSlots } from "@/lib/slots";
import { createAdminClient } from "@/lib/supabase/admin";
import { getStripe } from "@/lib/stripe";

export async function POST(req: Request) {
  try {
    return await handle(req);
  } catch (err) {
    console.error("[widget/book]", err);
    return Response.json({ error: err instanceof Error ? err.message : "Booking failed" }, { status: 500 });
  }
}

function baseUrl(req: Request) {
  const env = process.env.NEXT_PUBLIC_APP_URL?.trim().replace(/\/+$/, "");
  const raw = env || new URL(req.url).origin || `https://${req.headers.get("host")}`;
  return /^https?:\/\//.test(raw) ? raw : `https://${raw}`;
}

async function handle(req: Request) {
  if (limited(req, 10)) return Response.json({ error: "Too many requests" }, { status: 429 });
  const parsed = SlotRequestSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Invalid request" }, { status: 400 });
  const { businessId, leadId } = parsed.data;
  const start = new Date(parsed.data.startsAt);

  const db = createAdminClient();
  const [{ data: b }, { data: lead }] = await Promise.all([
    db.from("businesses")
      .select("name, slug, weekly_hours, slot_duration_mins, timezone, deposit_cents").eq("id", businessId).maybeSingle(),
    db.from("leads").select("id, email").eq("id", leadId).eq("business_id", businessId).maybeSingle(),
  ]);
  if (!b || !lead) return Response.json({ error: "Not found" }, { status: 404 });

  // The slot must be a real opening, not just any timestamp.
  const hours = WeeklyHoursSchema.safeParse(b.weekly_hours);
  const iso = start.toISOString();
  const open =
    hours.success &&
    [-1, 0, 1].some((d) =>
      freeSlots(
        new Date(start.getTime() + d * 86_400_000).toISOString().slice(0, 10),
        hours.data, b.slot_duration_mins, b.timezone, [],
      ).some((s) => s.startsAt === iso),
    );
  if (!open) return Response.json({ error: "Slot unavailable" }, { status: 400 });

  const { data: booking, error } = await db
    .from("bookings")
    .insert({
      business_id: businessId,
      lead_id: leadId,
      starts_at: iso,
      ends_at: new Date(start.getTime() + b.slot_duration_mins * 60_000).toISOString(),
      status: "confirmed",
      payment_status: b.deposit_cents > 0 ? "unpaid" : "not_required",
    })
    .select()
    .single();
  if (error?.code === "23505") return Response.json({ error: "Slot already booked" }, { status: 409 });
  if (error || !booking) {
    console.error("[widget/book]", error);
    return Response.json({ error: error?.message ?? "Booking failed" }, { status: 500 });
  }
  if (b.deposit_cents <= 0) return Response.json({ booking, checkoutUrl: null });

  const app = baseUrl(req);
  const email = z.email().safeParse(lead.email?.trim());
  const session = await getStripe().checkout.sessions.create({
    mode: "payment",
    line_items: [{
      quantity: 1,
      price_data: { currency: "usd", unit_amount: b.deposit_cents, product_data: { name: `Deposit: ${b.name}` } },
    }],
    ...(email.success && { customer_email: email.data }),
    metadata: { bookingId: booking.id },
    success_url: `${app}/widget/${b.slug}?paid=1`,
    cancel_url: `${app}/widget/${b.slug}?paid=0`,
  });
  const { data: updated } = await db
    .from("bookings").update({ stripe_session_id: session.id }).eq("id", booking.id).select().single();
  return Response.json({ booking: updated ?? booking, checkoutUrl: session.url });
}
