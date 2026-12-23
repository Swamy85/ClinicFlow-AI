import DiagnosticReport from "../models/DiagnosticReport.js";
import { generateDocumentDeliveryUrl } from "./labReportDocument.service.js";

const isValidObjectId = (value) => typeof value === "string" && /^[a-f\d]{24}$/i.test(value);

const serializeReport = (report) => {
  const document = report.document || {};
  return {
    id: String(report._id),
    reportTitle: report.reportTitle,
    diagnosticType: report.diagnosticType,
    procedureName: report.procedureName,
    facilityName: report.facilityName || null,
    reportDate: report.reportDate ? new Date(report.reportDate).toISOString() : null,
    uploadedAt: report.uploadedAt ? new Date(report.uploadedAt).toISOString() : null,
    status: report.status,
    hasDocument: Boolean(document.publicId && document.version && document.format),
  };
};

export const getPatientDiagnosticReports = async ({ patientId, page = 1, limit = 10 }) => {
  if (!isValidObjectId(patientId)) {
    const error = new Error("Authenticated patient identity is invalid.");
    error.statusCode = 401;
    throw error;
  }
  const pageValue = Number(page);
  const limitValue = Number(limit);
  const filter = { patientId, status: "available" };
  const [reports, total] = await Promise.all([
    DiagnosticReport.find(filter)
      .select("reportTitle diagnosticType procedureName facilityName reportDate uploadedAt status document")
      .sort({ reportDate: -1, createdAt: -1 })
      .skip((pageValue - 1) * limitValue)
      .limit(limitValue)
      .lean(),
    DiagnosticReport.countDocuments(filter),
  ]);
  return {
    reports: reports.map(serializeReport),
    pagination: { page: pageValue, limit: limitValue, total, totalPages: Math.ceil(total / limitValue) },
  };
};

export const getDiagnosticReportDocument = async ({
  reportId,
  patientId,
  download = false,
  storage = { generateDocumentDeliveryUrl },
}) => {
  if (!isValidObjectId(patientId)) {
    const error = new Error("Authenticated patient identity is invalid.");
    error.statusCode = 401;
    throw error;
  }
  if (!isValidObjectId(reportId)) {
    const error = new Error("Invalid report identifier.");
    error.statusCode = 400;
    throw error;
  }
  const report = await DiagnosticReport.findOne({ _id: reportId, patientId, status: "available" })
    .select("document")
    .lean();
  if (!report) {
    const error = new Error("Diagnostic report not found.");
    error.statusCode = 404;
    throw error;
  }
  const document = report.document || {};
  if (!document.publicId || !Number.isInteger(Number(document.version)) || !document.format) {
    const error = new Error("No document is available for this report.");
    error.statusCode = 404;
    throw error;
  }
  return { documentUrl: storage.generateDocumentDeliveryUrl({
    publicId: document.publicId,
    version: document.version,
    format: document.format,
    download,
  }) };
};
