
import { z } from "zod";

import { APPOINTMENT_DURATION_MINUTES } from "../constants/appointment.js";

const timeSchema = z
  .string()
  .regex(
    /^([01]\d|2[0-3]):[0-5]\d$/,
    "Time must use HH:mm format."
  );

const isRealCalendarDate = (value) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;

  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));

  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
};

export const calendarDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD format.")
  .refine(isRealCalendarDate, "Enter a valid calendar date.");

const intervalSchema = z
  .object({
    startTime: timeSchema,
    endTime: timeSchema,
  })
  .strict()
  .refine(
    (interval) => interval.startTime < interval.endTime,
    {
      message: "End time must be later than start time.",
      path: ["endTime"],
    }
  );

const validateIntervals = (intervals) => {
  const sorted = [...intervals].sort((a, b) =>
    a.startTime.localeCompare(b.startTime)
  );

  for (let index = 1; index < sorted.length; index += 1) {
    if (sorted[index].startTime < sorted[index - 1].endTime) {
      return false;
    }
  }

  return true;
};

const scheduleEntrySchema = z
  .object({
    dayOfWeek: z.number().int().min(0).max(6),

    isAvailable: z.boolean().default(true),

    workingHours: z.array(intervalSchema).default([]),

    breaks: z.array(intervalSchema).default([]),
  })
  .strict()
  .superRefine((schedule, context) => {
    if (!schedule.isAvailable && schedule.workingHours.length > 0) {
      context.addIssue({
        code: "custom",
        path: ["workingHours"],
        message: "Unavailable days cannot contain working hours.",
      });
    }

    if (!schedule.isAvailable && schedule.breaks.length > 0) {
      context.addIssue({
        code: "custom",
        path: ["breaks"],
        message: "Unavailable days cannot contain break times.",
      });
    }

    if (!validateIntervals(schedule.workingHours)) {
      context.addIssue({
        code: "custom",
        path: ["workingHours"],
        message: "Working hours cannot overlap.",
      });
    }

    if (!validateIntervals(schedule.breaks)) {
      context.addIssue({
        code: "custom",
        path: ["breaks"],
        message: "Break intervals cannot overlap.",
      });
    }

    for (const [index, breakInterval] of schedule.breaks.entries()) {
      const contained = schedule.workingHours.some(
        (workingInterval) =>
          breakInterval.startTime >= workingInterval.startTime &&
          breakInterval.endTime <= workingInterval.endTime
      );

      if (!contained) {
        context.addIssue({
          code: "custom",
          path: ["breaks", index],
          message: "Breaks must fall within working hours.",
        });
      }
    }
  });

const dateOverrideSchema = z
  .object({
    date: calendarDateSchema,

    isAvailable: z.boolean(),

    workingHours: z.array(intervalSchema).default([]),

    breaks: z.array(intervalSchema).default([]),

    reason: z.string().trim().max(200).optional().default(""),
  })
  .strict()
  .superRefine((override, context) => {
    if (!override.isAvailable && override.workingHours.length > 0) {
      context.addIssue({
        code: "custom",
        path: ["workingHours"],
        message: "Unavailable dates cannot contain working hours.",
      });
    }

    if (!override.isAvailable && override.breaks.length > 0) {
      context.addIssue({
        code: "custom",
        path: ["breaks"],
        message: "Unavailable dates cannot contain break times.",
      });
    }

    if (!validateIntervals(override.workingHours)) {
      context.addIssue({
        code: "custom",
        path: ["workingHours"],
        message: "Working hours cannot overlap.",
      });
    }

    if (!validateIntervals(override.breaks)) {
      context.addIssue({
        code: "custom",
        path: ["breaks"],
        message: "Break intervals cannot overlap.",
      });
    }

    for (const [index, breakInterval] of override.breaks.entries()) {
      const contained = override.workingHours.some(
        (workingInterval) =>
          breakInterval.startTime >= workingInterval.startTime &&
          breakInterval.endTime <= workingInterval.endTime
      );

      if (!contained) {
        context.addIssue({
          code: "custom",
          path: ["breaks", index],
          message: "Breaks must fall within working hours.",
        });
      }
    }
  });

const weeklyScheduleSchema = z
  .array(scheduleEntrySchema)
  .length(7, "The weekly schedule must contain all seven days.")
  .refine(
    (schedule) =>
      new Set(schedule.map((entry) => entry.dayOfWeek)).size === 7,
    "Each weekday must appear exactly once."
  );

const dateOverridesSchema = z
  .array(dateOverrideSchema)
  .max(90, "You can configure up to 90 date overrides.")
  .refine(
    (overrides) =>
      new Set(overrides.map((entry) => entry.date)).size ===
      overrides.length,
    "A date can only have one override."
  );

const slotDurationSchema = z
  .number()
  .int("Appointment duration must be a whole number of minutes.")
  .min(
    APPOINTMENT_DURATION_MINUTES.MINIMUM,
    `Appointment duration must be at least ${APPOINTMENT_DURATION_MINUTES.MINIMUM} minutes.`
  )
  .max(
    APPOINTMENT_DURATION_MINUTES.MAXIMUM,
    `Appointment duration cannot exceed ${APPOINTMENT_DURATION_MINUTES.MAXIMUM} minutes.`
  );

export const updateDoctorAvailabilityStatusSchema = z
  .object({
    isAcceptingAppointments: z.boolean(),
  })
  .strict();

/**
 * Partial schedule update. Only the provided sections are persisted, which
 * lets the schedule page save weekly hours, overrides, duration, or acceptance
 * independently without overwriting unrelated configuration.
 */
export const updateDoctorAvailabilitySchema = z
  .object({
    timezone: z.string().trim().min(1).max(100).optional(),

    weeklySchedule: weeklyScheduleSchema.optional(),

    dateOverrides: dateOverridesSchema.optional(),

    slotDurationMinutes: slotDurationSchema.optional(),

    isAcceptingAppointments: z.boolean().optional(),
  })
  .strict()
  .refine(
    (value) => Object.keys(value).length > 0,
    "Provide at least one schedule setting to update."
  );

export const createDoctorLeaveSchema = z
  .object({
    startDate: calendarDateSchema,
    endDate: calendarDateSchema,
    reason: z
      .string()
      .trim()
      .max(300, "Reason cannot exceed 300 characters.")
      .optional()
      .default(""),
  })
  .strict()
  .refine(
    (leave) => leave.startDate <= leave.endDate,
    {
      message: "Leave end date cannot be earlier than the start date.",
      path: ["endDate"],
    }
  );

export const updateDoctorLeaveSchema = z
  .object({
    startDate: calendarDateSchema.optional(),
    endDate: calendarDateSchema.optional(),
    reason: z
      .string()
      .trim()
      .max(300, "Reason cannot exceed 300 characters.")
      .optional(),
  })
  .strict()
  .refine(
    (value) => Object.keys(value).length > 0,
    "Provide at least one leave field to update."
  )
  .refine(
    (leave) =>
      !leave.startDate ||
      !leave.endDate ||
      leave.startDate <= leave.endDate,
    {
      message: "Leave end date cannot be earlier than the start date.",
      path: ["endDate"],
    }
  );
