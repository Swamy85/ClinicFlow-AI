import User from "../models/User.js";
import MedicalHistory from "../models/MedicalHistory.js";
import Allergy from "../models/Allergy.js";
import MedicalCondition from "../models/MedicalCondition.js";
import { USER_ROLES } from "../constants/roles.js";
import { deleteProfilePhoto, uploadProfilePhoto } from "./profilePhotoStorage.service.js";

const toEmergencyContact = (contact) => {
  if (!contact) return null;

  return {
    name: contact.name,
    relationship: contact.relationship,
    phone: contact.phone,
  };
};

const patientFilter = (patientId) => ({
  _id: patientId,
  role: USER_ROLES.PATIENT,
});

const patientNotFoundError = () => {
  const error = new Error("Patient account not found.");
  error.statusCode = 404;
  return error;
};

const isValidPatientId = (patientId) =>
  typeof patientId === "string" && /^[a-f\d]{24}$/i.test(patientId);

const serializeDate = (value) => {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
};

const toMedicalHistoryRecord = (record) => ({
  id: String(record._id),
  category: record.category,
  title: record.title,
  description: record.description || "",
  occurredAt: serializeDate(record.occurredAt),
  recordedAt: serializeDate(record.createdAt),
});

export const getPatientMedicalHistory = async (patientId) => {
  if (!isValidPatientId(patientId)) {
    const error = new Error("Authenticated patient identity is invalid.");
    error.statusCode = 401;
    throw error;
  }

  const records = await MedicalHistory.find({ patientId })
    .select("category title description occurredAt createdAt")
    .sort({ occurredAt: -1, createdAt: -1 })
    .lean();

  return records.map(toMedicalHistoryRecord);
};

const toAllergyRecord = (record) => ({
  id: String(record._id),
  name: record.name,
  category: record.category || null,
  reaction: record.reaction || "",
  severity: record.severity || null,
  identifiedAt: serializeDate(record.identifiedAt),
  notes: record.notes || "",
  status: record.status || null,
  recordedAt: serializeDate(record.createdAt),
});

export const getPatientAllergies = async (patientId) => {
  if (!isValidPatientId(patientId)) {
    const error = new Error("Authenticated patient identity is invalid.");
    error.statusCode = 401;
    throw error;
  }

  const records = await Allergy.find({ patientId })
    .select("name category reaction severity identifiedAt notes status createdAt")
    .sort({ identifiedAt: -1, createdAt: -1 })
    .lean();

  return records.map(toAllergyRecord);
};

const toConditionRecord = (record) => ({
  id: String(record._id),
  name: record.name,
  category: record.category || null,
  description: record.description || "",
  diagnosedAt: serializeDate(record.diagnosedAt),
  status: record.status || null,
  severity: record.severity || null,
  notes: record.notes || "",
  recordedAt: serializeDate(record.createdAt),
});

export const getPatientConditions = async (patientId) => {
  if (!isValidPatientId(patientId)) {
    const error = new Error("Authenticated patient identity is invalid.");
    error.statusCode = 401;
    throw error;
  }

  const records = await MedicalCondition.find({ patientId })
    .select("name category description diagnosedAt status severity notes createdAt")
    .sort({ diagnosedAt: -1, createdAt: -1 })
    .lean();

  return records.map(toConditionRecord);
};

export const getPatientEmergencyContact = async (patientId) => {
  const patient = await User.findOne(patientFilter(patientId))
    .select("emergencyContact")
    .lean();

  if (!patient) throw patientNotFoundError();
  return toEmergencyContact(patient.emergencyContact);
};

export const savePatientEmergencyContact = async (patientId, contact) => {
  const patient = await User.findOneAndUpdate(
    patientFilter(patientId),
    { $set: { emergencyContact: contact } },
    { new: true, runValidators: true }
  )
    .select("emergencyContact")
    .lean();

  if (!patient) throw patientNotFoundError();
  return toEmergencyContact(patient.emergencyContact);
};

export const updatePatientProfile = async (patientId, profile) => {
  const editableFields = { fullName: profile.fullName };
  if (Object.hasOwn(profile, "dateOfBirth")) editableFields.dateOfBirth = profile.dateOfBirth;
  if (Object.hasOwn(profile, "bloodGroup")) editableFields.bloodGroup = profile.bloodGroup;

  const patient = await User.findOneAndUpdate(
    patientFilter(patientId),
    { $set: editableFields },
    { new: true, runValidators: true }
  )
    .select("fullName dateOfBirth bloodGroup")
    .lean();

  if (!patient) throw patientNotFoundError();
  return {
    fullName: patient.fullName,
    dateOfBirth: patient.dateOfBirth?.toISOString().slice(0, 10) || null,
    bloodGroup: patient.bloodGroup || null,
  };
};

