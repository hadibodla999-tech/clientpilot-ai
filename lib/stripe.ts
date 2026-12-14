import Stripe from "stripe";

let client: Stripe | undefined;

// Lazy: `next build` imports route modules without runtime secrets, and `new Stripe("")` throws.
export function getStripe() {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new Error("STRIPE_SECRET_KEY is not set");
  return (client ??= new Stripe(key));
}
