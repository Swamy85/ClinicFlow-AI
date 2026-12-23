import {
  adminDoctorOptions,
  createDoctorAccount,
  getAdminDoctorAvailability,
  getAdminDoctorDetails,
  listAdminDoctors,
  updateAdminDoctorDetails,
  updateAdminDoctorFees,
} from "../services/adminDoctor.service.js";
import {
  adminCreateDoctorSchema,
  adminDoctorDirectoryQuerySchema,
  adminDoctorFeesSchema,
  adminDoctorParamsSchema,
  adminUpdateDoctorSchema,
} from "../validators/adminDoctor.validators.js";

const validationErrorResponse = (res, error) =>
  res.status(400).json({
    success: false,
    message: "Request validation failed",
    errors: error.issues.map((issue) => ({
      field: issue.path.join("."),
      message: issue.message,
    })),
  });

const parse = (schema, value, res) => {
  const parsed = schema.safeParse(value);

  if (!parsed.success) {
    validationErrorResponse(res, parsed.error);
    return null;
  }

  return parsed.data;
};

const ok = (res, message, data, status = 200) =>
  res.status(status).json({ success: true, message, data });

export const getAdminDoctorOptionsController = (req, res) =>
  ok(res, "Doctor management options retrieved successfully.", {
    options: adminDoctorOptions,
  });

export const listAdminDoctorsController = async (req, res) => {
  const query = parse(adminDoctorDirectoryQuerySchema, req.query, res);
  if (!query) return undefined;

  const data = await listAdminDoctors(query);

  return ok(res, "Doctor directory retrieved successfully.", data);
};

export const createAdminDoctorController = async (req, res) => {
  const payload = parse(adminCreateDoctorSchema, req.body, res);
  if (!payload) return undefined;

  const data = await createDoctorAccount({
    actorId: req.user.id,
    ...payload,
  });

  return ok(res, "Doctor account created successfully.", data, 201);
};

export const getAdminDoctorDetailsController = async (req, res) => {
  const params = parse(adminDoctorParamsSchema, req.params, res);
  if (!params) return undefined;

  const data = await getAdminDoctorDetails(params.doctorId);

  return ok(res, "Doctor details retrieved successfully.", data);
};

export const updateAdminDoctorController = async (req, res) => {
  const params = parse(adminDoctorParamsSchema, req.params, res);
  if (!params) return undefined;

  const payload = parse(adminUpdateDoctorSchema, req.body, res);
  if (!payload) return undefined;

  const data = await updateAdminDoctorDetails({
    actorId: req.user.id,
    doctorId: params.doctorId,
    updates: payload,
  });

  return ok(res, "Doctor details updated successfully.", data);
};

export const updateAdminDoctorFeesController = async (req, res) => {
  const params = parse(adminDoctorParamsSchema, req.params, res);
  if (!params) return undefined;

  const payload = parse(adminDoctorFeesSchema, req.body, res);
  if (!payload) return undefined;

  const data = await updateAdminDoctorFees({
    actorId: req.user.id,
    doctorId: params.doctorId,
    consultationFees: payload.consultationFees,
  });

  return ok(res, "Consultation fees updated successfully.", data);
};

export const getAdminDoctorAvailabilityController = async (req, res) => {
  const params = parse(adminDoctorParamsSchema, req.params, res);
  if (!params) return undefined;

  const data = await getAdminDoctorAvailability(params.doctorId);

  return ok(res, "Doctor availability retrieved successfully.", data);
};
