import { z } from "zod";

export const KnowledgeSchema = z.strictObject({
  businessId: z.uuid(),
  sourceTitle: z.string().min(1).max(200),
  content: z.string().min(1).max(100_000),
});

export const DeleteKnowledgeSchema = z.strictObject({
  businessId: z.uuid(),
  sourceTitle: z.string().min(1).max(200),
});

export const ChatSchema = z.strictObject({
  businessId: z.uuid(),
  messages: z
    .array(z.strictObject({ role: z.enum(["user", "assistant"]), content: z.string().min(1).max(2000) }))
    .min(1)
    .max(30),
  leadId: z.uuid().optional(),
});

export const SlotsQuerySchema = z.strictObject({
  businessId: z.uuid(),
  date: z.iso.date(),
});

// Weekday (0 = Sunday) -> [open, close] as "HH:MM" in the business timezone. Missing day = closed (partialRecord: z.record with enum keys demands all 7).
export const WeeklyHoursSchema = z.partialRecord(
  z.enum(["0", "1", "2", "3", "4", "5", "6"]),
  z.tuple([z.string().regex(/^\d\d:\d\d$/), z.string().regex(/^\d\d:\d\d$/)]),
);
