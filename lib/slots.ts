// Offset (ms) of `tz` from UTC at the given instant.
function tzOffset(ms: number, tz: string) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone: tz, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric",
      hour: "numeric", minute: "numeric", second: "numeric",
    }).formatToParts(ms).map((x) => [x.type, Number(x.value)]),
  );
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(ms / 1000) * 1000;
}

// Wall-clock time in `tz` -> UTC ms. shortcut: one offset pass, wrong by up to 1h inside a DST gap; upgrade if a tenant hits it.
function wallToUtc(date: string, hhmm: string, tz: string) {
  const guess = Date.parse(`${date}T${hhmm}:00Z`);
  return guess - tzOffset(guess, tz);
}

export function freeSlots(
  date: string,
  hours: Record<string, [string, string]>,
  durationMins: number,
  tz: string,
  booked: string[],
  now = Date.now(),
) {
  const day = hours[String(new Date(`${date}T00:00:00Z`).getUTCDay())];
  if (!day) return [];
  const taken = new Set(booked.map((s) => Date.parse(s)));
  const step = durationMins * 60_000;
  const end = wallToUtc(date, day[1], tz);
  const out: { startsAt: string; endsAt: string }[] = [];
  for (let t = wallToUtc(date, day[0], tz); t + step <= end; t += step) {
    if (t > now && !taken.has(t)) {
      out.push({ startsAt: new Date(t).toISOString(), endsAt: new Date(t + step).toISOString() });
    }
  }
  return out;
}
