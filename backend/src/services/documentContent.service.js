import DiagnosticReport from "../models/DiagnosticReport.js";
import LabReport from "../models/LabReport.js";
import Prescription, { RELEASED_PRESCRIPTION_STATUSES } from "../models/Prescription.js";
import { generateDocumentDeliveryUrl } from "./labReportDocument.service.js";
import logger from "../config/logger.js";

/**
 * Authenticated document content delivery.
 *
 * The existing JSON document endpoints return signed Cloudinary URLs. A browser
 * cannot attach the application's bearer token when navigating directly to such
 * a URL, so this service authorizes the patient, resolves the stored private
 * document server-side, fetches the signed resource, and streams the bytes back
 * through the authenticated API. Signed URLs remain an additional protection,
 * never a replacement for ownership checks.
 */

const DEFAULT_MAX_BYTES = 30 * 1024 * 1024;
const FETCH_TIMEOUT_MS = 30_000;

const MIME_BY_FORMAT = {
  pdf: "application/pdf",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
  txt: "text/plain",
};
const EXTENSION_BY_MIME = {
  "application/pdf": "pdf",
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/gif": "gif",
  "image/webp": "webp",
  "text/plain": "txt",
};

const detectMimeType = (buffer) => {
  if (buffer.subarray(0, 5).toString("ascii") === "%PDF-") return "application/pdf";
  if (buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return "image/png";
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return "image/jpeg";
  return null;
};

const isValidObjectId = (value) =>
  typeof value === "string" && /^[a-f\d]{24}$/i.test(value);

const createError = (message, statusCode) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const hasDocument = (document) =>
  Boolean(
    document &&
    document.provider === "cloudinary" &&
    typeof document.publicId === "string" &&
    document.publicId.length > 0 &&
    Number(document.version) > 0 &&
    typeof document.format === "string" &&
    document.format.length > 0
  );

const sanitizeFilename = (value, fallback) => {
  const candidate = typeof value === "string" ? value.trim() : "";
  const safe = candidate.replace(/[\\/:*?"<>|\r\n]/g, "_").slice(0, 180);
  return safe || fallback;
};

const fallbackFilename = ({ sourceType, id, format, mimeType }) => {
  const extension =
    format || EXTENSION_BY_MIME[mimeType] || "bin";
  const prefix =
    sourceType === "prescription"
      ? "prescription"
      : sourceType === "diagnostic-report"
        ? "diagnostic-report"
        : "lab-report";
  return `${prefix}-${id}.${extension}`;
};

export const serializeDocumentMetadata = ({ sourceType, record, document }) => {
  const format = String(document.format || "").toLowerCase();
  const mimeType =
    document.mimeType || MIME_BY_FORMAT[format] || "application/octet-stream";

  return {
    sourceType,
    sourceRecordId: String(record._id),
    publicId: document.publicId,
    version: Number(document.version),
    format,
    mimeType,
    filename: sanitizeFilename(
      document.originalFilename,
      fallbackFilename({ sourceType, id: String(record._id), format, mimeType })
    ),
    size: Number.isFinite(document.size) ? document.size : null,
  };
};

const resolveLabReportDocument = async ({ patientId, sourceRecordId }) => {
  const record = await LabReport.findOne({
    _id: sourceRecordId,
    patientId,
    status: "available",
  })
    .select("_id document reportTitle labName")
    .lean();
  if (!record || !hasDocument(record.document)) return null;
  return serializeDocumentMetadata({
    sourceType: "lab-report",
    record,
    document: record.document,
  });
};

const resolveDiagnosticReportDocument = async ({ patientId, sourceRecordId }) => {
  const record = await DiagnosticReport.findOne({
    _id: sourceRecordId,
    patientId,
    status: "available",
  })
    .select("_id document reportTitle facilityName")
    .lean();
  if (!record || !hasDocument(record.document)) return null;
  return serializeDocumentMetadata({
    sourceType: "diagnostic-report",
    record,
    document: record.document,
  });
};

const resolvePrescriptionDocument = async ({ patientId, sourceRecordId }) => {
  const record = await Prescription.findOne({
    _id: sourceRecordId,
    patientId,
    releasedAt: { $ne: null },
    status: { $in: RELEASED_PRESCRIPTION_STATUSES },
  })
    .select("_id document prescriptionNumber")
    .lean();
  if (!record || !hasDocument(record.document)) return null;
  return serializeDocumentMetadata({
    sourceType: "prescription",
    record,
    document: record.document,
  });
};

export const resolvePatientDocumentMetadata = async ({
  patientId,
  sourceType,
  sourceRecordId,
}) => {
  if (!isValidObjectId(patientId)) {
    throw createError("Authenticated patient identity is invalid.", 401);
  }
  if (!isValidObjectId(sourceRecordId)) {
    throw createError("Invalid document record ID.", 400);
  }

  const resolvers = {
    "lab-report": resolveLabReportDocument,
    "diagnostic-report": resolveDiagnosticReportDocument,
    prescription: resolvePrescriptionDocument,
  };
  const resolver = resolvers[sourceType];
  if (!resolver) {
    throw createError("Document source type is invalid.", 400);
  }

  const metadata = await resolver({ patientId, sourceRecordId });
  if (!metadata) {
    throw createError("Document not found.", 404);
  }
  return metadata;
};

const parseHeaderNumber = (value) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
};

/**
 * Authorize and stream a single private document. `fetcher` and `storage` are
 * injectable so this flow can be exercised without live Cloudinary access.
 */
export const streamDocumentContent = async ({
  metadata,
  download = false,
  storage = { generateDocumentDeliveryUrl },
  fetcher = fetch,
  maxBytes = DEFAULT_MAX_BYTES,
  now = new Date(),
}) => {
  let url;
  try {
    // Always request the inline variant; Content-Disposition is set by this API
    // so previews and downloads behave consistently for every file type.
    url = storage.generateDocumentDeliveryUrl({
      publicId: metadata.publicId,
      version: metadata.version,
      format: metadata.format,
      download: false,
    });
  } catch (error) {
    if (error.statusCode) throw error;
    throw createError("Document storage is not configured.", 503);
  }

  let response;
  try {
    response = await fetcher(url, {
      redirect: "follow",
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
  } catch {
    throw createError("Document storage is temporarily unavailable.", 502);
  }

  if (!response || !response.ok) {
    // Cloudinary can reject PDF delivery when PDF delivery is disabled for
    // the product environment. Keep the detailed provider reason in local
    // diagnostics so this isn't indistinguishable from a missing asset.
    const providerMessage = response?.headers?.get?.("x-cld-error")
      ?.replace(/[\r\n]/g, " ")
      .slice(0, 300);
    logger.warn(
      { providerStatus: response?.status, providerMessage },
      "Cloudinary document content request failed"
    );
    const error = createError(
      providerMessage
        ? `Document storage rejected the request: ${providerMessage}`
        : "Document could not be retrieved from storage.",
      502
    );
    error.providerStatus = response?.status;
    error.providerMessage = providerMessage;
    throw error;
  }

  const declaredLength = parseHeaderNumber(
    response.headers?.get?.("content-length")
  );
  if (declaredLength && declaredLength > maxBytes) {
    throw createError("Document is too large to preview.", 413);
  }

  let buffer;
  try {
    buffer = Buffer.from(await response.arrayBuffer());
  } catch {
    throw createError("Document storage returned an unreadable response.", 502);
  }

  if (buffer.length === 0) {
    throw createError("Document storage returned an empty file.", 502);
  }
  if (buffer.length > maxBytes) {
    throw createError("Document is too large to preview.", 413);
  }

  const detectedMimeType = detectMimeType(buffer);
  if (!detectedMimeType || detectedMimeType !== metadata.mimeType) {
    throw createError("Storage returned a document with an unsupported or mismatched file type.", 502);
  }

  return {
    buffer,
    mimeType: detectedMimeType,
    filename: metadata.filename,
    disposition: download ? "attachment" : "inline",
    sourceType: metadata.sourceType,
    sourceRecordId: metadata.sourceRecordId,
    retrievedAt: now.toISOString(),
  };
};

export const getPatientDocumentContent = async (params) => {
  const metadata = await resolvePatientDocumentMetadata(params);
  return streamDocumentContent({ ...params, metadata });
};

export const getDoctorPrescriptionDocumentContent = async ({
  doctorId,
  appointmentId,
  prescriptionId,
  ...options
}) => {
  if (!isValidObjectId(doctorId)) {
    throw createError("Authenticated doctor identity is invalid.", 401);
  }
  if (!isValidObjectId(prescriptionId)) {
    throw createError("Invalid prescription record ID.", 400);
  }

  const ownershipFilter = {
    _id: prescriptionId,
    doctorId,
  };
  if (appointmentId) ownershipFilter.appointmentId = appointmentId;
  const prescription = await Prescription.findOne(ownershipFilter).select("_id document").lean();
  if (!prescription || !hasDocument(prescription.document)) {
    throw createError("Prescription document not found.", 404);
  }
  const metadata = serializeDocumentMetadata({
    sourceType: "prescription",
    record: prescription,
    document: prescription.document,
  });
  return streamDocumentContent({ ...options, metadata });
};

export const documentContentInternal = {
  fallbackFilename,
  hasDocument,
  detectMimeType,
  sanitizeFilename,
};
