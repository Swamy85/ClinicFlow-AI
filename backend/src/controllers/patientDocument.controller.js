import {
  patientDocumentDownloadParamsSchema,
  patientDocumentDownloadQuerySchema,
  patientDocumentsQuerySchema,
} from "../validators/patientDocument.validators.js";
import { getPatientDocumentDownload, getPatientDocuments } from "../services/patientDocument.service.js";

const validationErrors = (error) => error.issues.map((issue) => ({ field: issue.path.join("."), message: issue.message }));

export const getMyDocuments = async (req, res) => {
  const parsed = patientDocumentsQuerySchema.safeParse(req.query);
  if (!parsed.success) return res.status(400).json({ success: false, message: "Invalid documents query.", errors: validationErrors(parsed.error) });
  const result = await getPatientDocuments({ patientId: req.user.id, ...parsed.data });
  return res.status(200).json({ success: true, message: "Documents retrieved successfully.", data: result });
};

export const getMyDocumentDownload = async (req, res) => {
  const parsedParams = patientDocumentDownloadParamsSchema.safeParse(req.params);
  if (!parsedParams.success) return res.status(400).json({ success: false, message: "Invalid document source or record ID.", errors: validationErrors(parsedParams.error) });
  const parsedQuery = patientDocumentDownloadQuerySchema.safeParse(req.query);
  if (!parsedQuery.success) return res.status(400).json({ success: false, message: "Invalid document request.", errors: validationErrors(parsedQuery.error) });
  const result = await getPatientDocumentDownload({
    patientId: req.user.id,
    ...parsedParams.data,
    download: Boolean(parsedQuery.data.download),
  });
  return res.status(200).json({ success: true, message: "Document access retrieved successfully.", data: result });
};
