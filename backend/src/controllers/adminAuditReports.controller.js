import { z } from "zod";
import { getAdminAppointmentReport, getAdminClinicalAudit, getAdminConfigurationHistory, getAdminStaffActivity, searchAdminAudit } from "../services/adminAuditReports.service.js";
import { APPOINTMENT_STATUS, APPOINTMENT_TYPES } from "../constants/appointment.js";
import { STAFF_ACTIVITY_CATEGORY } from "../constants/staff.js";
import { STAFF_DESIGNATIONS } from "../constants/roles.js";
import { dateOnlySchema, validateRange, rangeShape } from "../validators/admin.validators.js";

const id = z.string().regex(/^[a-f\d]{24}$/i);
const page = z.preprocess((v) => v === undefined ? 1 : Number(v), z.number().int().min(1).max(100000));
const limit = z.preprocess((v) => v === undefined ? 20 : Number(v), z.number().int().min(1).max(50));
const listSchema = z.object({ ...rangeShape, page, limit, category: z.enum(Object.values(STAFF_ACTIVITY_CATEGORY)).optional(), action: z.string().trim().max(80).optional(), role: z.enum(["patient", "doctor", "staff", "admin"]).optional(), designation: z.enum(Object.values(STAFF_DESIGNATIONS)).optional(), userId: id.optional(), q: z.string().trim().max(100).optional() }).strict().superRefine(validateRange);
const appointmentSchema = z.object({ from: dateOnlySchema, to: dateOnlySchema, doctorId: id.optional(), status: z.enum(Object.values(APPOINTMENT_STATUS)).optional(), type: z.enum(Object.values(APPOINTMENT_TYPES)).optional() }).strict().superRefine(validateRange);
const send = async (req, res, schema, fn, message) => {
  const parsed = schema.safeParse(req.query);
  if (!parsed.success) return res.status(400).json({ success: false, message: "Request validation failed", errors: parsed.error.issues.map((issue) => ({ field: issue.path.join("."), message: issue.message })) });
  return res.json({ success: true, message, data: await fn(parsed.data) });
};
export const searchAuditController = (req, res) => send(req, res, listSchema, searchAdminAudit, "Audit activity retrieved successfully.");
export const clinicalAuditController = (req, res) => send(req, res, listSchema, getAdminClinicalAudit, "Clinical access audit retrieved successfully.");
export const staffActivityController = (req, res) => send(req, res, listSchema, getAdminStaffActivity, "Staff activity retrieved successfully.");
export const configurationHistoryController = (req, res) => send(req, res, listSchema, getAdminConfigurationHistory, "Configuration history retrieved successfully.");
export const appointmentReportController = (req, res) => send(req, res, appointmentSchema, getAdminAppointmentReport, "Appointment report retrieved successfully.");
