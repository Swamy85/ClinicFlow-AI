import { z } from "zod";

import {
  APPOINTMENT_TYPES,
} from "../constants/appointment.js";
import {
  COMMUNICATION_CATEGORIES,
  COMMUNICATION_CHANNELS,
  QUEUE_LIMITS,
  QUEUE_STATUS,
  RECEPTIONIST_APPOINTMENT_LIMITS,
  RECEPTIONIST_APPOINTMENT_VIEWS,
  RECEPTIONIST_PATIENT_LIMITS,
  COMMUNICATION_LIMITS,
} from "../constants/receptionist.js";
import { isValidPhoneNumber } from "../utils/phone.js";

const objectIdSchema = z
  .string()
  .regex(/^[a-f\d]{24}$/i, "Invalid ID format.");

const paginationNumber = (defaultValue, maximum) =>
  z.preprocess(
    (value) => (value === undefined
      ? defaultValue
      : typeof value === "string" && /^\d+$/.test(value)
        ? Number(value)
        : value),
    z.number().int().min(1).max(maximum)
  );

const calendarDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must use YYYY-MM-DD format.")
  .refine((value) => {
    const date = new Date(`${value}T00:00:00.000Z`);
    return (
      !Number.isNaN(date.getTime()) &&
      date.toISOString().slice(0, 10) === value
    );
  }, "A valid calendar date is required.");

const futureDateTimeSchema = z
  .string()
  .datetime({
    offset: true,
    message: "A valid ISO 8601 date and time is required.",
  })
  .refine((value) => new Date(value).getTime() > Date.now(), {
    message: "Appointment must be scheduled in the future.",
  });

const normalizeText = (value) => value.trim().replace(/\s+/g, " ");

const phoneSchema = z
  .string()
  .transform(normalizeText)
  .pipe(z.string().max(25, "Phone number cannot exceed 25 characters."))
  .refine(isValidPhoneNumber, "Enter a valid phone number.");

const emergencyContactSchema = z
  .object({
    name: z
      .string()
      .transform(normalizeText)
      .pipe(z.string().min(1, "Contact name is required.").max(100)),
    relationship: z
      .string()
      .transform(normalizeText)
      .pipe(z.string().min(1, "Relationship is required.").max(60)),
    phone: phoneSchema,
  })
  .strict();

export const receptionistPatientRegistrationSchema = z
  .object({
    fullName: z
      .string()
      .transform(normalizeText)
      .pipe(
        z
          .string()
          .min(2, "Full name must contain at least 2 characters.")
          .max(100, "Full name cannot exceed 100 characters.")
      ),
    email: z
      .string()
      .trim()
      .email("Enter a valid email address.")
      .max(254)
      .transform((value) => value.toLowerCase()),
    dateOfBirth: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Enter a valid date of birth.")
      .refine((value) => {
        const date = new Date(`${value}T00:00:00.000Z`);
        return (
          !Number.isNaN(date.getTime()) &&
          date.toISOString().slice(0, 10) === value
        );
      }, "Enter a valid date of birth.")
      .refine(
        (value) => value <= new Date().toISOString().slice(0, 10),
        "Date of birth cannot be in the future."
      )
      .transform((value) => new Date(`${value}T00:00:00.000Z`))
      .optional(),
    phone: phoneSchema.optional(),
    address: z
      .string()
      .trim()
      .max(500, "Address cannot exceed 500 characters.")
      .optional()
      .default(""),
    emergencyContact: emergencyContactSchema.optional(),
    confirmDuplicate: z.boolean().optional().default(false),
  })
  .strict();

export const receptionistPatientSearchQuerySchema = z
  .object({
    q: z
      .string()
      .trim()
      .min(2, "Enter at least 2 characters to search.")
      .max(80, "Search cannot exceed 80 characters."),
    page: paginationNumber(1, 1_000_000),
    limit: paginationNumber(
      RECEPTIONIST_PATIENT_LIMITS.DEFAULT_LIST_LIMIT,
      RECEPTIONIST_PATIENT_LIMITS.MAX_LIST_LIMIT
    ),
  })
  .strict();