export const clearPatientEmergencyContact = async (patientId) => {
  const patient = await User.findOneAndUpdate(
    patientFilter(patientId),
    { $unset: { emergencyContact: 1 } },
    { new: true }
  )
    .select("emergencyContact")
    .lean();

  if (!patient) throw patientNotFoundError();
  return null;
};

const toProfilePhoto = (photo) => photo ? { url: photo.secureUrl } : null;

const detectProfilePhotoMimeType = (buffer) => {
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return "image/jpeg";
  if (buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return "image/png";
  if (buffer.length >= 12 && buffer.toString("ascii", 0, 4) === "RIFF" && buffer.toString("ascii", 8, 12) === "WEBP") return "image/webp";
  return null;
};

const imageMimeTypes = new Set(["image/jpeg", "image/png", "image/webp"]);

export const validateProfilePhotoFile = (file) => {
  if (!file?.buffer || file.buffer.length === 0) {
    const error = new Error("Choose a profile photo to upload.");
    error.statusCode = 400;
    throw error;
  }
  if (file.buffer.length > 5 * 1024 * 1024) {
    const error = new Error("Profile photos must be 5 MB or smaller.");
    error.statusCode = 413;
    throw error;
  }
  const detectedMimeType = detectProfilePhotoMimeType(file.buffer);
  if (!imageMimeTypes.has(file.mimetype) || detectedMimeType !== file.mimetype) {
    const error = new Error("The selected file is not a supported JPEG, PNG, or WebP image.");
    error.statusCode = 400;
    throw error;
  }
  return { buffer: file.buffer, mimeType: detectedMimeType };
};

export const getPatientProfilePhoto = async (patientId) => {
  const patient = await User.findOne(patientFilter(patientId))
    .select("profilePhoto")
    .lean();
  if (!patient) throw patientNotFoundError();
  return toProfilePhoto(patient.profilePhoto);
};

export const savePatientProfilePhoto = async (patientId, file, storage = { uploadProfilePhoto, deleteProfilePhoto }) => {
  const validFile = validateProfilePhotoFile(file);
  const patient = await User.findOne(patientFilter(patientId)).select("profilePhoto").lean();
  if (!patient) throw patientNotFoundError();

  const uploadedPhoto = await storage.uploadProfilePhoto({
    ...validFile,
    patientId: String(patientId),
  });

  let updated;
  try {
    updated = await User.findOneAndUpdate(
      patientFilter(patientId),
      { $set: { profilePhoto: uploadedPhoto } },
      { new: true, runValidators: true }
    ).select("profilePhoto").lean();
    if (!updated) throw patientNotFoundError();
  } catch (error) {
    await storage.deleteProfilePhoto({ publicId: uploadedPhoto.publicId, patientId: String(patientId) }).catch(() => {});
    throw error;
  }

  const oldPhoto = patient.profilePhoto;
  if (oldPhoto?.provider === "cloudinary" && oldPhoto.publicId !== uploadedPhoto.publicId) {
    await storage.deleteProfilePhoto({ publicId: oldPhoto.publicId, patientId: String(patientId) }).catch(() => {});
  }
  return toProfilePhoto(updated.profilePhoto);
};

export const clearPatientProfilePhoto = async (patientId, storage = { uploadProfilePhoto, deleteProfilePhoto }) => {
  const existing = await User.findOne(patientFilter(patientId)).select("profilePhoto").lean();
  if (!existing) throw patientNotFoundError();
  const patient = await User.findOneAndUpdate(
    patientFilter(patientId),
    { $unset: { profilePhoto: 1 } },
    { new: true }
  ).select("profilePhoto").lean();
  if (!patient) throw patientNotFoundError();
  const oldPhoto = existing.profilePhoto;
  if (oldPhoto?.provider === "cloudinary" && oldPhoto.publicId) {
    await storage.deleteProfilePhoto({ publicId: oldPhoto.publicId, patientId: String(patientId) }).catch(() => {});
  }
  return null;
};
