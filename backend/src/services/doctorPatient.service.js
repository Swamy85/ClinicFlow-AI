import mongoose from "mongoose";

import Allergy from "../models/Allergy.js";
import Appointment from "../models/Appointment.js";
import Consultation from "../models/Consultation.js";
import MedicalCondition from "../models/MedicalCondition.js";
import MedicalHistory from "../models/MedicalHistory.js";
import Prescription from "../models/Prescription.js";
import User from "../models/User.js";

import { APPOINTMENT_STATUS } from "../constants/appointment.js";
import { USER_ROLES } from "../constants/roles.js";
import { doctorPrescriptionInternal } from "./doctorPrescription.service.js";

const PATIENT_SELECT = "fullName email dateOfBirth bloodGroup status emergencyContact createdAt";
const PATIENT_DIRECTORY_SELECT = "fullName email dateOfBirth bloodGroup status emergencyContact";
const UPCOMING_APPOINTMENT_STATUSES = [
  APPOINTMENT_STATUS.PENDING,
  APPOINTMENT_STATUS.CONFIRMED,
];
const ATTENDED_APPOINTMENT_STATUSES = [
  APPOINTMENT_STATUS.CONFIRMED,
  APPOINTMENT_STATUS.COMPLETED,
];
const NON_VISIT_APPOINTMENT_STATUSES = [
  APPOINTMENT_STATUS.CANCELLED,
  APPOINTMENT_STATUS.NO_SHOW,
];

const PRESCRIPTION_SUMMARY_SELECT = [
  "prescriptionNumber",
  "issueDate",
  "validUntil",
  "status",
  "medications",
  "document",
  "documentStatus",
  "finalizedAt",
  "amendedAt",
  "amendsPrescriptionId",
  "amendmentNumber",
  "amendmentReason",
  "supersededBy",
  "supersededAt",
  "releasedAt",
  "appointmentId",
  "patientId",
  "doctorId",
  "createdAt",
  "updatedAt",
].join(" ");

const createServiceError = (message, statusCode) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const isValidId = (value) =>
  typeof value === "string" && /^[a-f\d]{24}$/i.test(value);

const toObjectId = (value) => new mongoose.Types.ObjectId(value);

const normalizeId = (value) => {
  if (!value) return null;
  const raw = value._id || value;
  return raw ? String(raw) : null;
};

const serializeDate = (value) => {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
};

const serializeDateOnly = (value) => {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString().slice(0, 10);
};

const calculateAge = (dateOfBirth, now = new Date()) => {
  if (!dateOfBirth) return null;
  const birth = dateOfBirth instanceof Date ? dateOfBirth : new Date(dateOfBirth);
  if (Number.isNaN(birth.getTime()) || birth > now) return null;

  let age = now.getUTCFullYear() - birth.getUTCFullYear();
  const monthDifference = now.getUTCMonth() - birth.getUTCMonth();
  if (
    monthDifference < 0 ||
    (monthDifference === 0 && now.getUTCDate() < birth.getUTCDate())
  ) {
    age -= 1;
  }
  return age >= 0 ? age : null;
};

const serializeEmergencyContact = (contact) => contact ? {
  name: contact.name || null,
  relationship: contact.relationship || null,
  phone: contact.phone || null,
} : null;

const serializePatientProfile = (patient, now = new Date()) => ({
  id: normalizeId(patient),
  identifier: normalizeId(patient),
  name: patient.fullName || "Patient",
  dateOfBirth: serializeDateOnly(patient.dateOfBirth),
  age: calculateAge(patient.dateOfBirth, now),
  bloodGroup: patient.bloodGroup || null,
  email: patient.email || null,
  accountStatus: patient.status || null,
  emergencyContact: serializeEmergencyContact(patient.emergencyContact),
  registeredAt: serializeDate(patient.createdAt),
});

const serializePatientDirectoryEntry = (patient, stats, now = new Date()) => ({
  ...serializePatientProfile(patient, now),
  totalAppointments: stats.totalAppointments,
  lastAppointmentAt: serializeDate(stats.lastAttendedAt),
  nextAppointmentAt: serializeDate(stats.nextUpcomingAt),
  relationship: stats.nextUpcomingAt ? "upcoming" : "past",
  lastScheduledAt: serializeDate(stats.lastScheduledAt),
});

