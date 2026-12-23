import { z } from "zod";

import {
  LAB_LIMITS,
  LAB_ORDER_LIST_FILTERS,
  LAB_ORDER_PRIORITY,
  LAB_RESULT_TYPES,
  LAB_SAMPLE_STATUS,
  LAB_SAMPLE_TYPES,
} from "../constants/lab.js";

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
    z.number().int().min(1).max(maximum),
  );

const optionalText = (maxlength, label) =>
  z
    .string()
    .trim()
    .max(maxlength, `${label} cannot exceed ${maxlength} characters.`)
    .optional();

const strictObject = (shape) => z.object(shape).strict();

export const labOrderIdParamsSchema = z.object({
  orderId: objectIdSchema,
});

export const labOrderTestParamsSchema = z.object({
  orderId: objectIdSchema,
  testId: objectIdSchema,
});

export const labSampleIdParamsSchema = z.object({
  sampleId: objectIdSchema,
});

export const labResultIdParamsSchema = z.object({
  resultId: objectIdSchema,
});

export const labReportIdParamsSchema = z.object({
  reportId: objectIdSchema,
});

export const labOrderListQuerySchema = strictObject({
  status: z.enum(LAB_ORDER_LIST_FILTERS).optional().default("all"),
  priority: z.enum(Object.values(LAB_ORDER_PRIORITY)).optional(),
  q: z
    .string()
    .trim()
    .max(80, "Search cannot exceed 80 characters.")
    .optional()
    .default(""),
  page: paginationNumber(1, 1_000_000),
  limit: paginationNumber(
    LAB_LIMITS.DEFAULT_LIST_LIMIT,
    LAB_LIMITS.MAX_LIST_LIMIT,
  ),
});

export const labSampleListQuerySchema = strictObject({
  status: z.enum(
    Object.values(LAB_SAMPLE_STATUS).filter(
      (status) => status !== LAB_SAMPLE_STATUS.AWAITING_COLLECTION,
    ),
  ).optional(),
  q: z
    .string()
    .trim()
    .max(80, "Search cannot exceed 80 characters.")
    .optional()
    .default(""),
  page: paginationNumber(1, 1_000_000),
  limit: paginationNumber(
    LAB_LIMITS.DEFAULT_LIST_LIMIT,
    LAB_LIMITS.MAX_LIST_LIMIT,
  ),
});

export const labProcessingListQuerySchema = strictObject({
  status: z.enum(["in_progress", "completed"]).optional(),
  q: z
    .string()
    .trim()
    .max(80, "Search cannot exceed 80 characters.")
    .optional()
    .default(""),
  page: paginationNumber(1, 1_000_000),
  limit: paginationNumber(
    LAB_LIMITS.DEFAULT_LIST_LIMIT,
    LAB_LIMITS.MAX_LIST_LIMIT,
  ),
});

export const labResultListQuerySchema = strictObject({
  status: z
    .enum(["draft", "submitted", "approved", "rejected", "current"])
    .optional()
    .default("current"),
  q: z
    .string()
    .trim()
    .max(80, "Search cannot exceed 80 characters.")
    .optional()
    .default(""),
  page: paginationNumber(1, 1_000_000),
  limit: paginationNumber(
    LAB_LIMITS.DEFAULT_LIST_LIMIT,
    LAB_LIMITS.MAX_LIST_LIMIT,
  ),
});

const collectedAtSchema = z
  .string()
  .datetime({
    offset: true,
    message: "Collection time must be a valid ISO 8601 date and time.",
  })
  .refine(
    (value) => new Date(value).getTime() <= Date.now() + 60_000,
    { message: "A sample collection time cannot be in the future." },
  );

export const labSampleCreateSchema = strictObject({
  testId: objectIdSchema,
  sampleType: z.enum(LAB_SAMPLE_TYPES, {
    message: "Choose a valid sample type.",
  }),
  collectedAt: collectedAtSchema.optional(),
  notes: optionalText(
    LAB_LIMITS.MAX_COLLECTION_NOTES_LENGTH,
    "Collection notes",
  ),
});

export const labSampleStatusSchema = strictObject({
  status: z.enum([
    LAB_SAMPLE_STATUS.RECEIVED,
    LAB_SAMPLE_STATUS.PROCESSING,
    LAB_SAMPLE_STATUS.PROCESSED,
    LAB_SAMPLE_STATUS.REJECTED,
    LAB_SAMPLE_STATUS.RECOLLECTION_REQUIRED,
  ]),
  reason: optionalText(
    LAB_LIMITS.MAX_STATUS_REASON_LENGTH,
    "Status reason",
  ),
}).superRefine((value, context) => {
  if (
    [LAB_SAMPLE_STATUS.REJECTED, LAB_SAMPLE_STATUS.RECOLLECTION_REQUIRED].includes(
      value.status,
    ) &&
    (!value.reason || value.reason.trim().length === 0)
  ) {
    context.addIssue({
      code: "custom",
      path: ["reason"],
      message: "A reason is required for this sample status.",
    });
  }
});

export const labProcessingCompleteSchema = strictObject({
  notes: optionalText(
    LAB_LIMITS.MAX_COLLECTION_NOTES_LENGTH,
    "Processing notes",
  ),
});

