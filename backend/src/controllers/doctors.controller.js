import { doctorIdParamsSchema, doctorListQuerySchema } from "../validators/doctors.validators.js";
import { getPublicDoctorById, searchDoctors } from "../services/doctors.service.js";

const validationErrors = (error) => error.issues.map((issue) => ({
  field: issue.path.join("."),
  message: issue.message,
}));

export const listDoctors = async (req, res) => {
  const parsed = doctorListQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    return res.status(400).json({
      success: false,
      message: "Invalid doctor search parameters.",
      errors: validationErrors(parsed.error),
    });
  }
  const data = await searchDoctors(parsed.data);
  return res.status(200).json({
    success: true,
    message: "Doctors retrieved successfully.",
    data,
  });
};

export const getDoctor = async (req, res) => {
  const parsed = doctorIdParamsSchema.safeParse(req.params);
  if (!parsed.success) {
    return res.status(400).json({
      success: false,
      message: "Invalid doctor ID.",
      errors: validationErrors(parsed.error),
    });
  }
  const doctor = await getPublicDoctorById(parsed.data.doctorId);
  if (!doctor) {
    return res.status(404).json({ success: false, message: "Doctor not found." });
  }
  return res.status(200).json({
    success: true,
    message: "Doctor retrieved successfully.",
    data: { doctor },
  });
};
