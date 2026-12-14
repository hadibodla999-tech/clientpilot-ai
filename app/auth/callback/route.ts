import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

// Email-confirmation link lands here with a one-time code.
export async function GET(req: Request) {
  const { origin, searchParams } = new URL(req.url);
  const code = searchParams.get("code");
  if (code) await (await createClient()).auth.exchangeCodeForSession(code);
  return NextResponse.redirect(`${origin}/dashboard`);
}
