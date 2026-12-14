export const dynamic = "force-dynamic";

export async function GET() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
  let supabase: "ok" | "error" | "unreachable" | "unconfigured" = "unconfigured";

  if (url) {
    // Auth health answers with the anon key when the project is awake; the REST root rejects it.
    supabase = await fetch(`${url}/auth/v1/health`, {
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
