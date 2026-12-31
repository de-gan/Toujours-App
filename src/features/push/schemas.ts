import { z } from "zod";
import { isTimeZone } from "@/features/home/time";

/** The same shape register_push_device() checks again. */
export const phoneSchema = z.object({
  token: z.string().regex(/^[0-9a-f]{64,200}$/),
  environment: z.enum(["sandbox", "production"]),
  timeZone: z.string().max(64).refine(isTimeZone),
});
export type PhoneInput = z.input<typeof phoneSchema>;
