import {
  getDoctorPatientDetails,
  getDoctorPatients,
} from "../services/doctorPatient.service.js";
import {
  doctorPatientParamsSchema,
  doctorPatientsQuerySchema,
} from "../validators/doctorPatient.validators.js";

const validationErrors = (error) =>
  error.issues.map((issue) => ({
    field: issue.path.join("."),
    message: issue.message,
  }));

export const getDoctorPatientsController = async (req, res) => {
  const parsedQuery = doctorPatientsQuerySchema.safeParse(req.query);
  if (!parsedQuery.success) {
    return res.status(400).json({
      success: false,
      message: "Invalid patient directory query.",
      errors: validationErrors(parsedQuery.error),
    });
  }

  const result = await getDoctorPatients({
    doctorId: req.user.id,
    ...parsedQuery.data,
  });

  return res.status(200).json({
    success: true,
    message: "Patients retrieved successfully.",
    data: result,
  });
};

export const getDoctorPatientDetailsController = async (req, res) => {
  const parsedParams = doctorPatientParamsSchema.safeParse({
    patientId: req.params.patientId,
  });
  if (!parsedParams.success) {
    return res.status(400).json({
      success: false,
      message: "Invalid patient ID.",
      errors: validationErrors(parsedParams.error),
    });
  }

  const result = await getDoctorPatientDetails({
    doctorId: req.user.id,
    patientId: parsedParams.data.patientId,
  });

  return res.status(200).json({
    success: true,
    message: "Patient details retrieved successfully.",
    data: result,
  });
};
