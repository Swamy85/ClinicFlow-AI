import { z } from "zod";

import {
  getPatientLabReports,
  getLabReportDocument,
} from "../services/labReport.service.js";
import {
  labReportsQuerySchema,
  labReportDocumentQuerySchema,
} from "../validators/labReport.validators.js";

const reportIdSchema = z
  .string()
  .regex(/^[a-f\d]{24}$/i, "Invalid report identifier.");

export const getMyLabReports = async (req, res) => {
  const parsedQuery = labReportsQuerySchema.safeParse(req.query);
  if (!parsedQuery.success) {
    return res.status(400).json({
      success: false,
      message: "Invalid lab reports query.",
      errors: parsedQuery.error.issues.map((issue) => ({
        field: issue.path.join("."),
        message: issue.message,
      })),
    });
  }

  const result = await getPatientLabReports({
    patientId: req.user.id,
    page: parsedQuery.data.page,
    limit: parsedQuery.data.limit,
  });

  return res.status(200).json({
    success: true,
    message: "Lab reports retrieved successfully.",
    data: {
      reports: result.reports,
      pagination: result.pagination,
    },
  });
};

export const getMyLabReportDocument = async (req, res) => {
  const parsedParams = reportIdSchema.safeParse(req.params.reportId);
  if (!parsedParams.success) {
    return res.status(400).json({
      success: false,
      message: "Invalid report identifier.",
    });
  }

  const parsedQuery = labReportDocumentQuerySchema.safeParse(req.query);
  if (!parsedQuery.success) {
    return res.status(400).json({
      success: false,
      message: "Invalid document request.",
      errors: parsedQuery.error.issues.map((issue) => ({
        field: issue.path.join("."),
        message: issue.message,
      })),
    });
  }

  const result = await getLabReportDocument({
    reportId: parsedParams.data,
    patientId: req.user.id,
    download: Boolean(parsedQuery.data.download),
  });

  return res.status(200).json({
    success: true,
    message: "Lab report document retrieved successfully.",
    data: {
      documentUrl: result.documentUrl,
    },
  });
};