const serializeAppointment = (appointment, consultationAppointmentIds = new Set()) => ({
  id: normalizeId(appointment),
  scheduledAt: serializeDate(appointment.scheduledAt),
  durationMinutes: appointment.durationMinutes ?? null,
  type: appointment.type || null,
  status: appointment.status || null,
  reason: appointment.reason || "",
  createdAt: serializeDate(appointment.createdAt),
  confirmedAt: serializeDate(appointment.confirmedAt),
  completedAt: serializeDate(appointment.completedAt),
  cancelledAt: appointment.status === APPOINTMENT_STATUS.CANCELLED
    ? serializeDate(appointment.cancelledAt)
    : null,
  noShowAt: appointment.status === APPOINTMENT_STATUS.NO_SHOW
    ? serializeDate(appointment.noShowAt)
    : null,
  hasConsultation: consultationAppointmentIds.has(normalizeId(appointment)),
});

const serializeMedicalHistory = (record) => ({
  id: normalizeId(record),
  category: record.category,
  title: record.title,
  description: record.description || "",
  occurredAt: serializeDate(record.occurredAt),
  recordedAt: serializeDate(record.createdAt),
});

const serializeCondition = (record) => ({
  id: normalizeId(record),
  name: record.name,
  category: record.category || null,
  description: record.description || "",
  diagnosedAt: serializeDate(record.diagnosedAt),
  status: record.status || null,
  severity: record.severity || null,
  notes: record.notes || "",
  recordedAt: serializeDate(record.createdAt),
});

const serializeAllergy = (record) => ({
  id: normalizeId(record),
  name: record.name,
  category: record.category || null,
  reaction: record.reaction || "",
  severity: record.severity || null,
  identifiedAt: serializeDate(record.identifiedAt),
  notes: record.notes || "",
  status: record.status || null,
  recordedAt: serializeDate(record.createdAt),
});

const serializeConsultation = (consultation) => ({
  id: normalizeId(consultation),
  appointmentId: normalizeId(consultation.appointmentId),
  chiefComplaint: consultation.symptoms?.chiefComplaint || "",
  symptomsDescription: consultation.symptoms?.description || "",
  primaryDiagnosis: consultation.diagnosis?.primaryDiagnosis || "",
  secondaryDiagnosis: consultation.diagnosis?.secondaryDiagnosis || "",
  treatmentPlan: consultation.treatmentPlan?.instructions || "",
  followUpDate: serializeDateOnly(consultation.followUp?.date),
  followUpNote: consultation.followUp?.note || "",
  status: {
    symptoms: consultation.symptoms?.status || "draft",
    diagnosis: consultation.diagnosis?.status || "draft",
    treatmentPlan: consultation.treatmentPlan?.status || "draft",
  },
  createdAt: serializeDate(consultation.createdAt),
  updatedAt: serializeDate(consultation.updatedAt),
});

const buildRelationshipStats = (appointments, now = new Date()) => {
  const statsByPatient = new Map();

  for (const appointment of appointments) {
    const patientId = normalizeId(appointment.patientId);
    if (!patientId) continue;

    const scheduledAt = appointment.scheduledAt ? new Date(appointment.scheduledAt) : null;
    if (!scheduledAt || Number.isNaN(scheduledAt.getTime())) continue;

    const entry = statsByPatient.get(patientId) || {
      patientId,
      totalAppointments: 0,
      lastScheduledAt: null,
      lastAttendedAt: null,
      nextUpcomingAt: null,
    };

    entry.totalAppointments += 1;
    if (!entry.lastScheduledAt || scheduledAt > entry.lastScheduledAt) {
      entry.lastScheduledAt = scheduledAt;
    }

    if (scheduledAt > now) {
      if (
        UPCOMING_APPOINTMENT_STATUSES.includes(appointment.status) &&
        (!entry.nextUpcomingAt || scheduledAt < entry.nextUpcomingAt)
      ) {
        entry.nextUpcomingAt = scheduledAt;
      }
    } else if (
      ATTENDED_APPOINTMENT_STATUSES.includes(appointment.status) &&
      !NON_VISIT_APPOINTMENT_STATUSES.includes(appointment.status) &&
      (!entry.lastAttendedAt || scheduledAt > entry.lastAttendedAt)
    ) {
      entry.lastAttendedAt = scheduledAt;
    }

    statsByPatient.set(patientId, entry);
  }

  return statsByPatient;
};

