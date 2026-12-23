import { z } from "zod";

import { ADMIN_LIMITS } from "../constants/admin.js";
import {
  COORDINATOR_DEPARTMENTS,
  COORDINATOR_TASK_CATEGORIES,
} from "../constants/coordinator.js";
import {
  STAFF_PERMISSION_VALUES,
} from "../constants/permissions.js";
import { ACCOUNT_STATUS, STAFF_DESIGNATIONS } from "../constants/roles.js";
import {
  STAFF_TASK_LIMITS,
  STAFF_TASK_PRIORITY,
  STAFF_TASK_STATUS,
} from "../constants/staff.js";
import { passwordSchema } from "./auth.validators.js";

const objectIdSchema = z
  .string()
  .regex(/^[a-f\d]{24}$/i, "Invalid ID format.");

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

const optionalSearch = z.preprocess(
  (value) => (typeof value === "string" ? value.trim() : value),
  z
    .string()
    .max(
      ADMIN_LIMITS.MAX_USER_SEARCH_LENGTH,
      `Search text cannot exceed ${ADMIN_LIMITS.MAX_USER_SEARCH_LENGTH} characters.`
    )
    .optional()
);

const isoDateTimeSchema = z
  .string()
  .refine(
    (value) => !Number.isNaN(Date.parse(value)),
    "Enter a valid date and time."
  )
  .transform((value) => new Date(value));

const reasonSchema = z
  .string()
  .trim()
  .max(300, "The reason cannot exceed 300 characters.")
  .optional();

const permissionArraySchema = z
  .array(z.enum(STAFF_PERMISSION_VALUES))
  .max(STAFF_PERMISSION_VALUES.length)
  .optional()
  .default([]);

export const adminStaffCreateSchema = z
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
    designation: z.enum(Object.values(STAFF_DESIGNATIONS)),
    department: z.enum(Object.values(COORDINATOR_DEPARTMENTS)).optional(),
  })
  .strict();

export const adminStaffParamsSchema = z
  .object({
    staffId: objectIdSchema,
  })
  .strict();

export const adminStaffDesignationSchema = z
  .object({
    designation: z.enum(Object.values(STAFF_DESIGNATIONS)),
    department: z.enum(Object.values(COORDINATOR_DEPARTMENTS)).optional(),
    reason: reasonSchema,
  })
  .strict();

export const adminStaffStatusSchema = z
  .object({
    status: z.enum([
      ACCOUNT_STATUS.ACTIVE,
      ACCOUNT_STATUS.INACTIVE,
      ACCOUNT_STATUS.SUSPENDED,
    ]),
    reason: reasonSchema,
  })
  .strict();

export const adminStaffPermissionsSchema = z
  .object({
    granted: permissionArraySchema,
    revoked: permissionArraySchema,
    reason: reasonSchema,
  })
  .strict()
  .superRefine((value, context) => {
    const overlap = value.granted.filter((permission) =>
      value.revoked.includes(permission)
    );

    if (overlap.length > 0) {
      context.addIssue({
        code: "custom",
        path: ["granted"],
        message: "A permission cannot be granted and revoked at the same time.",
      });
    }

    if (new Set(value.granted).size !== value.granted.length) {
      context.addIssue({
        code: "custom",
        path: ["granted"],
        message: "Granted permissions must be unique.",
      });
    }

    if (new Set(value.revoked).size !== value.revoked.length) {
      context.addIssue({
        code: "custom",
        path: ["revoked"],
        message: "Revoked permissions must be unique.",
      });
    }
  });

export const adminStaffAssignableQuerySchema = z
  .object({
    department: z.enum(Object.values(COORDINATOR_DEPARTMENTS)).optional(),
    q: optionalSearch,
    limit: integerQuery(
      STAFF_TASK_LIMITS.DEFAULT_LIST_LIMIT,
      STAFF_TASK_LIMITS.MAX_LIST_LIMIT
    ),
  })
  .strict();

export const adminStaffTaskListQuerySchema = z
  .object({
    status: z.enum(Object.values(STAFF_TASK_STATUS)).optional(),
    limit: integerQuery(
      STAFF_TASK_LIMITS.DEFAULT_LIST_LIMIT,
      STAFF_TASK_LIMITS.MAX_LIST_LIMIT
    ),
  })
  .strict();

export const adminStaffTaskCreateSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(2, "A task title is required.")
      .max(160, "The task title cannot exceed 160 characters."),
    description: z
      .string()
      .trim()
      .max(2_000, "The task description cannot exceed 2,000 characters.")
      .optional()
      .default(""),
    category: z
      .enum(Object.values(COORDINATOR_TASK_CATEGORIES))
      .optional()
      .default(COORDINATOR_TASK_CATEGORIES.OTHER),
    priority: z
      .enum(Object.values(STAFF_TASK_PRIORITY))
      .optional()
      .default(STAFF_TASK_PRIORITY.NORMAL),
    dueAt: isoDateTimeSchema.optional(),
  })
  .strict();

export const adminStaffTaskParamsSchema = z
  .object({
    taskId: objectIdSchema,
  })
  .strict();

export const adminStaffTaskReassignSchema = z
  .object({
    assigneeId: objectIdSchema,
    reason: reasonSchema,
  })
  .strict();

export const adminStaffActivityQuerySchema = z
  .object({
    limit: integerQuery(
      STAFF_TASK_LIMITS.MAX_LIST_LIMIT,
      STAFF_TASK_LIMITS.MAX_LIST_LIMIT
    ),
  })
  .strict();
