export const dynamic = "force-dynamic";

export async function GET() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
  let supabase: "ok" | "error" | "unreachable" | "unconfigured" = "unconfigured";

  if (url) {
    // The REST root answers when the project is awake; keeps the free tier from pausing.
    supabase = await fetch(`${url}/rest/v1/`, {
      headers: { apikey: key },
      signal: AbortSignal.timeout(5000),
    })
      .then((res) => (res.ok ? ("ok" as const) : ("error" as const)))
      .catch(() => "unreachable" as const);
  }

  const timestamp = new Date().toISOString();
  if (supabase === "error" || supabase === "unreachable") {
    return Response.json({ status: "degraded", supabase, timestamp }, { status: 503 });
  }
  return Response.json({ status: "ok", timestamp, supabase });
}
