import test from "node:test";
import assert from "node:assert/strict";
import { WeeklyHoursSchema } from "./schemas/api.ts";

test("weekly hours accept a partial week", () => {
  assert.ok(WeeklyHoursSchema.safeParse({ "1": ["09:00", "17:00"] }).success);
  assert.ok(!WeeklyHoursSchema.safeParse({ "9": ["09:00", "17:00"] }).success);
});
