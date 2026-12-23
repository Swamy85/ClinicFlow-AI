import {
  getPatientPrescriptionDetails,
  getPatientPrescriptionDocument,
  getPatientPrescriptions,
} from "../services/prescription.service.js";
import {
  prescriptionDocumentQuerySchema,
  prescriptionIdParamsSchema,
  prescriptionsQuerySchema,
} from "../validators/prescription.validators.js";

const validationErrors = (error) => error.issues.map((issue) => ({ field: issue.path.join("."), message: issue.message }));

export const getMyPrescriptions = async (req, res) => {
  const parsed = prescriptionsQuerySchema.safeParse(req.query);
  if (!parsed.success) return res.status(400).json({ success: false, message: "Invalid prescriptions query.", errors: validationErrors(parsed.error) });
  const result = await getPatientPrescriptions({ patientId: req.user.id, ...parsed.data });
  return res.status(200).json({ success: true, message: "Prescriptions retrieved successfully.", data: result });
};

export const getMyPrescriptionDetails = async (req, res) => {
  const parsed = prescriptionIdParamsSchema.safeParse(req.params);
  if (!parsed.success) return res.status(400).json({ success: false, message: "Invalid prescription identifier.", errors: validationErrors(parsed.error) });
  const prescription = await getPatientPrescriptionDetails({ patientId: req.user.id, prescriptionId: parsed.data.prescriptionId });
  return res.status(200).json({ success: true, message: "Prescription retrieved successfully.", data: { prescription } });
};

export const getMyPrescriptionDocument = async (req, res) => {
  const parsedParams = prescriptionIdParamsSchema.safeParse(req.params);
  if (!parsedParams.success) return res.status(400).json({ success: false, message: "Invalid prescription identifier.", errors: validationErrors(parsedParams.error) });
  const parsedQuery = prescriptionDocumentQuerySchema.safeParse(req.query);
  if (!parsedQuery.success) return res.status(400).json({ success: false, message: "Invalid document request.", errors: validationErrors(parsedQuery.error) });
  const result = await getPatientPrescriptionDocument({
    patientId: req.user.id,
    prescriptionId: parsedParams.data.prescriptionId,
    download: Boolean(parsedQuery.data.download),
  });
  return res.status(200).json({ success: true, message: "Prescription document retrieved successfully.", data: result });
};
