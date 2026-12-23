import {
  createAdminService,
  getAdminAppointmentSettings,
  getAdminClinicProfile,
  getAdminDepartments,
  getAdminNotificationSettings,
  getAdminOperatingHours,
  getAdminServices,
  updateAdminAppointmentSettings,
  updateAdminClinicProfile,
  updateAdminDepartments,
  updateAdminNotificationSettings,
  updateAdminOperatingHours,
  updateAdminService,
} from "../services/clinicConfiguration.service.js";
import {
  appointmentSettingsSchema,
  clinicProfileSchema,
  clinicServiceParamsSchema,
  clinicServiceQuerySchema,
  createClinicServiceSchema,
  departmentsSchema,
  notificationSettingsSchema,
  operatingHoursSchema,
  updateClinicServiceSchema,
} from "../validators/clinic.validators.js";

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

export const getAdminClinicProfileController = async (req, res) => {
  const data = await getAdminClinicProfile();
  return ok(res, "Clinic profile retrieved successfully.", data);
};

export const updateAdminClinicProfileController = async (req, res) => {
  const payload = parse(clinicProfileSchema, req.body, res);
  if (!payload) return undefined;

  const data = await updateAdminClinicProfile({
    actorId: req.user.id,
    profile: payload,
  });

  return ok(res, "Clinic profile updated successfully.", data);
};

export const getAdminOperatingHoursController = async (req, res) => {
  const data = await getAdminOperatingHours();
  return ok(res, "Clinic operating hours retrieved successfully.", data);
};

export const updateAdminOperatingHoursController = async (req, res) => {
  const payload = parse(operatingHoursSchema, req.body, res);
  if (!payload) return undefined;

  const data = await updateAdminOperatingHours({
    actorId: req.user.id,
    configured: payload.configured,
    days: payload.days,
  });

  return ok(res, "Clinic operating hours updated successfully.", data);
};

export const getAdminDepartmentsController = async (req, res) => {
  const data = await getAdminDepartments();
  return ok(res, "Clinic departments retrieved successfully.", data);
};

export const updateAdminDepartmentsController = async (req, res) => {
  const payload = parse(departmentsSchema, req.body, res);
  if (!payload) return undefined;

  const data = await updateAdminDepartments({
    actorId: req.user.id,
    disabledClinicalDepartments: payload.disabledClinicalDepartments,
    disabledOperationalDepartments: payload.disabledOperationalDepartments,
  });

  return ok(res, "Clinic department settings updated successfully.", data);
};

export const getAdminServicesController = async (req, res) => {
  const query = parse(clinicServiceQuerySchema, req.query, res);
  if (!query) return undefined;

  const data = await getAdminServices(query);
  return ok(res, "Clinic services retrieved successfully.", data);
};

export const createAdminServiceController = async (req, res) => {
  const payload = parse(createClinicServiceSchema, req.body, res);
  if (!payload) return undefined;

  const data = await createAdminService({
    actorId: req.user.id,
    ...payload,
  });

  return ok(res, "Clinic service created successfully.", data, 201);
};

export const updateAdminServiceController = async (req, res) => {
  const params = parse(clinicServiceParamsSchema, req.params, res);
  if (!params) return undefined;

  const payload = parse(updateClinicServiceSchema, req.body, res);
  if (!payload) return undefined;

  const data = await updateAdminService({
    actorId: req.user.id,
    serviceId: params.serviceId,
    updates: payload,
  });

  return ok(res, "Clinic service updated successfully.", data);
};

export const getAdminAppointmentSettingsController = async (req, res) => {
  const data = await getAdminAppointmentSettings();
  return ok(res, "Appointment settings retrieved successfully.", data);
};

export const updateAdminAppointmentSettingsController = async (req, res) => {
  const payload = parse(appointmentSettingsSchema, req.body, res);
  if (!payload) return undefined;

  const data = await updateAdminAppointmentSettings({
    actorId: req.user.id,
    settings: payload,
  });

  return ok(res, "Appointment settings updated successfully.", data);
};

export const getAdminNotificationSettingsController = async (req, res) => {
  const data = await getAdminNotificationSettings();
  return ok(res, "Notification settings retrieved successfully.", data);
};

export const updateAdminNotificationSettingsController = async (req, res) => {
  const payload = parse(notificationSettingsSchema, req.body, res);
  if (!payload) return undefined;

  const data = await updateAdminNotificationSettings({
    actorId: req.user.id,
    settings: payload,
  });

  return ok(res, "Notification settings updated successfully.", data);
};
