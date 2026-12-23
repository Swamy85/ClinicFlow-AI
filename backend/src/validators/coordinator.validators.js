import { z } from "zod";

import { APPOINTMENT_STATUS } from "../constants/appointment.js";
import {
  COORDINATOR_DEPARTMENTS,
  COORDINATOR_LIMITS,
  COORDINATOR_REPORT_TYPES,
  COORDINATOR_TASK_CATEGORIES,
} from "../constants/coordinator.js";
import {
  ACCOUNT_STATUS,
  STAFF_DESIGNATIONS,
} from "../constants/roles.js";
import {
  STAFF_TASK_PRIORITY,
  STAFF_TASK_STATUS,
} from "../constants/staff.js";

const objectIdSchema = z
  .string()
  .regex(/^[a-f\d]{24}$/i, "Invalid ID format.");

const paginationNumber = (defaultValue, maximum) =>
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
      COORDINATOR_LIMITS.MAX_SEARCH_LENGTH,
      `Search cannot exceed ${COORDINATOR_LIMITS.MAX_SEARCH_LENGTH} characters.`
    )
    .optional()
    .default("")
);

const dateOnlySchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use a valid YYYY-MM-DD date.")
  .refine((value) => {
    const parsed = new Date(`${value}T00:00:00.000Z`);
    return (
      !Number.isNaN(parsed.getTime()) &&
      parsed.toISOString().slice(0, 10) === value
    );
  }, "Use a valid calendar date.");

const optionalDateRangeShape = {
  from: dateOnlySchema.optional(),
  to: dateOnlySchema.optional(),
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

  if (span > COORDINATOR_LIMITS.MAX_RANGE_DAYS - 1) {
    context.addIssue({
      code: "custom",
      path: ["to"],
      message: `The date range cannot exceed ${COORDINATOR_LIMITS.MAX_RANGE_DAYS} days.`,
    });
  }
};

const dueDateSchema = z
  .string()
  .datetime({ offset: true, message: "Enter a valid due date and time." })
  .transform((value) => new Date(value))
  .refine(
    (value) => value.getTime() > Date.now(),
    "The due date must be in the future."
  )
  .optional();

const taskShape = {
  assigneeId: objectIdSchema,
  title: z
    .string()
    .trim()
    .min(3, "Task title must be at least 3 characters.")
    .max(160, "Task title cannot exceed 160 characters."),
  description: z
    .string()
    .trim()
    .max(2_000, "Task description cannot exceed 2000 characters.")
    .optional()
    .default(""),
  category: z
    .enum(Object.values(COORDINATOR_TASK_CATEGORIES))
    .optional()
    .default(COORDINATOR_TASK_CATEGORIES.OTHER),
  department: z
    .enum(Object.values(COORDINATOR_DEPARTMENTS))
    .optional(),
  priority: z
    .enum(Object.values(STAFF_TASK_PRIORITY))
    .optional()
    .default(STAFF_TASK_PRIORITY.NORMAL),
  dueAt: dueDateSchema,
};

export const coordinatorStaffDirectoryQuerySchema = z
  .object({
    q: optionalSearch,
    department: z
      .enum(Object.values(COORDINATOR_DEPARTMENTS))
      .optional(),
    designation: z
      .enum(Object.values(STAFF_DESIGNATIONS))
      .optional(),
    status: z
      .enum(["all", ...Object.values(ACCOUNT_STATUS)])
      .optional()
      .default(ACCOUNT_STATUS.ACTIVE),
    page: paginationNumber(1, 1_000_000),
    limit: paginationNumber(
      COORDINATOR_LIMITS.DEFAULT_DIRECTORY_LIMIT,
      COORDINATOR_LIMITS.MAX_DIRECTORY_LIMIT
    ),
  })
  .strict();

export const coordinatorTaskListQuerySchema = z
  .object({
    status: z.enum(Object.values(STAFF_TASK_STATUS)).optional(),
    department: z
      .enum(Object.values(COORDINATOR_DEPARTMENTS))
      .optional(),
    assigneeId: objectIdSchema.optional(),
    q: optionalSearch,
    overdue: z
      .enum(["true", "false"])
      .optional()
      .transform((value) =>
        value === undefined ? undefined : value === "true"
      ),
    page: paginationNumber(1, 1_000_000),
    limit: paginationNumber(
      COORDINATOR_LIMITS.DEFAULT_LIST_LIMIT,
      COORDINATOR_LIMITS.MAX_LIST_LIMIT
    ),
  })
  .strict()
  .superRefine((value, context) => {
    if (
      value.overdue === true &&
      value.status &&
      ![STAFF_TASK_STATUS.PENDING, STAFF_TASK_STATUS.IN_PROGRESS].includes(
        value.status
      )
    ) {
      context.addIssue({
        code: "custom",
        path: ["status"],
        message: "Overdue filtering only applies to open tasks.",
      });
    }
  });

export const coordinatorTaskParamsSchema = z.object({
  taskId: objectIdSchema,
});

export const coordinatorTaskCreateSchema = z.object(taskShape).strict();

export const coordinatorTaskReassignSchema = z
  .object({
    assigneeId: objectIdSchema,
    department: z
      .enum(Object.values(COORDINATOR_DEPARTMENTS))
      .optional(),
    reason: z
      .string()
      .trim()
      .max(300, "Reassignment reason cannot exceed 300 characters.")
      .optional()
      .default(""),
  })
  .strict();

export const coordinatorTaskStatusSchema = z
  .object({
    status: z.enum(Object.values(STAFF_TASK_STATUS)),
  })
  .strict();

export const coordinatorDepartmentQuerySchema = z
  .object(optionalDateRangeShape)
  .strict()
  .superRefine(validateDateRange);

export const coordinatorAppointmentFlowQuerySchema = z
  .object({
    date: dateOnlySchema.optional(),
    status: z.enum(Object.values(APPOINTMENT_STATUS)).optional(),
    page: paginationNumber(1, 1_000_000),
    limit: paginationNumber(
      COORDINATOR_LIMITS.DEFAULT_APPOINTMENT_LIMIT,
      COORDINATOR_LIMITS.MAX_APPOINTMENT_LIMIT
    ),
  })
  .strict();

export const coordinatorReportQuerySchema = z
  .object({
    type: z.enum(Object.values(COORDINATOR_REPORT_TYPES)),
    ...optionalDateRangeShape,
    department: z
      .enum(Object.values(COORDINATOR_DEPARTMENTS))
      .optional(),
  })
  .strict()
  .superRefine((value, context) => {
    validateDateRange(value, context);

    if (
      value.type === COORDINATOR_REPORT_TYPES.APPOINTMENT_FLOW &&
      value.department
    ) {
      context.addIssue({
        code: "custom",
        path: ["department"],
        message:
          "Department filtering is not available for appointment flow reports.",
      });
    }
  });
