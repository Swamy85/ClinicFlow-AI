import {
  getUpcomingPatientAppointments,
  getPatientAppointmentHistory,
  getPatientAppointmentStatistics,
} from "../../../services/appointment.service.js";
import {
  getPatientMedicalHistory,
  getPatientAllergies,
  getPatientConditions,
} from "../../../services/patient.service.js";
import { getPatientVisibleClinicalNotes } from "../../../services/clinicalNotes.service.js";
import { getPatientLabReports } from "../../../services/labReport.service.js";
import { getPatientDiagnosticReports } from "../../../services/diagnosticReport.service.js";
import {
  getPatientPrescriptions,
  getPatientPrescriptionDetails,
} from "../../../services/prescription.service.js";
import { getPatientInvoices } from "../../../services/invoice.service.js";
import { getPatientPayments } from "../../../services/payment.service.js";
import { getClinicRuntimeSettings } from "../../../services/clinicRuntime.service.js";

const MAX_CONTEXT_ITEMS = 10;
const MAX_RECENT_APPOINTMENTS = 5;
const MAX_PRESCRIPTION_DETAILS = 5;
const MAX_CLINICAL_NOTE_CHARS = 800;

/**
 * Patient-scoped data retrieval for the Patient AI Assistant.
 *
 * Every retrieval is scoped exclusively to the authenticated patient's ID,
 * which is derived from the server session — never from client input.
 * Existing access controls (release status, ownership) are enforced by the
 * underlying services.
 */

const isValidPatientId = (value) =>
  typeof value === "string" && /^[a-f\d]{24}$/i.test(value);

const validatePatientId = (patientId) => {
  if (!isValidPatientId(patientId)) {
    const error = new Error("Authenticated patient identity is invalid.");
    error.statusCode = 401;
    throw error;
  }
};

const trimStrings = (value, max = 200) => {
  if (typeof value !== "string") return String(value ?? "");
  return value.length > max ? `${value.slice(0, max)}…` : value;
};

const formatDateOnly = (value) => {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString().slice(0, 10);
};

const formatDateTime = (value) => {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
};

const formatClinicDateTime = (value, timezone) => {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;

  try {
    return new Intl.DateTimeFormat("en-US", {
      timeZone: timezone,
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    }).format(date);
  } catch {
    return date.toISOString();
  }
};

const doctorName = (doctor) =>
  doctor?.fullName || doctor?.name || null;

const mapPrescriptionMedications = (medications) =>
  (Array.isArray(medications) ? medications : []).map((medication) => ({
    name: medication.medicationName || null,
    strength: medication.strength || null,
    dosage: medication.dosage || null,
    route: medication.route || null,
    frequency: medication.frequency || null,
    duration: medication.duration || null,
    quantity: medication.quantity || null,
    instructions: medication.instructions || null,
  }));

/**
 * Build a compact, patient-specific context summary from all authorized
 * data sources. The assistant uses this as grounding context; it does not
 * include raw documents or full report content.
 *
 * @param {string} patientId - Authenticated patient ObjectId string
 * @returns {Promise<object>}
 */
