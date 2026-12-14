import { getStripe } from "@/lib/stripe";
import { createAdminClient } from "@/lib/supabase/admin";

export async function POST(req: Request) {
  const sig = req.headers.get("stripe-signature");
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!sig || !secret) return Response.json({ error: "Bad request" }, { status: 400 });

  let event;
  try {
    event = getStripe().webhooks.constructEvent(await req.text(), sig, secret);
  } catch {
    return Response.json({ error: "Invalid signature" }, { status: 400 });
  }

  if (event.type === "checkout.session.completed") {
    const bookingId = event.data.object.metadata?.bookingId;
    if (bookingId) {
      const { error } = await createAdminClient()
        .from("bookings").update({ payment_status: "paid" }).eq("id", bookingId);
      if (error) return Response.json({ error: "Update failed" }, { status: 500 }); // Stripe retries
    }
  }
  return Response.json({ received: true });
}
