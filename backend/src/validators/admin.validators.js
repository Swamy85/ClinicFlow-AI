import { z } from "zod";

import {
  ADMIN_ACCOUNT_TYPE_VALUES,
  ADMIN_LIMITS,
} from "../constants/admin.js";
import { COORDINATOR_DEPARTMENTS } from "../constants/coordinator.js";
import {
  ACCOUNT_STATUS,
  STAFF_DESIGNATIONS,
} from "../constants/roles.js";
import { STAFF_ACTIVITY_CATEGORY } from "../constants/staff.js";
import { passwordSchema } from "./auth.validators.js";

export const dateOnlySchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use a valid YYYY-MM-DD date.")
  .refine((value) => {
    const parsed = new Date(`${value}T00:00:00.000Z`);
    return (
      !Number.isNaN(parsed.getTime()) &&
      parsed.toISOString().slice(0, 10) === value
    );
  }, "Use a valid calendar date.");

const integerQuery = (defaultValue, maximum) =>
  z.preprocess(
    (value) =>
      value === undefined
        ? defaultValue
        : typeof value === "string" && /^\d+$/.test(value)
          ? Number(value)
          : value,
    z.number().int().min(1).max(maximum)
  );

const optionalDays = z.preprocess(
  (value) =>
    typeof value === "string" && /^\d+$/.test(value) ? Number(value) : value,
  z
    .number()
    .int()
    .min(1)
    .max(ADMIN_LIMITS.MAX_RANGE_DAYS)
    .optional()
);

export const rangeShape = {
  from: dateOnlySchema.optional(),
  to: dateOnlySchema.optional(),
  days: optionalDays,
};

export const validateRange = (value, context) => {
  const { from, to, days } = value;

  if (days !== undefined && (from || to)) {
    context.addIssue({
      code: "custom",
      path: ["days"],
      message: "Use either a day window or an explicit date range, not both.",
    });
  }

  if ((from && !to) || (!from && to)) {
    context.addIssue({
      code: "custom",
      path: from ? ["to"] : ["from"],
      message: "Provide both a start and end date.",
    });
    return;
  }

  if (!from || !to) return;

  if (from > to) {
    context.addIssue({
      code: "custom",
      path: ["to"],
      message: "The end date must be on or after the start date.",
    });
    return;
  }

  const span =
    (Date.parse(`${to}T00:00:00.000Z`) -
      Date.parse(`${from}T00:00:00.000Z`)) /
    (24 * 60 * 60 * 1_000);

  if (span > ADMIN_LIMITS.MAX_RANGE_DAYS - 1) {
    context.addIssue({
      code: "custom",
      path: ["to"],
      message: `The date range cannot exceed ${ADMIN_LIMITS.MAX_RANGE_DAYS} days.`,
    });
  }
};

export const adminRangeQuerySchema = z
  .object(rangeShape)
  .strict()
  .superRefine(validateRange);

export const adminActivityQuerySchema = z
  .object({
    ...rangeShape,
    category: z.enum(Object.values(STAFF_ACTIVITY_CATEGORY)).optional(),
    page: integerQuery(1, 10_000),
    limit: integerQuery(
      ADMIN_LIMITS.DEFAULT_ACTIVITY_LIMIT,
      ADMIN_LIMITS.MAX_ACTIVITY_LIMIT
    ),
  })
  .strict()
  .superRefine(validateRange);

const optionalUserSearch = z.preprocess(
  (value) => (typeof value === "string" ? value.trim() : value),
  z
    .string()
    .max(
      ADMIN_LIMITS.MAX_USER_SEARCH_LENGTH,
      `Search text cannot exceed ${ADMIN_LIMITS.MAX_USER_SEARCH_LENGTH} characters.`
    )
    .optional()
);

const accountTypeSchema = z.enum(ADMIN_ACCOUNT_TYPE_VALUES);

export const adminUserTypeParamSchema = z
  .object({
    accountType: accountTypeSchema,
  })
  .strict();

export const adminUserParamsSchema = z
  .object({
    accountType: accountTypeSchema,
    userId: z
      .string()
      .regex(/^[a-f\d]{24}$/i, "Invalid account identifier."),
  })
  .strict();

export const adminUserDirectoryQuerySchema = z
  .object({
    q: optionalUserSearch,
    status: z
      .enum(["all", ...Object.values(ACCOUNT_STATUS)])
      .optional()
      .default("all"),
    designation: z.enum(Object.values(STAFF_DESIGNATIONS)).optional(),
    department: z.enum(Object.values(COORDINATOR_DEPARTMENTS)).optional(),
    from: dateOnlySchema.optional(),
    to: dateOnlySchema.optional(),
    page: integerQuery(1, 1_000_000),
    limit: integerQuery(
      ADMIN_LIMITS.DEFAULT_USER_LIMIT,
      ADMIN_LIMITS.MAX_USER_LIMIT
    ),
  })
  .strict()
  .superRefine((value, context) => {
    if (value.from && value.to && value.from > value.to) {
      context.addIssue({
        code: "custom",
        path: ["to"],
        message: "The end date must be on or after the start date.",
      });
    }
  });

export const adminCreateUserSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(2, "Full name must contain at least 2 characters.")
      .max(100, "Full name cannot exceed 100 characters."),
    email: z
      .string()
      .trim()
      .email("Please enter a valid email address.")
      .max(254)
      .transform((email) => email.toLowerCase()),
    password: passwordSchema,
  })
  .strict();
