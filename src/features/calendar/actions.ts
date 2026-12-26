"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUserClient } from "@/lib/auth";

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => v || null);

const eventSchema = z
  .object({
    id: z.uuid().optional(),
    title: z.string().trim().min(1).max(200),
    type: z.enum(["travel", "interview", "key", "personal"]),
    starts_on: day,
    ends_on: z.union([day, z.literal("")]).transform((v) => v || null),
    start_time: z.union([z.string().regex(/^\d{2}:\d{2}$/), z.literal("")]).transform((v) => v || null),
    location: optionalText(200),
    notes: optionalText(2000),
  })
  .refine((e) => !e.ends_on || e.ends_on >= e.starts_on, { path: ["ends_on"] });

export type EventFormState = { ok: boolean; error?: string };

export async function saveEvent(_prev: EventFormState, form: FormData): Promise<EventFormState> {
  const parsed = eventSchema.safeParse({
    id: form.get("id") || undefined,
    title: form.get("title") ?? "",
    type: form.get("type") ?? "personal",
    starts_on: form.get("starts_on") ?? "",
    ends_on: form.get("ends_on") ?? "",
    start_time: form.get("start_time") ?? "",
    location: form.get("location") ?? "",
    notes: form.get("notes") ?? "",
  });
  if (!parsed.success) return { ok: false, error: "invalid" };
  const { supabase } = await requireUserClient();
  const { id, ...values } = parsed.data;
  const { error } = id
    ? await supabase.from("events").update(values).eq("id", id)
    : await supabase.from("events").insert(values);
  if (error) return { ok: false, error: "save" };
  revalidatePath("/[locale]", "layout");
  return { ok: true };
}

export async function deleteEvent(id: string): Promise<void> {
  const { supabase } = await requireUserClient();
  const { error } = await supabase.from("events").delete().eq("id", z.uuid().parse(id));
  if (error) throw new Error(`Could not delete event: ${error.message}`);
  revalidatePath("/[locale]", "layout");
}
