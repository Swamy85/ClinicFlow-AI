import { z } from "zod";

import {
  APPOINTMENT_SETTING_LIMITS,
  CLINIC_CURRENCY,
  CLINIC_PROFILE_LIMITS,
  CLINIC_TIMEZONES,
  NOTIFICATION_CATEGORY_VALUES,
  OPERATING_HOURS_LIMITS,
} from "../constants/clinic.js";
import { COORDINATOR_DEPARTMENTS } from "../constants/coordinator.js";
import { DOCTOR_DEPARTMENTS } from "../constants/doctorProfile.js";
import { isValidPhoneNumber } from "../utils/phone.js";

const timeSchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use 24-hour HH:MM time.");

const optionalText = (maximum, label) =>
  z.preprocess(
    (value) =>
      typeof value === "string" ? value.trim().replace(/\s+/g, " ") : value,
    z
      .string()
      .max(maximum, `${label} cannot exceed ${maximum} characters.`)
      .optional()
  );

const optionalEmail = z.preprocess(
  (value) => (typeof value === "string" ? value.trim().toLowerCase() : value),
  z
    .union([
      z.literal(""),
      z
        .string()
        .email("Enter a valid email address.")
        .max(CLINIC_PROFILE_LIMITS.EMAIL_MAX),
    ])
    .optional()
);

const optionalPhone = z.preprocess(
  (value) => (typeof value === "string" ? value.trim() : value),
  z
    .union([
      z.literal(""),
      z.string().refine(isValidPhoneNumber, "Enter a valid phone number."),
    ])
    .optional()
);

const optionalPublicUrl = (label) =>
  z.preprocess(
    (value) => (typeof value === "string" ? value.trim() : value),
    z
      .union([
        z.literal(""),
        z
          .string()
          .refine(
            (value) => {
              try {
                const url = new URL(value);
                return url.protocol === "https:" || url.protocol === "http:";
              } catch {
                return false;
              }
            },
            `${label} must be a complete http or https URL.`
          )
          .max(CLINIC_PROFILE_LIMITS.WEBSITE_MAX),
      ])
      .optional()
  );

export const clinicProfileSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Clinic name is required.")
      .max(CLINIC_PROFILE_LIMITS.NAME_MAX)
      .optional(),
    legalName: optionalText(
      CLINIC_PROFILE_LIMITS.LEGAL_NAME_MAX,
      "Legal name"
    ),
    description: optionalText(
      CLINIC_PROFILE_LIMITS.DESCRIPTION_MAX,
      "Short description"
    ),
    about: optionalText(CLINIC_PROFILE_LIMITS.ABOUT_MAX, "About text"),
    registrationNumber: optionalText(
      CLINIC_PROFILE_LIMITS.REGISTRATION_NUMBER_MAX,
      "Registration number"
    ),
    email: optionalEmail,
    phone: optionalPhone,
    alternatePhone: optionalPhone,
    website: optionalPublicUrl("Website"),
    logoUrl: z
      .preprocess(
        (value) => (typeof value === "string" ? value.trim() : value),
        z
          .union([
            z.literal(""),
            z
              .string()
              .refine(
                (value) => {
                  try {
                    const url = new URL(value);
                    return url.protocol === "https:" || url.protocol === "http:";
                  } catch {
                    return false;
                  }
                },
                "Logo URL must be a complete http or https URL."
              )
              .max(CLINIC_PROFILE_LIMITS.LOGO_URL_MAX),
          ])
          .optional()
      ),
    timezone: z.enum([...CLINIC_TIMEZONES]).optional(),
    address: z
      .object({
        line1: optionalText(
          CLINIC_PROFILE_LIMITS.ADDRESS_LINE_MAX,
          "Address line"
        ),
        line2: optionalText(
          CLINIC_PROFILE_LIMITS.ADDRESS_LINE_MAX,
          "Address line"
        ),
        city: optionalText(CLINIC_PROFILE_LIMITS.CITY_MAX, "City"),
        state: optionalText(CLINIC_PROFILE_LIMITS.STATE_MAX, "State"),
        postalCode: optionalText(
          CLINIC_PROFILE_LIMITS.POSTAL_CODE_MAX,
          "Postal code"
        ),
        country: optionalText(CLINIC_PROFILE_LIMITS.COUNTRY_MAX, "Country"),
      })
      .strict()
      .optional(),
  })
  .strict()
  .refine(
    (value) => Object.keys(value).length > 0,
    "Provide at least one clinic profile detail to update."
  );

