export const dynamic = "force-dynamic";

export async function GET() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  let supabase: "ok" | "unreachable" | "unconfigured" = "unconfigured";

  if (url && key) {
    // Any HTTP response from the REST root proves the project is awake; keeps the free tier from pausing.
    supabase = await fetch(`${url}/rest/v1/`, {
      headers: { apikey: key },
      signal: AbortSignal.timeout(5000),
    })
      .then(() => "ok" as const)
      .catch(() => "unreachable" as const);
  }

  return Response.json({ status: "ok", timestamp: new Date().toISOString(), supabase });
}
