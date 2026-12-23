import mongoose from "mongoose";

import ClinicalNote from "../models/ClinicalNote.js";

const serializeDate = (value) => {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
};

const normalizeId = (value) => {
  if (!value) return null;
  const raw = value._id || value;
  return raw ? String(raw) : null;
};

const serializeAuthor = (doctor) =>
  doctor && doctor.fullName
    ? {
        id: normalizeId(doctor),
        name: doctor.fullName,
        designation: doctor.designation || null,
      }
    : null;

const serializePatientClinicalNote = (note) => ({
  id: String(note._id),
  title: "Clinical note",
  category: "Released clinical note",
  content: note.content,
  status: note.status,
  appointmentId: normalizeId(note.appointmentId),
  author: serializeAuthor(note.doctorId),
  createdAt: serializeDate(note.createdAt),
  updatedAt: serializeDate(note.updatedAt),
  releasedAt: serializeDate(note.releasedAt),
});

/**
 * Patient-facing clinical notes. A note is visible only when the clinician has
 * finalized it and explicitly released it. Draft and unreleased notes never
 * leave the doctor workspace.
 */
export const getPatientVisibleClinicalNotes = async ({ patientId, page, limit }) => {
  if (!mongoose.isValidObjectId(patientId)) {
    const error = new Error("Authenticated patient identity is invalid.");
    error.statusCode = 401;
    throw error;
  }

  const pageValue = Number(page);
  const limitValue = Number(limit);
  const filter = {
    patientId,
    status: "final",
    releasedAt: { $ne: null },
  };

  const [notes, total] = await Promise.all([
    ClinicalNote.find(filter)
      .select("content status appointmentId doctorId createdAt updatedAt releasedAt")
      .populate({
        path: "doctorId",
        select: "_id fullName designation role",
        match: { role: "doctor" },
      })
      .sort({ releasedAt: -1, createdAt: -1, _id: -1 })
      .skip((pageValue - 1) * limitValue)
      .limit(limitValue)
      .lean(),
    ClinicalNote.countDocuments(filter),
  ]);

  return {
    notes: notes.map(serializePatientClinicalNote),
    pagination: {
      page: pageValue,
      limit: limitValue,
      total,
      totalPages: Math.ceil(total / limitValue),
    },
  };
};

export { serializePatientClinicalNote };