export const receptionistPatientIdSchema = z.object({
  patientId: objectIdSchema,
});

export const receptionistAppointmentListQuerySchema = z
  .object({
    view: z
      .enum(RECEPTIONIST_APPOINTMENT_VIEWS)
      .optional()
      .default("today"),
    q: z
      .string()
      .trim()
      .max(80, "Search cannot exceed 80 characters.")
      .optional()
      .default(""),
    doctorId: objectIdSchema.optional(),
    page: paginationNumber(1, 1_000_000),
    limit: paginationNumber(
      RECEPTIONIST_APPOINTMENT_LIMITS.DEFAULT_LIST_LIMIT,
      RECEPTIONIST_APPOINTMENT_LIMITS.MAX_LIST_LIMIT
    ),
  })
  .strict();

export const receptionistAppointmentIdSchema = z.object({
  appointmentId: objectIdSchema,
});

export const receptionistBookingSchema = z
  .object({
    patientId: objectIdSchema,
    doctorId: objectIdSchema,
    scheduledAt: futureDateTimeSchema,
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

export const receptionistRescheduleSchema = z
  .object({
    scheduledAt: futureDateTimeSchema,
  })
  .strict();

export const receptionistAvailabilityQuerySchema = z
  .object({
    date: calendarDateSchema,
  })
  .strict();

export const receptionistQueueListQuerySchema = z
  .object({
    status: z
      .enum([
        "active",
        ...Object.values(QUEUE_STATUS),
      ])
      .optional()
      .default("active"),
    doctorId: objectIdSchema.optional(),
    q: z
      .string()
      .trim()
      .max(80, "Search cannot exceed 80 characters.")
      .optional()
      .default(""),
    page: paginationNumber(1, 1_000_000),
    limit: paginationNumber(
      QUEUE_LIMITS.DEFAULT_LIST_LIMIT,
      QUEUE_LIMITS.MAX_LIST_LIMIT
    ),
  })
  .strict();

export const receptionistQueueStatusSchema = z
  .object({
    status: z.enum([
      QUEUE_STATUS.WAITING,
      QUEUE_STATUS.CALLED,
      QUEUE_STATUS.REMOVED,
    ]),
    removedReason: z
      .string()
      .trim()
      .max(300, "Reason cannot exceed 300 characters.")
      .optional()
      .default(""),
  })
  .strict();

export const receptionistQueueEntryIdSchema = z.object({
  queueEntryId: objectIdSchema,
});

export const receptionistCommunicationSendSchema = z
  .object({
    patientId: objectIdSchema,
    category: z.enum(Object.values(COMMUNICATION_CATEGORIES)),
    channel: z.enum([
      COMMUNICATION_CHANNELS.IN_APP,
      COMMUNICATION_CHANNELS.EMAIL,
    ]),
    appointmentId: objectIdSchema.optional(),
    requestId: z
      .string()
      .trim()
      .min(8, "A valid request ID is required.")
      .max(80)
      .regex(/^[A-Za-z0-9_-]+$/, "Invalid request ID.")
      .optional(),
  })
  .strict()
  .superRefine((value, context) => {
    const requiresAppointment = ![
      COMMUNICATION_CATEGORIES.GENERAL_ADMINISTRATIVE,
    ].includes(value.category);

    if (requiresAppointment && !value.appointmentId) {
      context.addIssue({
        code: "custom",
        path: ["appointmentId"],
        message: "Select an appointment for this message type.",
      });
    }

    if (!requiresAppointment && !value.requestId) {
      context.addIssue({
        code: "custom",
        path: ["requestId"],
        message: "A request ID is required for administrative messages.",
      });
    }
  });

export const receptionistCommunicationHistoryQuerySchema = z
  .object({
    patientId: objectIdSchema,
    limit: paginationNumber(
      COMMUNICATION_LIMITS.DEFAULT_HISTORY_LIMIT,
      COMMUNICATION_LIMITS.MAX_HISTORY_LIMIT
    ),
  })
  .strict();
