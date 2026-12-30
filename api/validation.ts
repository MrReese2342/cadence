import { z } from "zod";
import { colors, icons, type Entry, type Tracker } from "../model.js";

const text = (max: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    .refine((s) => !s.includes("\0"), "Invalid character");

// Keep calendar days as plain strings, including at the database boundary.
const day = z.iso.date().refine((s) => !s.startsWith("0000"), "Invalid year");
const id = z.string().regex(/^[A-Za-z0-9_-]{1,128}$/, "Invalid ID");
export const identifier = z.strictObject({ id });

// The server supplies the ID and the owner. Extra fields are rejected.
export const trackerBody = z.strictObject({
  name: text(36),
  unit: text(18),
  goal: z.number().nonnegative(),
  weekly: z.boolean(),
  bar: z.boolean(),
  color: z.enum(colors),
  icon: z
    .int()
    .min(0)
    .max(icons.length - 1),
}) satisfies z.ZodType<Omit<Tracker, "id">>;

export const entryBody = z.strictObject({
  tracker: id,
  date: day,
  value: z.number().positive(),
}) satisfies z.ZodType<Omit<Entry, "id">>;

export const quickAddBody = z.strictObject({
  id,
  unit: trackerBody.shape.unit,
  value: z
    .number()
    .min(0.0001)
    .max(Number.MAX_SAFE_INTEGER)
    .refine((n) => Number(n.toFixed(4)) === n, "Use up to four decimal places.")
    .nullable(),
});

export const entryFilters = z
  .strictObject({
    tracker: id.optional(),
    from: day.optional(),
    to: day.optional(),
  })
  .refine(({ from, to }) => !from || !to || from <= to, {
    message: "Start date must be on or before end date",
    path: ["from"],
  });
