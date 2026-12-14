"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { WeeklyHoursSchema } from "@/lib/schemas/api";
import { createClient } from "@/lib/supabase/server";

const BusinessForm = z.object({
  id: z.uuid(),
  name: z.string().trim().min(1).max(100),
  slug: z.string().regex(/^[a-z0-9-]{3,40}$/),
  timezone: z.string().refine((tz) => Intl.supportedValuesOf("timeZone").includes(tz) || tz === "UTC"),
  slot_duration_mins: z.coerce.number().int().min(5).max(480),
  deposit_cents: z.coerce.number().min(0).max(100_000).transform((d) => Math.round(d * 100)),
});

export async function saveBusiness(formData: FormData) {
  const form = BusinessForm.parse(Object.fromEntries(formData));
  // Open days only, stored as {"1":["09:00","17:00"]} with 0 = Sunday, the shape lib/slots.ts reads.
  const hours = WeeklyHoursSchema.parse(
    Object.fromEntries(
      [0, 1, 2, 3, 4, 5, 6]
        .filter((d) => formData.get(`open${d}`))
        .map((d) => [String(d), [formData.get(`from${d}`), formData.get(`to${d}`)]]),
    ),
  );
  const { id, ...rest } = form;
  const { error } = await (await createClient())
    .from("businesses").update({ ...rest, weekly_hours: hours }).eq("id", id); // RLS: own row only
  if (error) throw new Error(error.code === "23505" ? "Slug already taken" : "Save failed");
  revalidatePath("/dashboard");
}

export async function signOut() {
  await (await createClient()).auth.signOut();
  redirect("/login");
}