const breakIntervalSchema = z
  .object({
    startTime: timeSchema,
    endTime: timeSchema,
    label: optionalText(OPERATING_HOURS_LIMITS.MAX_BREAK_LABEL, "Break label"),
  })
  .strict()
  .refine(
    (value) => value.startTime < value.endTime,
    "Break end time must be later than its start time."
  );

const operatingDaySchema = z
  .object({
    dayOfWeek: z.number().int().min(0).max(6),
    isOpen: z.boolean(),
    openTime: timeSchema,
    closeTime: timeSchema,
    breaks: z
      .array(breakIntervalSchema)
      .max(
        OPERATING_HOURS_LIMITS.MAX_BREAKS_PER_DAY,
        `A day cannot contain more than ${OPERATING_HOURS_LIMITS.MAX_BREAKS_PER_DAY} breaks.`
      )
      .optional()
      .default([]),
  })
  .strict()
  .superRefine((value, context) => {
    if (!value.isOpen) return;

    if (value.openTime >= value.closeTime) {
      context.addIssue({
        code: "custom",
        path: ["closeTime"],
        message: "Closing time must be later than opening time.",
      });
    }

    for (const interval of value.breaks) {
      if (
        interval.startTime < value.openTime ||
        interval.endTime > value.closeTime
      ) {
        context.addIssue({
          code: "custom",
          path: ["breaks"],
          message: "Breaks must fall within the clinic's opening hours.",
        });
        break;
      }
    }
  });

export const operatingHoursSchema = z
  .object({
    configured: z.boolean().optional().default(true),
    days: z
      .array(operatingDaySchema)
      .length(7, "Operating hours must include all seven days.")
      .superRefine((days, context) => {
        const unique = new Set(days.map((day) => day.dayOfWeek));
        if (unique.size !== 7) {
          context.addIssue({
            code: "custom",
            message: "Each weekday must appear exactly once.",
          });
        }
      }),
  })
  .strict();

const departmentEnum = z.enum([...DOCTOR_DEPARTMENTS]);
const operationalDepartmentEnum = z.enum([
  ...Object.values(COORDINATOR_DEPARTMENTS),
]);

export const departmentsSchema = z
  .object({
    disabledClinicalDepartments: z
      .array(departmentEnum)
      .max(DOCTOR_DEPARTMENTS.length)
      .optional()
      .default([]),
    disabledOperationalDepartments: z
      .array(operationalDepartmentEnum)
      .max(Object.values(COORDINATOR_DEPARTMENTS).length)
      .optional()
      .default([]),
  })
  .strict();

const integerSetting = (minimum, maximum, label) =>
  z
    .number()
    .int(`${label} must be a whole number.`)
    .min(minimum, `${label} must be at least ${minimum}.`)
    .max(maximum, `${label} cannot exceed ${maximum}.`);