const matchesRelationship = (stats, relationship) => {
  if (relationship === "upcoming") return Boolean(stats.nextUpcomingAt);
  if (relationship === "past") return Boolean(stats.lastAttendedAt);
  return true;
};

const matchesSearch = (patient, search) => {
  if (!search) return true;
  const term = search.trim().toLowerCase();
  if (!term) return true;

  return [
    patient.fullName,
    patient.email,
    normalizeId(patient),
  ].some((value) => String(value || "").toLowerCase().includes(term));
};

const validateDoctorId = (doctorId) => {
  if (!isValidId(doctorId)) {
    throw createServiceError("Authenticated doctor identity is invalid.", 401);
  }
};

/**
 * List only patients connected to the authenticated doctor through an
 * existing appointment. Patient identity and relationship data are derived
 * from doctor-owned appointments; no client-supplied ownership is accepted.
 */
export const getDoctorPatients = async ({
  doctorId,
  page = 1,
  limit = 10,
  search,
  relationship = "all",
  now = new Date(),
}) => {
  validateDoctorId(doctorId);

  const appointments = await Appointment.find({
    doctorId: toObjectId(doctorId),
  })
    .select("patientId scheduledAt status")
    .sort({ scheduledAt: -1, _id: -1 })
    .lean();

  const statsByPatient = buildRelationshipStats(appointments, now);
  const patientIds = [...statsByPatient.keys()].map((id) => toObjectId(id));

  const patients = patientIds.length === 0
    ? []
    : await User.find({
        _id: { $in: patientIds },
        role: USER_ROLES.PATIENT,
      })
        .select(PATIENT_DIRECTORY_SELECT)
        .lean();

  const patientById = new Map(patients.map((patient) => [normalizeId(patient), patient]));
  const relationshipRows = [...statsByPatient.values()]
    .filter((stats) => matchesRelationship(stats, relationship))
    .sort((left, right) => {
      const leftTime = left.lastScheduledAt ? left.lastScheduledAt.getTime() : 0;
      const rightTime = right.lastScheduledAt ? right.lastScheduledAt.getTime() : 0;
      if (leftTime !== rightTime) return rightTime - leftTime;
      return right.patientId.localeCompare(left.patientId);
    });

  const matchedRows = relationshipRows.filter((stats) => {
    const patient = patientById.get(stats.patientId);
    return Boolean(patient) && matchesSearch(patient, search);
  });

  const pageValue = Number(page);
  const limitValue = Number(limit);
  const total = matchedRows.length;
  const totalPages = Math.ceil(total / limitValue);
  const start = (pageValue - 1) * limitValue;
  const pageRows = matchedRows.slice(start, start + limitValue);

  return {
    patients: pageRows
      .map((stats) => serializePatientDirectoryEntry(
        patientById.get(stats.patientId),
        stats,
        now
      ))
      .filter(Boolean),
    pagination: {
      page: pageValue,
      limit: limitValue,
      total,
      totalPages,
    },
    filters: {
      search: search || "",
      relationship,
    },
  };
};

/**
 * Retrieve one patient only when the authenticated doctor has at least one
 * appointment with that patient. Clinical history comes from the shared
 * patient record models; appointment and prescription history stay
 * doctor-scoped.
 */
