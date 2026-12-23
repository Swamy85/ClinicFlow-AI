import { z } from "zod";

import {
  STAFF_ACTIVITY_LIMITS,
  STAFF_TASK_LIMITS,
  STAFF_TASK_STATUS,
} from "../constants/staff.js";

const objectIdSchema = z
  .string()
  .regex(/^[a-f\d]{24}$/i, "Invalid ID format.");

const limitSchema = (defaultValue, maximum) =>
  z
    .string()
    .regex(/^\d+$/, "Limit must be a positive integer.")
    .transform(Number)
    .pipe(z.number().int().min(1).max(maximum))
    .optional()
    .transform((value) => value ?? defaultValue);

const isoDateTimeSchema = z
  .string()
  .refine(
    (value) => !Number.isNaN(Date.parse(value)),
    "Enter a valid date and time."
  )
  .transform((value) => new Date(value));

const dateRangeShape = {
  from: isoDateTimeSchema.optional(),
  to: isoDateTimeSchema.optional(),
};

const validateDateRange = (value, context) => {
  const { from, to } = value;

  if ((from && !to) || (!from && to)) {
    context.addIssue({
      code: "custom",
      path: from ? ["to"] : ["from"],
      message: "Provide both a start and end date.",
    });
    return;
  }

  if (!from || !to) return;

  if (from.getTime() >= to.getTime()) {
    context.addIssue({
      code: "custom",
      path: ["to"],
      message: "The end date must be after the start date.",
    });
    return;
  }

  const maximumSpan =
    STAFF_TASK_LIMITS.MAX_RANGE_DAYS * 24 * 60 * 60 * 1_000;
  if (to.getTime() - from.getTime() > maximumSpan) {
    context.addIssue({
      code: "custom",
      path: ["to"],
      message: `The date range cannot exceed ${STAFF_TASK_LIMITS.MAX_RANGE_DAYS} days.`,
    });
  }
};

export const staffDashboardQuerySchema = z
  .object(dateRangeShape)
  .strict()
  .superRefine(validateDateRange);

export const staffScheduleQuerySchema = z
  .object({
    from: isoDateTimeSchema,
    to: isoDateTimeSchema,
  })
  .strict()
  .superRefine(validateDateRange);

export const staffTaskListQuerySchema = z
  .object({
    status: z.enum(Object.values(STAFF_TASK_STATUS)).optional(),
    limit: limitSchema(
      STAFF_TASK_LIMITS.DEFAULT_LIST_LIMIT,
      STAFF_TASK_LIMITS.MAX_LIST_LIMIT
    ),
  })
  .strict();

export const staffTaskIdSchema = objectIdSchema;

export const staffTaskStatusSchema = z
  .object({
    status: z.enum(Object.values(STAFF_TASK_STATUS)),
  })
  .strict();

export const staffActivityQuerySchema = z
  .object({
    limit: limitSchema(
      STAFF_ACTIVITY_LIMITS.DEFAULT_LIST_LIMIT,
      STAFF_ACTIVITY_LIMITS.MAX_LIST_LIMIT
    ),
  })
  .strict();

export const staffProfileUpdateSchema = z
  .object({
    fullName: z
      .string()
      .transform((value) => value.trim().replace(/\s+/g, " "))
      .pipe(
        z
          .string()
          .min(2, "Full name is required.")
          .max(100, "Full name cannot exceed 100 characters.")
      ),
  })
  .strict();
