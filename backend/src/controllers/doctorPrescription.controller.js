import {
  amendPrescription,
  createPrescriptionDraft,
  finalizePrescription,
  getDoctorPrescriptionById,
  getDoctorPrescriptionDetails,
  getDoctorPrescriptionHistory,
  getDoctorPrescriptionWorkspace,
  regeneratePrescriptionDocument,
  releasePrescription,
  releasePrescriptionById,
  updateDraftPrescription,
} from "../services/doctorPrescription.service.js";
import { getDoctorPrescriptionDocumentContent } from "../services/documentContent.service.js";
import { sendInlineOrAttachment } from "./documentContent.controller.js";
import {
  doctorPrescriptionCollectionParamsSchema,
  doctorPrescriptionParamsSchema,
  doctorPrescriptionsQuerySchema,
  prescriptionDocumentQuerySchema,
  prescriptionIdParamsSchema,
} from "../validators/prescription.validators.js";

const validationErrors = (error) =>
  error.issues.map((issue) => ({
    field: issue.path.join("."),
    message: issue.message,
  }));

const parseCollectionParams = (req, res) => {
  const parsed = doctorPrescriptionCollectionParamsSchema.safeParse({
    appointmentId: req.params.appointmentId,
  });
  if (!parsed.success) {
    res.status(400).json({
      success: false,
      message: "Invalid appointment ID.",
      errors: validationErrors(parsed.error),
    });
    return null;
  }
  return parsed.data;
};

const parseItemParams = (req, res) => {
  const parsed = doctorPrescriptionParamsSchema.safeParse({
    appointmentId: req.params.appointmentId,
    prescriptionId: req.params.prescriptionId,
  });
  if (!parsed.success) {
    res.status(400).json({
      success: false,
      message: "Invalid appointment or prescription ID.",
      errors: validationErrors(parsed.error),
    });
    return null;
  }
  return parsed.data;
};

export const getDoctorPrescriptionWorkspaceController = async (req, res) => {
  const params = parseCollectionParams(req, res);
  if (!params) return undefined;

  const workspace = await getDoctorPrescriptionWorkspace({
    doctorId: req.user.id,
    appointmentId: params.appointmentId,
    doctorFallback: req.user,
  });

  return res.status(200).json({
    success: true,
    message: "Prescription workspace retrieved successfully.",
    data: { workspace },
  });
};

export const createPrescriptionController = async (req, res) => {
  const params = parseCollectionParams(req, res);
  if (!params) return undefined;

  const prescription = await createPrescriptionDraft({
    doctorId: req.user.id,
    appointmentId: params.appointmentId,
    data: req.body,
    doctorFallback: req.user,
  });

  return res.status(201).json({
    success: true,
    message: "Prescription draft created successfully.",
    data: { prescription },
  });
};

export const getDoctorPrescriptionDetailsController = async (req, res) => {
  const params = parseItemParams(req, res);
  if (!params) return undefined;

  const prescription = await getDoctorPrescriptionDetails({
    doctorId: req.user.id,
    appointmentId: params.appointmentId,
    prescriptionId: params.prescriptionId,
    doctorFallback: req.user,
  });

  return res.status(200).json({
    success: true,
    message: "Prescription retrieved successfully.",
    data: { prescription },
  });
};

export const updatePrescriptionController = async (req, res) => {
  const params = parseItemParams(req, res);
  if (!params) return undefined;

  const prescription = await updateDraftPrescription({
    doctorId: req.user.id,
    appointmentId: params.appointmentId,
    prescriptionId: params.prescriptionId,
    data: req.body,
    doctorFallback: req.user,
  });

  return res.status(200).json({
    success: true,
    message: "Prescription draft updated successfully.",
    data: { prescription },
  });
};

export const finalizePrescriptionController = async (req, res) => {
  const params = parseItemParams(req, res);
  if (!params) return undefined;

  const result = await finalizePrescription({
    doctorId: req.user.id,
    appointmentId: params.appointmentId,
    prescriptionId: params.prescriptionId,
    data: req.body,
    doctorFallback: req.user,
  });

  return res.status(200).json({
    success: true,
    message: result.document.status === "failed"
      ? "Prescription finalized. Its document could not be generated yet."
      : "Prescription finalized successfully.",
    data: result,
  });
};

