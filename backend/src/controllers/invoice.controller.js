import { invoiceIdParamsSchema, patientInvoicesQuerySchema } from "../validators/invoice.validators.js";
import { patientDocumentDownloadQuerySchema } from "../validators/patientDocument.validators.js";
import { getPatientInvoiceDetails, getPatientInvoiceDocument, getPatientInvoices } from "../services/invoice.service.js";

const errors = (error) => error.issues.map((issue) => ({ field: issue.path.join("."), message: issue.message }));

export const getMyInvoices = async (req, res) => {
  const parsed = patientInvoicesQuerySchema.safeParse(req.query);
  if (!parsed.success) return res.status(400).json({ success: false, message: "Invalid invoices query.", errors: errors(parsed.error) });
  const result = await getPatientInvoices({ patientId: req.user.id, ...parsed.data });
  return res.status(200).json({ success: true, message: "Invoices retrieved successfully.", data: result });
};

export const getMyInvoiceDetails = async (req, res) => {
  const parsed = invoiceIdParamsSchema.safeParse(req.params);
  if (!parsed.success) return res.status(400).json({ success: false, message: "Invalid invoice ID.", errors: errors(parsed.error) });
  const invoice = await getPatientInvoiceDetails({ patientId: req.user.id, ...parsed.data });
  return res.status(200).json({ success: true, message: "Invoice retrieved successfully.", data: { invoice } });
};

export const getMyInvoiceDocument = async (req, res) => {
  const parsedParams = invoiceIdParamsSchema.safeParse(req.params);
  if (!parsedParams.success) return res.status(400).json({ success: false, message: "Invalid invoice ID.", errors: errors(parsedParams.error) });
  const parsedQuery = patientDocumentDownloadQuerySchema.safeParse(req.query);
  if (!parsedQuery.success) return res.status(400).json({ success: false, message: "Invalid document request.", errors: errors(parsedQuery.error) });
  const result = await getPatientInvoiceDocument({ patientId: req.user.id, ...parsedParams.data, download: Boolean(parsedQuery.data.download) });
  return res.status(200).json({ success: true, message: "Invoice document access retrieved successfully.", data: result });
};
