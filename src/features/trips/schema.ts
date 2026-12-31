import { z } from "zod";

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const text = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => v || null);

/** A trip as its form sends it, on Trips and on the calendar. */
export const tripSchema = z
  .object({
    id: z.union([z.uuid(), z.literal("")]),
    name: z.string().trim().min(1).max(200),
    city: text(120),
    starts_on: day,
    ends_on: day,
  })
  .refine((t) => t.ends_on >= t.starts_on);
