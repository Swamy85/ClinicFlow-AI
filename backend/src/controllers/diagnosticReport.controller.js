import { z } from "zod";
import {
  getDiagnosticReportDocument,
  getPatientDiagnosticReports,
} from "../services/diagnosticReport.service.js";
import {
  diagnosticReportDocumentQuerySchema,
  diagnosticReportsQuerySchema,
} from "../validators/diagnosticReport.validators.js";

const reportIdSchema = z.string().regex(/^[a-f\d]{24}$/i, "Invalid report identifier.");

export const getMyDiagnosticReports = async (req, res) => {
  const parsedQuery = diagnosticReportsQuerySchema.safeParse(req.query);
  if (!parsedQuery.success) {
    return res.status(400).json({ success: false, message: "Invalid diagnostic reports query.", errors: parsedQuery.error.issues.map((issue) => ({ field: issue.path.join("."), message: issue.message })) });
  }
  const result = await getPatientDiagnosticReports({ patientId: req.user.id, ...parsedQuery.data });
  return res.status(200).json({ success: true, message: "Diagnostic reports retrieved successfully.", data: result });
};

export const getMyDiagnosticReportDocument = async (req, res) => {
  const parsedId = reportIdSchema.safeParse(req.params.reportId);
  if (!parsedId.success) return res.status(400).json({ success: false, message: "Invalid report identifier." });
  const parsedQuery = diagnosticReportDocumentQuerySchema.safeParse(req.query);
  if (!parsedQuery.success) return res.status(400).json({ success: false, message: "Invalid document request." });
  const result = await getDiagnosticReportDocument({
    reportId: parsedId.data,
    patientId: req.user.id,
    download: Boolean(parsedQuery.data.download),
  });
  return res.status(200).json({ success: true, message: "Diagnostic report document retrieved successfully.", data: result });
};