export const amendPrescriptionController = async (req, res) => {
  const params = parseItemParams(req, res);
  if (!params) return undefined;

  const prescription = await amendPrescription({
    doctorId: req.user.id,
    appointmentId: params.appointmentId,
    prescriptionId: params.prescriptionId,
    data: req.body,
    doctorFallback: req.user,
  });

  return res.status(201).json({
    success: true,
    message: "Prescription amendment draft created successfully.",
    data: { prescription },
  });
};

export const releasePrescriptionController = async (req, res) => {
  const params = parseItemParams(req, res);
  if (!params) return undefined;

  const result = await releasePrescription({
    doctorId: req.user.id,
    appointmentId: params.appointmentId,
    prescriptionId: params.prescriptionId,
    doctorFallback: req.user,
  });

  return res.status(200).json({
    success: true,
    message: result.document.status === "failed"
      ? "Prescription released. Its document could not be generated yet."
      : "Prescription released to the patient portal.",
    data: result,
  });
};

export const releasePrescriptionByIdController = async (req, res) => {
  const params = parsePrescriptionId(req, res);
  if (!params) return undefined;

  const result = await releasePrescriptionById({
    doctorId: req.user.id,
    prescriptionId: params.prescriptionId,
    doctorFallback: req.user,
  });

  return res.status(200).json({
    success: true,
    message: result.document.status === "failed"
      ? "Prescription released. Its document could not be generated yet."
      : "Prescription released to the patient portal.",
    data: result,
  });
};

export const getDoctorPrescriptionDocumentController = async (req, res) => {
  const params = parseItemParams(req, res);
  if (!params) return undefined;

  const parsedQuery = prescriptionDocumentQuerySchema.safeParse(req.query);
  if (!parsedQuery.success) {
    return res.status(400).json({
      success: false,
      message: "Invalid document query.",
      errors: validationErrors(parsedQuery.error),
    });
  }

  const result = await getDoctorPrescriptionDocumentContent({
    doctorId: req.user.id,
    appointmentId: params.appointmentId,
    prescriptionId: params.prescriptionId,
    download: Boolean(parsedQuery.data.download),
  });
  return sendInlineOrAttachment(res, result);
};

export const regeneratePrescriptionDocumentController = async (req, res) => {
  const params = parseItemParams(req, res);
  if (!params) return undefined;

  const result = await regeneratePrescriptionDocument({
    doctorId: req.user.id,
    appointmentId: params.appointmentId,
    prescriptionId: params.prescriptionId,
    doctorFallback: req.user,
  });

  return res.status(200).json({
    success: true,
    message: "Prescription document generated successfully.",
    data: result,
  });
};

export const getDoctorPrescriptionHistoryController = async (req, res) => {
  const parsed = doctorPrescriptionsQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    return res.status(400).json({
      success: false,
      message: "Invalid prescription history query.",
      errors: validationErrors(parsed.error),
    });
  }

  const result = await getDoctorPrescriptionHistory({
    doctorId: req.user.id,
    ...parsed.data,
  });

  return res.status(200).json({
    success: true,
    message: "Prescription history retrieved successfully.",
    data: result,
  });
};

const parsePrescriptionId = (req, res) => {
  const parsed = prescriptionIdParamsSchema.safeParse({
    prescriptionId: req.params.prescriptionId,
  });
  if (!parsed.success) {
    res.status(400).json({
      success: false,
      message: "Invalid prescription ID.",
      errors: validationErrors(parsed.error),
    });
    return null;
  }
  return parsed.data;
};

export const getDoctorPrescriptionByIdController = async (req, res) => {
  const params = parsePrescriptionId(req, res);
  if (!params) return undefined;

  const prescription = await getDoctorPrescriptionById({
    doctorId: req.user.id,
    prescriptionId: params.prescriptionId,
    doctorFallback: req.user,
  });

  return res.status(200).json({
    success: true,
    message: "Prescription retrieved successfully.",
    data: { prescription },
  });
};

export const getDoctorPrescriptionDocumentByIdController = async (req, res) => {
  const params = parsePrescriptionId(req, res);
  if (!params) return undefined;

  const parsedQuery = prescriptionDocumentQuerySchema.safeParse(req.query);
  if (!parsedQuery.success) {
    return res.status(400).json({
      success: false,
      message: "Invalid document query.",
      errors: validationErrors(parsedQuery.error),
    });
  }

  const result = await getDoctorPrescriptionDocumentContent({
    doctorId: req.user.id,
    prescriptionId: params.prescriptionId,
    download: Boolean(parsedQuery.data.download),
  });
  return sendInlineOrAttachment(res, result);
};