export const getDoctorPatientDetails = async ({
  doctorId,
  patientId,
  now = new Date(),
}) => {
  validateDoctorId(doctorId);
  if (!isValidId(patientId)) {
    throw createServiceError("Invalid patient ID.", 400);
  }

  const doctorObjectId = toObjectId(doctorId);
  const patientObjectId = toObjectId(patientId);

  const relationship = await Appointment.findOne({
    doctorId: doctorObjectId,
    patientId: patientObjectId,
  })
    .select("_id")
    .lean();

  if (!relationship) {
    throw createServiceError("Patient not found.", 404);
  }

  const patient = await User.findOne({
    _id: patientObjectId,
    role: USER_ROLES.PATIENT,
  })
    .select(PATIENT_SELECT)
    .lean();

  if (!patient) {
    throw createServiceError("Patient not found.", 404);
  }

  const [
    appointments,
    consultations,
    prescriptions,
    medicalHistory,
    conditions,
    allergies,
  ] = await Promise.all([
    Appointment.find({
      doctorId: doctorObjectId,
      patientId: patientObjectId,
    })
      .select(
        "_id scheduledAt durationMinutes type status reason createdAt confirmedAt completedAt cancelledAt noShowAt"
      )
      .sort({ scheduledAt: -1, _id: -1 })
      .lean(),
    Consultation.find({
      doctorId: doctorObjectId,
      patientId: patientObjectId,
    })
      .select("appointmentId symptoms diagnosis treatmentPlan followUp createdAt updatedAt")
      .sort({ createdAt: -1, _id: -1 })
      .limit(50)
      .lean(),
    Prescription.find({
      doctorId: doctorObjectId,
      patientId: patientObjectId,
    })
      .select(PRESCRIPTION_SUMMARY_SELECT)
      .populate({ path: "appointmentId", select: "_id scheduledAt type status" })
      .populate({ path: "amendsPrescriptionId", select: "_id prescriptionNumber" })
      .sort({ issueDate: -1, createdAt: -1, _id: -1 })
      .limit(50)
      .lean(),
    MedicalHistory.find({ patientId: patientObjectId })
      .select("category title description occurredAt createdAt")
      .sort({ occurredAt: -1, createdAt: -1 })
      .limit(100)
      .lean(),
    MedicalCondition.find({ patientId: patientObjectId })
      .select("name category description diagnosedAt status severity notes createdAt")
      .sort({ diagnosedAt: -1, createdAt: -1 })
      .limit(100)
      .lean(),
    Allergy.find({ patientId: patientObjectId })
      .select("name category reaction severity identifiedAt notes status createdAt")
      .sort({ identifiedAt: -1, createdAt: -1 })
      .limit(100)
      .lean(),
  ]);

  const consultationAppointmentIds = new Set(
    consultations.map((consultation) => normalizeId(consultation.appointmentId)).filter(Boolean)
  );

  const upcomingAppointments = appointments
    .filter((appointment) => {
      const scheduledAt = appointment.scheduledAt ? new Date(appointment.scheduledAt) : null;
      return (
        scheduledAt &&
        !Number.isNaN(scheduledAt.getTime()) &&
        scheduledAt > now &&
        UPCOMING_APPOINTMENT_STATUSES.includes(appointment.status)
      );
    })
    .sort((left, right) => new Date(left.scheduledAt) - new Date(right.scheduledAt));

  const completedAppointments = appointments.filter(
    (appointment) => appointment.status === APPOINTMENT_STATUS.COMPLETED
  );

  const lastAttended = appointments
    .filter((appointment) => {
      const scheduledAt = appointment.scheduledAt ? new Date(appointment.scheduledAt) : null;
      return (
        scheduledAt &&
        !Number.isNaN(scheduledAt.getTime()) &&
        scheduledAt <= now &&
        ATTENDED_APPOINTMENT_STATUSES.includes(appointment.status)
      );
    })
    .sort((left, right) => new Date(right.scheduledAt) - new Date(left.scheduledAt))[0] || null;

  const nextUpcoming = upcomingAppointments[0] || null;

  return {
    patient: serializePatientProfile(patient, now),
    summary: {
      totalAppointments: appointments.length,
      completedAppointments: completedAppointments.length,
      upcomingAppointments: upcomingAppointments.length,
      totalConsultations: consultations.length,
      totalPrescriptions: prescriptions.length,
      lastAppointmentAt: serializeDate(lastAttended?.scheduledAt),
      nextAppointmentAt: serializeDate(nextUpcoming?.scheduledAt),
    },
    permissions: {
      canViewHistory: true,
      canOpenConsultation: true,
      canViewPrescriptions: true,
    },
    upcomingAppointments: upcomingAppointments.map((appointment) =>
      serializeAppointment(appointment, consultationAppointmentIds)
    ),
    appointmentHistory: appointments.map((appointment) =>
      serializeAppointment(appointment, consultationAppointmentIds)
    ),
    visitHistory: completedAppointments.map((appointment) =>
      serializeAppointment(appointment, consultationAppointmentIds)
    ),
    consultations: consultations.map(serializeConsultation),
    prescriptions: prescriptions.map(doctorPrescriptionInternal.serializeSummary),
    medicalHistory: medicalHistory.map(serializeMedicalHistory),
    conditions: conditions.map(serializeCondition),
    allergies: allergies.map(serializeAllergy),
  };
};

export const doctorPatientInternal = {
  buildRelationshipStats,
  calculateAge,
  matchesRelationship,
  matchesSearch,
  serializePatientDirectoryEntry,
  serializePatientProfile,
};
