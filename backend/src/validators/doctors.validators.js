import { z } from "zod";
import { APPOINTMENT_DURATION_MINUTES } from "../constants/appointment.js";

export const doctorListQuerySchema = z
  .object({
    search: z.string().trim().max(80, "Search can be at most 80 characters.").optional().default(""),
    acceptingAppointments: z
      .enum(["true", "false"])
      .transform((value) => value === "true")
      .optional(),
    page: z.coerce.number().int().min(1).max(100_000).optional().default(1),
    limit: z.coerce.number().int().min(1).max(24).optional().default(12),
  })
  .strict();

export const doctorIdParamsSchema = z.object({
  doctorId: z.string().regex(/^[a-f\d]{24}$/i, "Invalid doctor ID."),
});

export const doctorAvailabilityRequestSchema = z.object({
  doctorId: z.string().regex(/^[a-f\d]{24}$/i, "Invalid doctor ID."),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date must use YYYY-MM-DD format."),
  durationMinutes: z.coerce.number()
    .int()
    .min(APPOINTMENT_DURATION_MINUTES.MINIMUM)
    .max(APPOINTMENT_DURATION_MINUTES.MAXIMUM)
    .optional(),
}).strict();