export const retrievePatientContext = async (patientId) => {
  validatePatientId(patientId);

  const clinicSettings = await getClinicRuntimeSettings().catch(() => null);
  const timezone =
    clinicSettings?.profile?.timezone || "Asia/Kolkata";

  const [
    upcomingAppointments,
    appointmentHistory,
    appointmentStats,
    medicalHistory,
    allergies,
    conditions,
    clinicalNotes,
    labReports,
    diagnosticReports,
    prescriptions,
    invoices,
    payments,
  ] = await Promise.all([
    getUpcomingPatientAppointments(patientId).catch(() => []),
    getPatientAppointmentHistory({
      patientId,
      page: 1,
      limit: MAX_RECENT_APPOINTMENTS,
    }).catch(() => ({ appointments: [] })),
    getPatientAppointmentStatistics(patientId).catch(() => ({
      upcoming: 0, completed: 0, cancelled: 0, total: 0,
    })),
    getPatientMedicalHistory(patientId).catch(() => []),
    getPatientAllergies(patientId).catch(() => []),
    getPatientConditions(patientId).catch(() => []),
    getPatientVisibleClinicalNotes({ patientId, page: 1, limit: 5 }).catch(() => ({ notes: [] })),
    getPatientLabReports({ patientId, page: 1, limit: 5 }).catch(() => ({ reports: [] })),
    getPatientDiagnosticReports({ patientId, page: 1, limit: 5 }).catch(() => ({ reports: [] })),
    getPatientPrescriptions({ patientId, page: 1, limit: 5 }).catch(() => ({ prescriptions: [] })),
    getPatientInvoices({ patientId, page: 1, limit: 5 }).catch(() => ({ invoices: [] })),
    getPatientPayments({ patientId, page: 1, limit: 5 }).catch(() => ({ payments: [] })),
  ]);

  const prescriptionSummaries = prescriptions.prescriptions || [];
  const prescriptionDetails = await Promise.all(
    prescriptionSummaries
      .slice(0, MAX_PRESCRIPTION_DETAILS)
      .map((prescription) =>
        getPatientPrescriptionDetails({
          patientId,
          prescriptionId: prescription.id,
        }).catch(() => null)
      )
  );

  return {
    patientId,
    retrievedAt: new Date().toISOString(),
    timezone,
    appointments: {
      timezone,
      upcoming: (upcomingAppointments || []).map((a) => ({
        id: a._id ? String(a._id) : String(a.id),
        doctorName: doctorName(a.doctorId),
        scheduledAt: formatClinicDateTime(a.scheduledAt, timezone),
        scheduledAtUtc: formatDateTime(a.scheduledAt),
        durationMinutes: a.durationMinutes || null,
        type: a.type || null,
        status: a.status || null,
      })),
      recent: (appointmentHistory.appointments || []).map((a) => ({
        id: a._id ? String(a._id) : String(a.id),
        doctorName: doctorName(a.doctorId),
        scheduledAt: formatClinicDateTime(a.scheduledAt, timezone),
        scheduledAtUtc: formatDateTime(a.scheduledAt),
        durationMinutes: a.durationMinutes || null,
        type: a.type || null,
        status: a.status || null,
        cancellationReason: a.cancellationReason || null,
      })),
      statistics: appointmentStats || {},
    },
    medicalHistory: (medicalHistory || []).slice(0, MAX_CONTEXT_ITEMS).map((r) => ({
      title: r.title,
      category: r.category || null,
      occurredAt: formatDateOnly(r.occurredAt),
    })),
    allergies: (allergies || []).slice(0, MAX_CONTEXT_ITEMS).map((r) => ({
      name: r.name,
      severity: r.severity || null,
      status: r.status || null,
      reaction: r.reaction || null,
    })),
    conditions: (conditions || []).slice(0, MAX_CONTEXT_ITEMS).map((r) => ({
      name: r.name,
      status: r.status || null,
      severity: r.severity || null,
      diagnosedAt: formatDateOnly(r.diagnosedAt),
    })),
    clinicalNotes: (clinicalNotes.notes || []).map((n) => ({
      title: n.title || "Clinical note",
      author: n.author?.name || null,
      releasedAt: formatClinicDateTime(n.releasedAt, timezone),
      content: trimStrings(n.content || "", MAX_CLINICAL_NOTE_CHARS),
    })),
    labReports: (labReports.reports || []).map((r) => ({
      title: r.reportTitle || r.title || "Lab report",
      testName: r.testName || null,
      labName: r.labName || null,
      reportDate: formatDateOnly(r.reportDate),
      status: r.status || null,
      hasDocument: Boolean(r.hasDocument),
    })),
    diagnosticReports: (diagnosticReports.reports || []).map((r) => ({
      title: r.reportTitle || "Diagnostic report",
      diagnosticType: r.diagnosticType || null,
      procedureName: r.procedureName || null,
      facilityName: r.facilityName || null,
      reportDate: formatDateOnly(r.reportDate),
      status: r.status || null,
      hasDocument: Boolean(r.hasDocument),
    })),
    prescriptions: prescriptionSummaries.map((p, index) => {
      const details = prescriptionDetails[index] || null;
      return {
        prescriptionNumber: p.prescriptionNumber || null,
        issueDate: formatDateOnly(p.issueDate),
        validUntil: formatDateOnly(p.validUntil),
        status: p.status || null,
        doctorName: p.doctor?.name || null,
        detailsAvailable: Boolean(details),
        instructions: details?.instructions || null,
        medications: mapPrescriptionMedications(details?.medications),
      };
    }),
    invoices: (invoices.invoices || []).map((i) => ({
      invoiceNumber: i.invoiceNumber || null,
      total: i.total || null,
      balance: i.balance || null,
      status: i.status || null,
      issuedAt: formatDateOnly(i.issuedAt),
      currency: i.currency || null,
    })),
    payments: (payments.payments || []).map((p) => ({
      amount: p.amount || null,
      currency: p.currency || null,
      status: p.status || null,
      transactionDate: formatClinicDateTime(p.transactionDate, timezone),
    })),
  };
};

export { MAX_CONTEXT_ITEMS };