export const appointmentSettingsSchema = z
  .object({
    defaultDurationMinutes: integerSetting(
      APPOINTMENT_SETTING_LIMITS.DURATION_MIN,
      APPOINTMENT_SETTING_LIMITS.DURATION_MAX,
      "Default duration"
    ).optional(),
    bufferMinutes: integerSetting(
      APPOINTMENT_SETTING_LIMITS.BUFFER_MIN,
      APPOINTMENT_SETTING_LIMITS.BUFFER_MAX,
      "Buffer"
    ).optional(),
    minimumAdvanceMinutes: integerSetting(
      APPOINTMENT_SETTING_LIMITS.MIN_ADVANCE_MIN,
      APPOINTMENT_SETTING_LIMITS.MIN_ADVANCE_MAX,
      "Minimum advance notice"
    ).optional(),
    maximumAdvanceDays: integerSetting(
      APPOINTMENT_SETTING_LIMITS.MAX_ADVANCE_DAYS_MIN,
      APPOINTMENT_SETTING_LIMITS.MAX_ADVANCE_DAYS_MAX,
      "Maximum booking window"
    ).optional(),
    allowPatientCancellation: z.boolean().optional(),
    cancellationCutoffMinutes: integerSetting(
      APPOINTMENT_SETTING_LIMITS.CUTOFF_MIN,
      APPOINTMENT_SETTING_LIMITS.CUTOFF_MAX,
      "Cancellation cutoff"
    ).optional(),
    allowPatientReschedule: z.boolean().optional(),
    rescheduleCutoffMinutes: integerSetting(
      APPOINTMENT_SETTING_LIMITS.CUTOFF_MIN,
      APPOINTMENT_SETTING_LIMITS.CUTOFF_MAX,
      "Reschedule cutoff"
    ).optional(),
  })
  .strict()
  .refine(
    (value) => Object.keys(value).length > 0,
    "Provide at least one appointment setting to update."
  );

const notificationShape = Object.fromEntries(
  NOTIFICATION_CATEGORY_VALUES.map((category) => [
    category,
    z.boolean().optional(),
  ])
);

export const notificationSettingsSchema = z
  .object(notificationShape)
  .strict()
  .refine(
    (value) => Object.keys(value).length > 0,
    "Provide at least one notification category to update."
  );

const serviceNameSchema = z
  .string()
  .trim()
  .transform((value) => value.replace(/\s+/g, " "))
  .pipe(
    z
      .string()
      .min(2, "Service name is required.")
      .max(200, "Service name cannot exceed 200 characters.")
  );

const serviceCodeSchema = z.preprocess(
  (value) => (typeof value === "string" ? value.trim().toUpperCase() : value),
  z
    .union([z.literal(""), z.string().max(60)])
    .optional()
);

const moneySchema = z
  .number()
  .finite("Enter a valid amount.")
  .min(0, "Amount must be zero or greater.")
  .max(1_000_000, "Amount cannot exceed 1,000,000.");

const effectiveFromSchema = z
  .string()
  .trim()
  .refine(
    (value) => !Number.isNaN(new Date(value).getTime()),
    "Enter a valid effective date."
  )
  .optional();

export const createClinicServiceSchema = z
  .object({
    testCode: serviceCodeSchema,
    testName: serviceNameSchema,
    amount: moneySchema,
    currency: z.literal(CLINIC_CURRENCY).optional(),
    active: z.boolean().optional(),
    effectiveFrom: effectiveFromSchema,
  })
  .strict();

export const updateClinicServiceSchema = z
  .object({
    testCode: serviceCodeSchema,
    testName: serviceNameSchema.optional(),
    amount: moneySchema.optional(),
    currency: z.literal(CLINIC_CURRENCY).optional(),
    active: z.boolean().optional(),
    effectiveFrom: effectiveFromSchema,
  })
  .strict()
  .refine(
    (value) => Object.keys(value).length > 0,
    "Provide at least one service detail to update."
  );

export const clinicServiceParamsSchema = z
  .object({
    serviceId: z.string().regex(/^[a-f\d]{24}$/i, "Invalid service identifier."),
  })
  .strict();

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

export const clinicServiceQuerySchema = z
  .object({
    q: z.preprocess(
      (value) => (typeof value === "string" ? value.trim() : value),
      z.string().max(100).optional()
    ),
    status: z.enum(["all", "active", "inactive"]).optional().default("all"),
    page: integerQuery(1, 1_000_000),
    limit: integerQuery(20, 50),
  })
  .strict();
