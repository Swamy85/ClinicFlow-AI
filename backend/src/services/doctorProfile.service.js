import User from "../models/User.js";
import { USER_ROLES } from "../constants/roles.js";
import {
  CONSULTATION_CURRENCY,
  CONSULTATION_FEE_TYPES,
} from "../constants/doctorProfile.js";

const isValidObjectId = (value) =>
  typeof value === "string" && /^[a-f\d]{24}$/i.test(value);

const doctorFilter = (doctorId) => ({
  _id: doctorId,
  role: USER_ROLES.DOCTOR,
});

const createServiceError = (message, statusCode) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const serializeQualification = (qualification) => ({
  id: qualification._id ? String(qualification._id) : null,
  degree: qualification.degree,
  institution: qualification.institution,
  year: qualification.year,
  description: qualification.description || "",
});

const serializeExperience = (entry) => ({
  id: entry._id ? String(entry._id) : null,
  institution: entry.institution,
  position: entry.position,
  startYear: entry.startYear,
  endYear: entry.endYear ?? null,
  isCurrent: Boolean(entry.isCurrent),
  description: entry.description || "",
});

export const serializeConsultationFees = (fees = []) => {
  const byType = new Map(
    fees
      .filter((fee) => fee?.type)
      .map((fee) => [
        fee.type,
        {
          type: fee.type,
          amount: typeof fee.amount === "number" ? fee.amount : null,
          currency: fee.currency || CONSULTATION_CURRENCY,
        },
      ])
  );

  return CONSULTATION_FEE_TYPES.map(({ type, label }) => {
    const configured = byType.get(type);
    const amount = configured?.amount ?? null;
    return {
      type,
      label,
      amount,
      currency: configured?.currency || CONSULTATION_CURRENCY,
      configured: amount !== null,
    };
  });
};

/**
 * Count the distinct calendar years covered by recorded experience entries.
 * Overlapping periods are counted once, and current roles extend to the
 * current calendar year. This is a display summary derived from the entries,
 * not an externally verified employment history.
 */
export const calculateTotalExperienceYears = (
  entries = [],
  currentYear = new Date().getFullYear()
) => {
  if (!Array.isArray(entries) || entries.length === 0) return null;

  const coveredYears = new Set();

  for (const entry of entries) {
    const startYear = Number(entry.startYear);
    const endYear = entry.isCurrent ? currentYear : Number(entry.endYear);

    if (!Number.isInteger(startYear) || !Number.isInteger(endYear)) continue;
    if (startYear > currentYear) continue;

    const boundedStart = Math.max(startYear, 0);
    const boundedEnd = Math.min(Math.max(endYear, boundedStart), currentYear);

    for (let year = boundedStart; year <= boundedEnd; year += 1) {
      coveredYears.add(year);
    }
  }

  return coveredYears.size > 0 ? coveredYears.size : null;
};

export const serializeDoctorProfile = (user) => {
  const profile = user.doctorProfile || {};
  const qualifications = (profile.qualifications || []).map(serializeQualification);
  const experience = (profile.experience || []).map(serializeExperience);
  const totalYears = calculateTotalExperienceYears(experience);

  return {
    id: String(user._id),
    fullName: user.fullName,
    email: user.email,
    professional: {
      designation: profile.designation || "",
      department: profile.department || "",
      biography: profile.biography || "",
    },
    qualifications,
    specialties: {
      primary: profile.specialties?.primary || null,
      additional: Array.isArray(profile.specialties?.additional)
        ? profile.specialties.additional
        : [],
    },
    experience,
    experienceSummary: {
      totalYears,
      method: "distinct_calendar_years",
      overlapsCountedOnce: true,
      note: totalYears === null
        ? "No experience entries recorded."
        : "Calculated from recorded entries; overlapping periods are counted once.",
    },
    consultationFees: serializeConsultationFees(profile.consultationFees),
  };
};

export const getDoctorProfile = async (doctorId) => {
  if (!isValidObjectId(doctorId)) {
    throw createServiceError("Authenticated doctor identity is invalid.", 401);
  }

  const user = await User.findOne(doctorFilter(doctorId))
    .select("_id fullName email doctorProfile")
    .lean();

  if (!user) throw createServiceError("Doctor account not found.", 404);
  return serializeDoctorProfile(user);
};

const toStoredQualification = (qualification) => {
  const { id, ...fields } = qualification;
  const cleaned = Object.fromEntries(
    Object.entries(fields).filter(([, value]) => value !== undefined)
  );
  return id ? { _id: id, ...cleaned } : cleaned;
};

const toStoredExperience = (entry) => {
  const { id, ...fields } = entry;
  const cleaned = Object.fromEntries(
    Object.entries(fields).filter(([, value]) => value !== undefined)
  );
  return id ? { _id: id, ...cleaned } : cleaned;
};

export const buildFeeList = (existingFees = [], requestedFees = []) => {
  const byType = new Map(
    existingFees.map((fee) => [
      fee.type,
      {
        type: fee.type,
        amount: typeof fee.amount === "number" ? fee.amount : null,
        currency: CONSULTATION_CURRENCY,
      },
    ])
  );

  for (const fee of requestedFees) {
    byType.set(fee.type, {
      type: fee.type,
      amount: fee.amount ?? null,
      currency: CONSULTATION_CURRENCY,
    });
  }

  return CONSULTATION_FEE_TYPES.map(({ type }) => byType.get(type))
    .filter(Boolean)
    .map(({ type, amount }) => ({ type, amount, currency: CONSULTATION_CURRENCY }));
};

export const updateDoctorProfile = async (doctorId, updates) => {
  if (!isValidObjectId(doctorId)) {
    throw createServiceError("Authenticated doctor identity is invalid.", 401);
  }

  if (!updates || Object.keys(updates).length === 0) {
    throw createServiceError("Provide at least one profile section to update.", 400);
  }

  const existing = await User.findOne(doctorFilter(doctorId))
    .select("doctorProfile")
    .lean();

  if (!existing) throw createServiceError("Doctor account not found.", 404);

  const update = {};

  if (Object.hasOwn(updates, "fullName")) {
    update.fullName = updates.fullName;
  }

  if (updates.professional) {
    for (const field of ["designation", "biography", "department"]) {
      if (typeof updates.professional[field] === "string") {
        update[`doctorProfile.${field}`] = updates.professional[field];
      }
    }
  }

  if (Object.hasOwn(updates, "qualifications")) {
    update["doctorProfile.qualifications"] = updates.qualifications
      .map(toStoredQualification);
  }

  if (Object.hasOwn(updates, "specialties")) {
    update["doctorProfile.specialties"] = {
      primary: updates.specialties.primary ?? null,
      additional: [...new Set(updates.specialties.additional || [])],
    };
  }

  if (Object.hasOwn(updates, "experience")) {
    update["doctorProfile.experience"] = updates.experience.map(toStoredExperience);
  }

  if (Object.hasOwn(updates, "consultationFees")) {
    update["doctorProfile.consultationFees"] = buildFeeList(
      existing.doctorProfile?.consultationFees || [],
      updates.consultationFees
    );
  }

  if (Object.keys(update).length === 0) {
    throw createServiceError("Provide at least one profile section to update.", 400);
  }

  const user = await User.findOneAndUpdate(
    doctorFilter(doctorId),
    { $set: update },
    { new: true, runValidators: true }
  )
    .select("_id fullName email doctorProfile")
    .lean();

  if (!user) throw createServiceError("Doctor account not found.", 404);
  return serializeDoctorProfile(user);
};
