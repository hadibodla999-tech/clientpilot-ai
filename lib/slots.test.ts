import test from "node:test";
import assert from "node:assert/strict";
import { freeSlots } from "./slots.ts";

test("slots skip booked, past, and closed days", () => {
  const hours: Record<string, [string, string]> = { "1": ["09:00", "11:00"] };
  // 2030-01-07 is a Monday; New York is UTC-5 in winter.
  const s = freeSlots("2030-01-07", hours, 30, "America/New_York", ["2030-01-07T14:30:00.000Z"], 0);
  assert.deepEqual(s.map((x) => x.startsAt), [
    "2030-01-07T14:00:00.000Z", "2030-01-07T15:00:00.000Z", "2030-01-07T15:30:00.000Z",
  ]);
  assert.equal(freeSlots("2030-01-08", hours, 30, "UTC", [], 0).length, 0);
  assert.equal(freeSlots("2030-01-07", hours, 30, "UTC", [], Date.parse("2030-01-07T10:00:00Z")).length, 1);
});
