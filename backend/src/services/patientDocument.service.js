import mongoose from "mongoose";
import LabReport from "../models/LabReport.js";
import DiagnosticReport from "../models/DiagnosticReport.js";
import Prescription, { RELEASED_PRESCRIPTION_STATUSES } from "../models/Prescription.js";
import { getLabReportDocument } from "./labReport.service.js";
import { getDiagnosticReportDocument } from "./diagnosticReport.service.js";
import { getPatientPrescriptionDocument } from "./prescription.service.js";
import { generateDocumentDeliveryUrl } from "./labReportDocument.service.js";

const DOCUMENT_REQUIRED = {
  "document.provider": "cloudinary",
  "document.publicId": { $type: "string", $ne: "" },
  "document.version": { $type: "number", $gt: 0 },
  "document.format": { $type: "string", $ne: "" },
};
const isValidObjectId = (value) => typeof value === "string" && /^[a-f\d]{24}$/i.test(value);

const sourcePipeline = ({ patientId, sourceType }) => {
  const patientObjectId = new mongoose.Types.ObjectId(patientId);
  const diagnosticCollection = DiagnosticReport.collection.name;
  const prescriptionCollection = Prescription.collection.name;
  const prescriptionLookup = [
    { $lookup: { from: "users", localField: "doctorId", foreignField: "_id", pipeline: [{ $match: { role: "doctor" } }, { $project: { fullName: 1 } }], as: "__prescribingClinician" } },
    { $addFields: { __doctorName: { $ifNull: [{ $arrayElemAt: ["$__prescribingClinician.fullName", 0] }, null] } } },
    { $project: {
      _id: 0,
      sourceType: { $literal: "prescription" },
      sourceRecordId: "$_id",
      documentKey: { $concat: [{ $toString: "$document.publicId" }, ":", { $toString: "$document.version" }, ".", "$document.format"] },
      title: { $concat: ["Prescription ", "$prescriptionNumber"] },
      documentDate: "$issueDate",
      uploadedAt: { $ifNull: ["$document.uploadedAt", "$createdAt"] },
      fileType: { $ifNull: ["$document.format", "$document.mimeType"] },
      fileSize: "$document.size",
      sourceName: "$__doctorName",
    } },
  ];

  const pipeline = [
    { $match: { patientId: patientObjectId, status: "available", ...DOCUMENT_REQUIRED } },
    { $project: {
      _id: 0,
      sourceType: { $literal: "lab-report" },
      sourceRecordId: "$_id",
      documentKey: { $concat: [{ $toString: "$document.publicId" }, ":", { $toString: "$document.version" }, ".", "$document.format"] },
      title: "$reportTitle",
      documentDate: "$reportDate",
      uploadedAt: { $ifNull: ["$document.uploadedAt", "$uploadedAt"] },
      fileType: { $ifNull: ["$document.format", "$document.mimeType"] },
      fileSize: "$document.size",
      sourceName: "$labName",
    } },
    { $unionWith: { coll: diagnosticCollection, pipeline: [
      { $match: { patientId: patientObjectId, status: "available", ...DOCUMENT_REQUIRED } },
      { $project: {
        _id: 0,
        sourceType: { $literal: "diagnostic-report" },
        sourceRecordId: "$_id",
        documentKey: { $concat: [{ $toString: "$document.publicId" }, ":", { $toString: "$document.version" }, ".", "$document.format"] },
        title: "$reportTitle",
        documentDate: "$reportDate",
        uploadedAt: { $ifNull: ["$document.uploadedAt", "$uploadedAt"] },
        fileType: { $ifNull: ["$document.format", "$document.mimeType"] },
        fileSize: "$document.size",
        sourceName: "$facilityName",
      } },
    ] } },
    { $unionWith: { coll: prescriptionCollection, pipeline: [
      { $match: {
        patientId: patientObjectId,
        releasedAt: { $ne: null },
        status: { $in: RELEASED_PRESCRIPTION_STATUSES },
        ...DOCUMENT_REQUIRED,
      } },
      ...prescriptionLookup,
    ] } },
  ];
  if (sourceType !== "all") pipeline.push({ $match: { sourceType } });
  return [
    ...pipeline,
    // In the all-documents view, collapse references to the same stored file.
    // Type-specific filters run first so a duplicate in another category cannot hide it.
    { $sort: { documentKey: 1, sourceType: 1, sourceRecordId: 1 } },
    { $group: { _id: "$documentKey", document: { $first: "$$ROOT" } } },
    { $replaceRoot: { newRoot: "$document" } },
    { $unset: "documentKey" },
  ];
};

const serializeDocument = (document) => ({
  id: `${document.sourceType}:${String(document.sourceRecordId)}`,
  sourceType: document.sourceType,
  sourceRecordId: String(document.sourceRecordId),
  title: document.title,
  documentDate: document.documentDate ? new Date(document.documentDate).toISOString() : null,
  uploadedAt: document.uploadedAt ? new Date(document.uploadedAt).toISOString() : null,
  fileType: document.fileType || null,
  fileSize: Number.isFinite(document.fileSize) ? document.fileSize : null,
  sourceName: document.sourceName || null,
  downloadAvailable: true,
});

export const getPatientDocuments = async ({ patientId, page = 1, limit = 10, type = "all" }) => {
  if (!isValidObjectId(patientId)) {
    const error = new Error("Authenticated patient identity is invalid.");
    error.statusCode = 401;
    throw error;
  }
  const pageValue = Number(page);
  const limitValue = Number(limit);
  const pipeline = [
    ...sourcePipeline({ patientId, sourceType: type }),
    { $sort: { documentDate: -1, sourceType: 1, sourceRecordId: 1 } },
    { $facet: {
      metadata: [{ $count: "total" }],
      documents: [{ $skip: (pageValue - 1) * limitValue }, { $limit: limitValue }],
    } },
  ];
  // One cross-collection pipeline means all sources fail together and pagination/counts
  // are calculated globally, not independently per collection.
  const [result = { metadata: [], documents: [] }] = await LabReport.aggregate(pipeline).allowDiskUse(true).exec();
  const total = result.metadata[0]?.total || 0;
  return {
    documents: result.documents.map(serializeDocument),
    pagination: { page: pageValue, limit: limitValue, total, totalPages: Math.ceil(total / limitValue) },
  };
};

export const getPatientDocumentDownload = async ({ patientId, sourceType, sourceRecordId, download = false, storage = { generateDocumentDeliveryUrl } }) => {
  if (!isValidObjectId(patientId)) {
    const error = new Error("Authenticated patient identity is invalid.");
    error.statusCode = 401;
    throw error;
  }
  if (!isValidObjectId(sourceRecordId)) {
    const error = new Error("Invalid document record ID.");
    error.statusCode = 400;
    throw error;
  }

  const access = {
    "lab-report": () => getLabReportDocument({ reportId: sourceRecordId, patientId, download, storage }),
    "diagnostic-report": () => getDiagnosticReportDocument({ reportId: sourceRecordId, patientId, download, storage }),
    prescription: () => getPatientPrescriptionDocument({ prescriptionId: sourceRecordId, patientId, download, storage }),
  }[sourceType];
  if (!access) {
    const error = new Error("Document source type is invalid.");
    error.statusCode = 400;
    throw error;
  }
  return access();
};
