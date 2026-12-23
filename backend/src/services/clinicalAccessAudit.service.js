import StaffActivity from "../models/StaffActivity.js";
import { STAFF_ACTIVITY_CATEGORY, STAFF_TASK_REFERENCE_TYPE } from "../constants/staff.js";
import logger from "../config/logger.js";

const OBJECT_ID = /^[a-f\d]{24}$/i;
const RULES = [
  [/\/patients\/me\/(?:medical-history|visit-history|clinical-notes|allergies|conditions|prescriptions|lab-reports|diagnostic-reports|documents)(?:\/|$)/, "patient_portal_record", "patient"],
  [/\/patients\/[^/]+\/(?:medical-history|clinical-notes|prescriptions|lab-reports|diagnostic-reports|documents)(?:\/|$)/, "patient_record", "patient"],
  [/\/doctor\/(?:patients|appointments|consultations|prescriptions|diagnostic-reports)(?:\/|$)/, "doctor_clinical_record", "appointment"],
  [/\/staff\/(?:nursing|lab|pharmacy)(?:\/|$)/, "staff_clinical_workflow", "patient"],
];

const classify = (req) => {
  const path = `${req.baseUrl || ""}${req.path || ""}`;
  const rule = RULES.find(([pattern]) => pattern.test(path));
  if (!rule) return null;
  const [, resource, defaultReference] = rule;
  const ids = path.match(/[a-f\d]{24}/gi) || [];
  const referenceId = ids.at(-1) || (req.user?.role === "patient" ? req.user.id : null);
  if (!referenceId || !OBJECT_ID.test(referenceId)) return null;
  const type = path.includes("prescription") ? STAFF_TASK_REFERENCE_TYPE.PRESCRIPTION
    : path.includes("diagnostic") || path.includes("lab-reports") ? STAFF_TASK_REFERENCE_TYPE.DIAGNOSTIC_REPORT
      : path.includes("clinical-notes") || path.includes("consultation") ? STAFF_TASK_REFERENCE_TYPE.CLINICAL_NOTE
        : path.includes("documents") ? STAFF_TASK_REFERENCE_TYPE.PATIENT_DOCUMENT
          : path.includes("vitals") ? STAFF_TASK_REFERENCE_TYPE.VITALS
            : path.includes("medical-history") ? STAFF_TASK_REFERENCE_TYPE.MEDICAL_HISTORY
              : path.includes("/appointments/") || defaultReference === "appointment" ? STAFF_TASK_REFERENCE_TYPE.APPOINTMENT : STAFF_TASK_REFERENCE_TYPE.PATIENT;
  const action = path.includes("download") || path.includes("document") ? "download"
    : path.includes("release") ? "release"
      : req.method === "GET" ? "read"
        : ["POST", "PUT", "PATCH"].includes(req.method) ? (req.method === "POST" ? "create" : "update")
          : req.method.toLowerCase();
  return { resource, referenceId, referenceType: type, action };
};

export const attachClinicalAccessAudit = (req, res) => {
  const event = classify(req);
  if (!event) return;
  res.once("finish", () => {
    const outcome = res.statusCode === 403 ? "denied" : res.statusCode >= 400 ? "error" : "success";
    StaffActivity.create({
      actorId: req.user.id,
      category: STAFF_ACTIVITY_CATEGORY.CLINICAL_ACCESS,
      action: `${event.action}:${event.resource}`,
      description: `Clinical ${event.action} access to ${event.resource.replaceAll("_", " ")}.`,
      referenceType: event.referenceType,
      referenceId: event.referenceId,
      outcome,
    }).catch((error) => logger.error({ errorName: error?.name, category: "clinical_access" }, "Could not persist clinical access audit event"));
  });
};
