import mongoose from "mongoose";

import LabReport from "../models/LabReport.js";
import {
  generateDocumentDeliveryUrl,
} from "./labReportDocument.service.js";

const isValidPatientId = (patientId) =>
  typeof patientId === "string" && /^[a-f\d]{24}$/i.test(patientId);

const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 50;

const normalizePagination = ({ page, limit }) => {
  const parsedPage =
    page === undefined || page === null ? DEFAULT_PAGE : Number(page);
  const parsedLimit =
    limit === undefined || limit === null ? DEFAULT_LIMIT : Number(limit);

  const pageValue =
    Number.isFinite(parsedPage) && parsedPage >= 1 ? parsedPage : DEFAULT_PAGE;
  const limitValue =
    Number.isFinite(parsedLimit) && parsedLimit >= 1
      ? Math.min(parsedLimit, MAX_LIMIT)
      : DEFAULT_LIMIT;

  return { page: pageValue, limit: limitValue };
};

const serializeReport = (report) => {
  const document = report.document || {};
  const hasDocument =
    Boolean(document.publicId) &&
    Boolean(document.version) &&
    Boolean(document.format);

  return {
    id: String(report._id),
    reportTitle: report.reportTitle,
    testName: report.testName,
    testCategory: report.testCategory || null,
    labName: report.labName || null,
    reportDate: report.reportDate
      ? new Date(report.reportDate).toISOString()
      : null,
    uploadedAt: report.uploadedAt
      ? new Date(report.uploadedAt).toISOString()
      : null,
    status: report.status,
    hasDocument,
  };
};

/**
 * Retrieve the authenticated patient's lab reports, newest first, with
 * server-side pagination. Patient identity is derived exclusively from the
 * supplied patientId (the authenticated session).
 *
 * @param {object} params
 * @param {string} params.patientId - Authenticated patient ObjectId string
 * @param {number} params.page
 * @param {number} params.limit
 * @returns {object} { reports, pagination }
 */
export const getPatientLabReports = async ({ patientId, page, limit }) => {
  if (!isValidPatientId(patientId)) {
    const error = new Error("Authenticated patient identity is invalid.");
    error.statusCode = 401;
    throw error;
  }

  const { page: pageValue, limit: limitValue } = normalizePagination({
    page,
    limit,
  });

  // Only released reports are visible in the patient portal. Laboratory
  // workflow reports remain pending until a doctor releases them.
  const filter = { patientId, status: "available" };

  const [reports, total] = await Promise.all([
    LabReport.find(filter)
      .select(
        "reportTitle testName testCategory labName reportDate uploadedAt status document createdAt updatedAt",
      )
      .sort({ reportDate: -1, createdAt: -1 })
      .skip((pageValue - 1) * limitValue)
      .limit(limitValue)
      .lean(),
    LabReport.countDocuments(filter),
  ]);

  const totalPages = Math.ceil(total / limitValue);

  return {
    reports: reports.map(serializeReport),
    pagination: {
      page: pageValue,
      limit: limitValue,
      total,
      totalPages,
    },
  };
};

/**
 * Retrieve a secure delivery URL for a lab-report document.
 *
 * Ownership is enforced by matching both the report ID and the authenticated
 * patient ID. A URL is only returned when the report has an attached document.
 *
 * @param {object} params
 * @param {string} params.reportId - Lab report ObjectId string
 * @param {string} params.patientId - Authenticated patient ObjectId string
 * @param {boolean} [params.download] - Force download delivery
 * @param {object} [params.storage] - Storage dependency (injectable for tests)
 * @returns {object} { documentUrl }
 */
export const getLabReportDocument = async ({
  reportId,
  patientId,
  download = false,
  storage = { generateDocumentDeliveryUrl },
}) => {
  if (!isValidPatientId(patientId)) {
    const error = new Error("Authenticated patient identity is invalid.");
    error.statusCode = 401;
    throw error;
  }

  if (
    typeof reportId !== "string" ||
    !/^[a-f\d]{24}$/i.test(reportId)
  ) {
    const error = new Error("Invalid report identifier.");
    error.statusCode = 400;
    throw error;
  }

  const report = await LabReport.findOne({
    _id: reportId,
    patientId,
    status: "available",
  })
    .select("document status")
    .lean();

  if (!report) {
    const error = new Error("Lab report not found.");
    error.statusCode = 404;
    throw error;
  }

  const document = report.document || {};
  if (
    !document.publicId ||
    !Number.isInteger(Number(document.version)) ||
    !document.format
  ) {
    const error = new Error("No document is available for this report.");
    error.statusCode = 404;
    throw error;
  }

  const documentUrl = storage.generateDocumentDeliveryUrl({
    publicId: document.publicId,
    version: document.version,
    format: document.format,
    download,
  });

  return { documentUrl };
};