const resultFields = {
  resultType: z.enum(LAB_RESULT_TYPES, {
    message: "Choose a valid result type.",
  }),
  value: z
    .string()
    .trim()
    .min(1, "Result value is required.")
    .max(
      LAB_LIMITS.MAX_RESULT_VALUE_LENGTH,
      `Result value cannot exceed ${LAB_LIMITS.MAX_RESULT_VALUE_LENGTH} characters.`,
    ),
  unit: optionalText(LAB_LIMITS.MAX_UNIT_LENGTH, "Unit"),
  referenceRange: optionalText(
    LAB_LIMITS.MAX_REFERENCE_RANGE_LENGTH,
    "Reference range",
  ),
  observations: optionalText(
    LAB_LIMITS.MAX_OBSERVATIONS_LENGTH,
    "Observations",
  ),
};

const validateResultValue = (value, context) => {
  if (value.resultType === "numeric") {
    const number = Number(value.value);
    if (!Number.isFinite(number)) {
      context.addIssue({
        code: "custom",
        path: ["value"],
        message: "Numeric results must contain a valid number.",
      });
    }
  }
  if (value.resultType === "qualitative" && value.value.length > 120) {
    context.addIssue({
      code: "custom",
      path: ["value"],
      message: "Qualitative results cannot exceed 120 characters.",
    });
  }
};

export const labResultCreateSchema = strictObject(resultFields).superRefine(
  validateResultValue,
);

export const labResultUpdateSchema = strictObject(resultFields).superRefine(
  validateResultValue,
);

export const labVerificationSchema = strictObject({
  decision: z.enum(["approved", "rejected"]),
  reason: optionalText(
    LAB_LIMITS.MAX_VERIFICATION_REASON_LENGTH,
    "Verification reason",
  ),
}).superRefine((value, context) => {
  if (
    value.decision === "rejected" &&
    (!value.reason || value.reason.trim().length === 0)
  ) {
    context.addIssue({
      code: "custom",
      path: ["reason"],
      message: "A rejection reason is required.",
    });
  }
});

export const labReportUploadSchema = strictObject({
  testId: objectIdSchema,
  reportTitle: z
    .string()
    .trim()
    .min(1, "Report title is required.")
    .max(
      LAB_LIMITS.MAX_REPORT_TITLE_LENGTH,
      `Report title cannot exceed ${LAB_LIMITS.MAX_REPORT_TITLE_LENGTH} characters.`,
    ),
  labName: optionalText(
    LAB_LIMITS.MAX_REPORT_LAB_NAME_LENGTH,
    "Laboratory name",
  ),
  sampleId: objectIdSchema.optional(),
  resultId: objectIdSchema.optional(),
  reportDate: z
    .string()
    .datetime({
      offset: true,
      message: "Report date must be a valid ISO 8601 date and time.",
    })
    .refine(
      (value) => new Date(value).getTime() <= Date.now() + 60_000,
      { message: "A report date cannot be in the future." },
    )
    .optional(),
});

export const labReportVerificationSchema = strictObject({
  decision: z.enum(["approved", "rejected"]),
  reason: optionalText(
    LAB_LIMITS.MAX_VERIFICATION_REASON_LENGTH,
    "Verification reason",
  ),
}).superRefine((value, context) => {
  if (
    value.decision === "rejected" &&
    (!value.reason || value.reason.trim().length === 0)
  ) {
    context.addIssue({
      code: "custom",
      path: ["reason"],
      message: "A rejection reason is required.",
    });
  }
});

// Doctor-authorized order creation. The patient is always derived from the
// appointment on the backend; a client-supplied patient ID is rejected.
export const doctorLabOrderCreateSchema = strictObject({
  appointmentId: objectIdSchema,
  priority: z.enum(Object.values(LAB_ORDER_PRIORITY)).optional(),
  clinicalInstructions: optionalText(
    LAB_LIMITS.MAX_CLINICAL_INSTRUCTIONS_LENGTH,
    "Clinical instructions",
  ),
  tests: z
    .array(
      strictObject({
        testName: z
          .string()
          .trim()
          .min(1, "Test name is required.")
          .max(
            LAB_LIMITS.MAX_TEST_NAME_LENGTH,
            `Test name cannot exceed ${LAB_LIMITS.MAX_TEST_NAME_LENGTH} characters.`,
          ),
        testCode: optionalText(
          LAB_LIMITS.MAX_TEST_CODE_LENGTH,
          "Test code",
        ),
        sampleType: z.enum(LAB_SAMPLE_TYPES).optional(),
        instructions: optionalText(
          LAB_LIMITS.MAX_INSTRUCTIONS_LENGTH,
          "Test instructions",
        ),
      }),
    )
    .min(1, "Order at least one laboratory test.")
    .max(
      LAB_LIMITS.MAX_ORDER_TESTS,
      `An order cannot contain more than ${LAB_LIMITS.MAX_ORDER_TESTS} tests.`,
    ),
});

export const doctorLabOrderListQuerySchema = strictObject({
  status: z
    .enum(["all", "pending", "processing", "completed", "released"])
    .optional()
    .default("all"),
  page: paginationNumber(1, 1_000_000),
  limit: paginationNumber(10, LAB_LIMITS.MAX_LIST_LIMIT),
});
