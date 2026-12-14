import { z } from "zod";

export const LeadSchema = z.strictObject({
  name: z.string().nullable(),
  email: z.email().nullable(),
  phone: z.string().nullable(),
  intent: z.string().nullable(),
  budget: z.string().nullable(),
  timeline: z.string().nullable(),
  qualified: z.boolean(),
});
export type Lead = z.infer<typeof LeadSchema>;

export const SlotRequestSchema = z.strictObject({
  businessId: z.uuid(),
  leadId: z.uuid(),
  startsAt: z.iso.datetime({ offset: true }),
});
export type SlotRequest = z.infer<typeof SlotRequestSchema>;
