const hits = new Map<string, number[]>();

// shortcut: per-instance memory, so serverless instances don't share counts; swap for Upstash if abused.
export function limited(req: Request, max = 20, windowMs = 60_000) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "unknown";
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < windowMs);
  recent.push(now);
  hits.set(ip, recent);
  return recent.length > max;
}
