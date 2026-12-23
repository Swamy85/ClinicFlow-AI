
import { z } from "zod";

import {
  APPOINTMENT_STATUS,
  APPOINTMENT_TYPES,
} from "../constants/appointment.js";

const objectIdSchema = z
  .string()
  .regex(/^[a-f\d]{24}$/i, "Invalid ID format.");

const futureDateSchema = z
  .string()
  .datetime({
    offset: true,
    message: "A valid ISO 8601 date and time is required.",
  })
  .refine(
    (value) => new Date(value).getTime() > Date.now(),
    {
      message: "Appointment must be scheduled in the future.",
    }
  );

// Patient appointment booking.
export const createAppointmentSchema = z
  .object({
    doctorId: objectIdSchema,

    scheduledAt: futureDateSchema,

    type: z
      .enum(Object.values(APPOINTMENT_TYPES))
      .default(APPOINTMENT_TYPES.IN_PERSON),

    reason: z
      .string()
      .trim()
      .max(500, "Reason cannot exceed 500 characters.")
      .optional()
      .default(""),
  })
  .strict();

export const rescheduleAppointmentSchema = z
  .object({
    scheduledAt: futureDateSchema,
  })
  .strict();

// Appointment cancellation.
export const cancelAppointmentSchema = z
  .object({
    cancellationReason: z
      .string()
      .trim()
      .max(300, "Cancellation reason cannot exceed 300 characters.")
      .optional()
      .default(""),
  })
  .strict();

const paginationNumber = (defaultValue, maximum) => z.preprocess(
  (value) => value === undefined
    ? defaultValue
    : typeof value === "string" && /^\d+$/.test(value)
      ? Number(value)
      : value,
  z.number().int().min(1).max(maximum)
);

export const appointmentHistoryQuerySchema = z.object({
  page: paginationNumber(1, 1_000_000),
  limit: paginationNumber(10, 50),
  status: z.enum(Object.values(APPOINTMENT_STATUS)).optional(),
}).strict();

export const doctorUpcomingAppointmentsQuerySchema = z.object({
  page: paginationNumber(1, 1_000_000),
  limit: paginationNumber(10, 50),
}).strict();

const calendarDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must use YYYY-MM-DD format.")
  .refine(
    (value) => {
      const date = new Date(`${value}T00:00:00.000Z`);
      return (
        !Number.isNaN(date.getTime()) &&
        date.toISOString().slice(0, 10) === value
      );
    },
    { message: "A valid calendar date is required." }
  );

// Doctor appointment management list.
export const doctorAppointmentsQuerySchema = z.object({
  page: paginationNumber(1, 1_000_000),
  limit: paginationNumber(10, 50),
  status: z.enum(Object.values(APPOINTMENT_STATUS)).optional(),
  date: calendarDateSchema.optional(),
}).strict();

// Confirmation, completion and no-show take no mutable status payload.
export const appointmentTransitionBodySchema = z.preprocess(
  (value) => value ?? {},
  z.object({}).strict()
);

export const doctorRecentActivityQuerySchema = z.object({
  limit: paginationNumber(10, 50),
}).strict();

export const visitHistoryQuerySchema = z.object({
  page: paginationNumber(1, 1_000_000),
  limit: paginationNumber(10, 50),
}).strict();

// Appointment ID validation for route parameters.
export const appointmentIdSchema = z
  .object({
    appointmentId: objectIdSchema,
  });
