import mongoose from "mongoose";

import ClinicConfiguration from "../models/ClinicConfiguration.js";
import LabTestPrice from "../models/LabTestPrice.js";
import User from "../models/User.js";

import {
  ADMIN_ACCOUNT_ACTIONS,
  ADMIN_LIMITS,
} from "../constants/admin.js";
import {
  CLINIC_CONFIGURATION_KEY,
  CLINIC_CURRENCY,
  CLINIC_PROFILE_LIMITS,
  CLINIC_TIMEZONES,
  CLINIC_WEEKDAYS,
  DEFAULT_APPOINTMENT_SETTINGS,
  DEFAULT_NOTIFICATION_SETTINGS,
  NOTIFICATION_CATEGORIES,
  NOTIFICATION_CATEGORY_DESCRIPTIONS,
  NOTIFICATION_CATEGORY_LABELS,
  NOTIFICATION_CATEGORY_VALUES,
  OPERATING_HOURS_LIMITS,
} from "../constants/clinic.js";
import { COORDINATOR_DEPARTMENT_LABELS, COORDINATOR_DEPARTMENTS } from "../constants/coordinator.js";
import { DOCTOR_DEPARTMENTS } from "../constants/doctorProfile.js";
import { ACCOUNT_STATUS, USER_ROLES } from "../constants/roles.js";
import {
  STAFF_ACTIVITY_CATEGORY,
  STAFF_TASK_REFERENCE_TYPE,
} from "../constants/staff.js";
import {
  getClinicRuntimeSettings,
  invalidateClinicRuntimeSettingsCache,
  mergeWithDefaults,
  normalizeOperatingDays,
} from "./clinicRuntime.service.js";
import { recordStaffActivity } from "./staff.service.js";

const OBJECT_ID_PATTERN = /^[a-f\d]{24}$/i;

const createServiceError = (message, statusCode = 400) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const normalizeWhitespace = (value) =>
  typeof value === "string" ? value.trim().replace(/\s+/g, " ") : value;

const normalizeServiceName = (value) =>
  normalizeWhitespace(value).toLowerCase();

const clone = (value) => JSON.parse(JSON.stringify(value));

const configurationSnapshot = (document) => document?.toObject ? document.toObject() : null;
const flattenSafeConfiguration = (value, prefix = "", result = {}) => {
  if (!value || typeof value !== "object" || value instanceof Date || Array.isArray(value)) {
    if (prefix) result[prefix] = value;
    return result;
  }
  for (const [key, child] of Object.entries(value)) {
    if (/url|secret|password|token|credential|api.?key|smtp/i.test(key)) continue;
    flattenSafeConfiguration(child, prefix ? `${prefix}.${key}` : key, result);
  }
  return result;
};
const configurationChanges = (previous, next) => {
  const before = flattenSafeConfiguration(previous || {});
  const after = flattenSafeConfiguration(configurationSnapshot(next) || {});
  const encode = (value) => value == null ? "(empty)" : (typeof value === "object" ? JSON.stringify(value) : String(value)).slice(0, 300);
  return [...new Set([...Object.keys(before), ...Object.keys(after)])]
    .filter((field) => !["_id", "key", "updatedBy", "createdAt", "updatedAt"].includes(field) && JSON.stringify(before[field]) !== JSON.stringify(after[field]))
    .slice(0, 40)
    .map((field) => ({ field, previousValue: encode(before[field]), newValue: encode(after[field]) }));
};

const loadDocument = () =>
  ClinicConfiguration.findOne({ key: CLINIC_CONFIGURATION_KEY });

const getOrCreateDocument = async (actorId = null) => {
  let document = await loadDocument();
  if (document) return document;

  try {
    document = await ClinicConfiguration.create({
      key: CLINIC_CONFIGURATION_KEY,
      ...(actorId ? { updatedBy: actorId } : {}),
    });
    return document;
  } catch (error) {
    if (error.code === 11000) {
      const existing = await loadDocument();
      if (existing) return existing;
    }
    throw error;
  }
};

const auditConfigurationChange = ({
  actorId,
  action,
  description,
  configuration,
  referenceId = null,
  changes = [],
  previous = null,
}) =>
  recordStaffActivity({
    actorId,
    category: STAFF_ACTIVITY_CATEGORY.CONFIGURATION,
    action,
    description,
    referenceType: STAFF_TASK_REFERENCE_TYPE.CLINIC_CONFIGURATION,
    referenceId: referenceId || configuration?._id || null,
    changes: changes.length ? changes : previous ? configurationChanges(previous, configuration) : [],
  });

const serializeAddress = (address = {}) => ({
  line1: address.line1 || "",
  line2: address.line2 || "",
  city: address.city || "",
  state: address.state || "",
  postalCode: address.postalCode || "",
  country: address.country || "",
});

const serializeClinicProfile = (config) => ({
  ...config.profile,
  address: serializeAddress(config.profile.address),
});

const serializeOperatingHours = (config) => ({
  configured: config.operatingHours.configured,
  timezone: config.profile.timezone,
  days: normalizeOperatingDays(config.operatingHours.days),
  updatedAt: config.updatedAt,
});

const serializeDepartments = (config) => {
  const disabledClinical = new Set(
    config.departments.disabledClinicalDepartments
  );
  const disabledOperational = new Set(
    config.departments.disabledOperationalDepartments
  );

  const clinical = DOCTOR_DEPARTMENTS.map((value) => ({
    value,
    label: value,
    enabled: !disabledClinical.has(value),
  }));
  const operational = Object.values(COORDINATOR_DEPARTMENTS).map((value) => ({
    value,
    label: COORDINATOR_DEPARTMENT_LABELS[value] || value,
    enabled: !disabledOperational.has(value),
  }));

  return {
    clinical,
    operational,
    enabledClinicalCount: clinical.filter((item) => item.enabled).length,
    enabledOperationalCount: operational.filter((item) => item.enabled).length,
    updatedAt: config.updatedAt,
  };
};

const serializeAppointmentSettings = (config) => {
  const { configured, ...settings } = config.appointmentSettings;
  return {
    ...settings,
    configured: Boolean(configured),
    updatedAt: config.updatedAt,
  };
};

const serializeNotificationSettings = (config) => ({
  categories: NOTIFICATION_CATEGORY_VALUES.map((value) => ({
    value,
    label: NOTIFICATION_CATEGORY_LABELS[value],
    description: NOTIFICATION_CATEGORY_DESCRIPTIONS[value],
    enabled: config.notificationSettings[value] !== false,
  })),
  settings: { ...config.notificationSettings },
  updatedAt: config.updatedAt,
});

export const serializeClinicService = (price) => ({
  id: String(price._id),
  testCode: price.testCode || null,
  testName: price.testName,
  amount: Number(price.amount),
  currency: price.currency || CLINIC_CURRENCY,
  active: Boolean(price.active),
  effectiveFrom: price.effectiveFrom || null,
  createdAt: price.createdAt || null,
  updatedAt: price.updatedAt || null,
});

const serializeConsultationFee = ({ doctor, fee }) => ({
  id: `${doctor._id}:${fee.type}`,
  doctorId: String(doctor._id),
  doctorName: doctor.fullName,
  department: doctor.doctorProfile?.department || null,
  type: fee.type,
  typeLabel:
    fee.type === "video" ? "Video consultation" : "In-person consultation",
  amount: fee.amount === null || fee.amount === undefined ? null : Number(fee.amount),
  currency: fee.currency || CLINIC_CURRENCY,
});

const loadConsultationFees = async () => {
  const doctors = await User.find({
    role: USER_ROLES.DOCTOR,
    status: ACCOUNT_STATUS.ACTIVE,
  })
    .select("fullName doctorProfile.department doctorProfile.consultationFees")
    .sort({ fullName: 1 })
    .limit(100)
    .lean();

  const fees = [];
  for (const doctor of doctors) {
    for (const fee of doctor.doctorProfile?.consultationFees || []) {
      if (fee.amount !== null && fee.amount !== undefined) {
        fees.push(serializeConsultationFee({ doctor, fee }));
      }
    }
  }
  return fees;
};

// Runtime helpers (settings resolution, cache invalidation, notification
// category checks, patient action policy, clinic-hours checks) live in
// clinicRuntime.service.js so booking, notification and admin code share one
// implementation without circular imports. They are re-exported here for
// callers and tests that already import this module.
export {
  getClinicRuntimeSettings,
  invalidateClinicRuntimeSettingsCache,
  isNotificationTypeEnabled,
  evaluatePatientAppointmentAction,
  isSlotWithinClinicOperatingHours,
} from "./clinicRuntime.service.js";

const assertActor = (actorId) => {
  if (!mongoose.isValidObjectId(actorId)) {
    throw createServiceError("A valid administrator account is required.", 401);
  }
};

export const getAdminClinicProfile = async () => {
  const document = await loadDocument();
  return {
    profile: serializeClinicProfile(mergeWithDefaults(document)),
    options: {
      timezones: CLINIC_TIMEZONES,
      limits: CLINIC_PROFILE_LIMITS,
    },
  };
};

export const getPublicClinicProfile = async () => {
  const config = await getClinicRuntimeSettings();
  const profile = serializeClinicProfile(config);

  return {
    profile: {
      name: profile.name,
      legalName: profile.legalName,
      description: profile.description,
      about: profile.about,
      registrationNumber: profile.registrationNumber,
      email: profile.email,
      phone: profile.phone,
      alternatePhone: profile.alternatePhone,
      website: profile.website,
      logoUrl: profile.logoUrl,
      timezone: profile.timezone,
      address: profile.address,
    },
    operatingHours: {
      configured: config.operatingHours.configured,
      timezone: config.profile.timezone,
      days: config.operatingHours.configured
        ? normalizeOperatingDays(config.operatingHours.days)
        : [],
    },
  };
};

export const updateAdminClinicProfile = async ({ actorId, profile }) => {
  assertActor(actorId);
  const document = await getOrCreateDocument(actorId);
  const previous = configurationSnapshot(document);

  if (!document.profile) document.profile = {};
  const updates = { ...profile, address: profile.address ?? {} };

  for (const [key, value] of Object.entries(updates)) {
    if (key === "address") {
      document.profile.address = {
        ...(document.profile.address?.toObject
          ? document.profile.address.toObject()
          : document.profile.address || {}),
        ...value,
      };
    } else {
      document.profile[key] = value;
    }
  }
  document.updatedBy = actorId;
  await document.save();
  invalidateClinicRuntimeSettingsCache();

  const config = mergeWithDefaults(document);
  await auditConfigurationChange({
    actorId,
    action: ADMIN_ACCOUNT_ACTIONS.CLINIC_PROFILE_UPDATED,
    description: "Updated the public clinic profile and contact details.",
    configuration: document,
    previous,
  });

  return {
    profile: serializeClinicProfile(config),
    options: {
      timezones: CLINIC_TIMEZONES,
      limits: CLINIC_PROFILE_LIMITS,
    },
  };
};

export const getAdminOperatingHours = async () => {
  const config = mergeWithDefaults(await loadDocument());
  return {
    operatingHours: serializeOperatingHours(config),
    options: {
      weekdays: CLINIC_WEEKDAYS,
      limits: OPERATING_HOURS_LIMITS,
    },
  };
};

export const updateAdminOperatingHours = async ({
  actorId,
  configured = true,
  days,
}) => {
  assertActor(actorId);
  const document = await getOrCreateDocument(actorId);
  const previous = configurationSnapshot(document);

  if (!document.operatingHours) document.operatingHours = {};
  document.operatingHours.configured = Boolean(configured);
  document.operatingHours.days = normalizeOperatingDays(days);
  document.updatedBy = actorId;
  await document.save();
  invalidateClinicRuntimeSettingsCache();

  const config = mergeWithDefaults(document);
  await auditConfigurationChange({
    actorId,
    action: ADMIN_ACCOUNT_ACTIONS.OPERATING_HOURS_UPDATED,
    description: configured
      ? "Saved clinic operating hours and enabled clinic-hours enforcement for new bookings."
      : "Saved clinic operating hours and disabled clinic-hours enforcement for new bookings.",
    configuration: document,
    previous,
  });

  return {
    operatingHours: serializeOperatingHours(config),
    options: {
      weekdays: CLINIC_WEEKDAYS,
      limits: OPERATING_HOURS_LIMITS,
    },
  };
};

const validateDepartmentSelection = ({
  disabledClinicalDepartments = [],
  disabledOperationalDepartments = [],
}) => {
  const allowedClinical = new Set(DOCTOR_DEPARTMENTS);
  const allowedOperational = new Set(Object.values(COORDINATOR_DEPARTMENTS));

  if (
    disabledClinicalDepartments.some((value) => !allowedClinical.has(value))
  ) {
    throw createServiceError(
      "One or more clinical departments are not part of the clinic catalogue."
    );
  }
  if (
    disabledOperationalDepartments.some(
      (value) => !allowedOperational.has(value)
    )
  ) {
    throw createServiceError(
      "One or more operational departments are not part of the clinic catalogue."
    );
  }
};

export const getAdminDepartments = async () => {
  const config = mergeWithDefaults(await loadDocument());
  return { departments: serializeDepartments(config) };
};

export const updateAdminDepartments = async ({
  actorId,
  disabledClinicalDepartments = [],
  disabledOperationalDepartments = [],
}) => {
  assertActor(actorId);
  const normalizedClinical = [...new Set(disabledClinicalDepartments)];
  const normalizedOperational = [
    ...new Set(disabledOperationalDepartments),
  ];

  validateDepartmentSelection({
    disabledClinicalDepartments: normalizedClinical,
    disabledOperationalDepartments: normalizedOperational,
  });

  const document = await getOrCreateDocument(actorId);
  const previous = configurationSnapshot(document);
  if (!document.departments) document.departments = {};
  document.departments.disabledClinicalDepartments = normalizedClinical;
  document.departments.disabledOperationalDepartments = normalizedOperational;
  document.updatedBy = actorId;
  await document.save();
  invalidateClinicRuntimeSettingsCache();

  const config = mergeWithDefaults(document);
  await auditConfigurationChange({
    actorId,
    action: ADMIN_ACCOUNT_ACTIONS.DEPARTMENTS_UPDATED,
    description: `Updated department availability: ${normalizedClinical.length} clinical and ${normalizedOperational.length} operational department(s) disabled. Existing assignments were preserved.`,
    configuration: document,
    previous,
  });

  return { departments: serializeDepartments(config) };
};

const buildServicesQuery = ({ q, status = "all" }) => {
  const filter = {};
  if (q) {
    const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const pattern = new RegExp(escaped, "i");
    filter.$or = [
      { testName: pattern },
      { normalizedName: pattern },
      { testCode: pattern },
    ];
  }
  if (status === "active") filter.active = true;
  if (status === "inactive") filter.active = false;
  return filter;
};

export const getAdminServices = async ({
  q = "",
  status = "all",
  page = 1,
  limit = 20,
} = {}) => {
  const filter = buildServicesQuery({ q, status });
  const skip = (page - 1) * limit;

  const [services, total, consultationFees] = await Promise.all([
    LabTestPrice.find(filter)
      .sort({ active: -1, testName: 1, _id: 1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    LabTestPrice.countDocuments(filter),
    loadConsultationFees(),
  ]);

  const totalPages = total > 0 ? Math.ceil(total / limit) : 0;

  return {
    services: services.map(serializeClinicService),
    consultationFees,
    pagination: {
      page,
      limit,
      total,
      totalPages,
      hasPreviousPage: page > 1 && totalPages > 0,
      hasNextPage: page < totalPages,
    },
    options: {
      currency: CLINIC_CURRENCY,
      statuses: [
        { value: "all", label: "All services" },
        { value: "active", label: "Active" },
        { value: "inactive", label: "Inactive" },
      ],
      maxSearchLength: ADMIN_LIMITS.MAX_USER_SEARCH_LENGTH,
    },
  };
};

const assertServicePayload = ({ amount, testName }) => {
  if (!testName || normalizeWhitespace(testName).length < 2) {
    throw createServiceError("Service name is required.");
  }
  if (!Number.isFinite(amount) || amount < 0) {
    throw createServiceError("Service amount must be zero or greater.");
  }
};

export const createAdminService = async ({
  actorId,
  testCode = null,
  testName,
  amount,
  currency = CLINIC_CURRENCY,
  active = true,
  effectiveFrom,
}) => {
  assertActor(actorId);
  assertServicePayload({ amount, testName });

  const normalizedName = normalizeServiceName(testName);
  const normalizedCode = testCode ? String(testCode).trim().toUpperCase() : null;

  const duplicate = await LabTestPrice.findOne({
    normalizedName,
    active: true,
  })
    .select("_id")
    .lean();
  if (duplicate) {
    throw createServiceError(
      "An active service with this name already exists.",
      409
    );
  }

  let price;
  try {
    price = await LabTestPrice.create({
      testCode: normalizedCode || null,
      testName: normalizeWhitespace(testName),
      normalizedName,
      amount,
      currency,
      active: Boolean(active),
      effectiveFrom: effectiveFrom ? new Date(effectiveFrom) : new Date(),
    });
  } catch (error) {
    if (error.code === 11000) {
      throw createServiceError(
        "A service with this code already exists.",
        409
      );
    }
    throw error;
  }

  await auditConfigurationChange({
    actorId,
    action: ADMIN_ACCOUNT_ACTIONS.SERVICE_CREATED,
    description: `Added clinic service "${price.testName}" at ${price.currency} ${Number(price.amount).toFixed(2)}.`,
    configuration: price,
    referenceId: price._id,
    previous: {},
  });

  return { service: serializeClinicService(price) };
};

const assertServiceId = (serviceId) => {
  if (!OBJECT_ID_PATTERN.test(serviceId || "")) {
    throw createServiceError("Invalid service identifier.");
  }
};

export const updateAdminService = async ({
  actorId,
  serviceId,
  updates = {},
}) => {
  assertActor(actorId);
  assertServiceId(serviceId);

  const price = await LabTestPrice.findById(serviceId);
  if (!price) throw createServiceError("Service not found.", 404);
  const previous = configurationSnapshot(price);

  if (updates.testName !== undefined) {
    const normalizedName = normalizeServiceName(updates.testName);
    if (normalizedName.length < 2) {
      throw createServiceError("Service name is required.");
    }
    price.testName = normalizeWhitespace(updates.testName);
    price.normalizedName = normalizedName;
  }

  if (updates.testCode !== undefined) {
    price.testCode = updates.testCode
      ? String(updates.testCode).trim().toUpperCase()
      : null;
  }

  if (updates.amount !== undefined) {
    if (!Number.isFinite(updates.amount) || updates.amount < 0) {
      throw createServiceError("Service amount must be zero or greater.");
    }
    price.amount = updates.amount;
  }

  if (updates.currency !== undefined) price.currency = updates.currency;
  if (updates.active !== undefined) price.active = Boolean(updates.active);
  if (updates.effectiveFrom !== undefined) {
    price.effectiveFrom = updates.effectiveFrom
      ? new Date(updates.effectiveFrom)
      : new Date();
  }

  try {
    await price.save();
  } catch (error) {
    if (error.code === 11000) {
      throw createServiceError(
        "A service with this code already exists.",
        409
      );
    }
    throw error;
  }

  await auditConfigurationChange({
    actorId,
    action: ADMIN_ACCOUNT_ACTIONS.SERVICE_UPDATED,
    description: `Updated clinic service "${price.testName}" (${price.active ? "active" : "inactive"}).`,
    configuration: price,
    referenceId: price._id,
    previous,
  });

  return { service: serializeClinicService(price) };
};

export const getAdminAppointmentSettings = async () => {
  const config = mergeWithDefaults(await loadDocument());
  return {
    appointmentSettings: serializeAppointmentSettings(config),
    defaults: clone(DEFAULT_APPOINTMENT_SETTINGS),
  };
};

export const updateAdminAppointmentSettings = async ({
  actorId,
  settings,
}) => {
  assertActor(actorId);
  const document = await getOrCreateDocument(actorId);
  const previous = configurationSnapshot(document);

  if (!document.appointmentSettings) document.appointmentSettings = {};
  for (const [key, value] of Object.entries(settings)) {
    document.appointmentSettings[key] = value;
  }
  document.appointmentSettings.configured = true;
  document.updatedBy = actorId;
  await document.save();
  invalidateClinicRuntimeSettingsCache();

  const config = mergeWithDefaults(document);
  await auditConfigurationChange({
    actorId,
    action: ADMIN_ACCOUNT_ACTIONS.APPOINTMENT_SETTINGS_UPDATED,
    description: "Updated clinic-wide appointment duration, booking window, buffer or patient cancellation policy.",
    configuration: document,
    previous,
  });

  return {
    appointmentSettings: serializeAppointmentSettings(config),
    defaults: clone(DEFAULT_APPOINTMENT_SETTINGS),
  };
};

export const getAdminNotificationSettings = async () => {
  const config = mergeWithDefaults(await loadDocument());
  return { notificationSettings: serializeNotificationSettings(config) };
};

export const updateAdminNotificationSettings = async ({
  actorId,
  settings,
}) => {
  assertActor(actorId);
  const document = await getOrCreateDocument(actorId);
  const previous = configurationSnapshot(document);

  if (!document.notificationSettings) document.notificationSettings = {};
  for (const category of NOTIFICATION_CATEGORY_VALUES) {
    if (settings[category] !== undefined) {
      document.notificationSettings[category] = Boolean(settings[category]);
    }
  }
  document.updatedBy = actorId;
  await document.save();
  invalidateClinicRuntimeSettingsCache();

  const config = mergeWithDefaults(document);
  const disabled = NOTIFICATION_CATEGORY_VALUES.filter(
    (category) => config.notificationSettings[category] === false
  );
  await auditConfigurationChange({
    actorId,
    action: ADMIN_ACCOUNT_ACTIONS.NOTIFICATION_SETTINGS_UPDATED,
    description: disabled.length
      ? `Updated notification categories; disabled: ${disabled.map((value) => NOTIFICATION_CATEGORY_LABELS[value] || value).join(", ")}.`
      : "Updated notification categories; all categories are enabled.",
    configuration: document,
    previous,
  });

  return { notificationSettings: serializeNotificationSettings(config) };
};

// Re-exported only so callers and tests can reason about the existing
// notification category catalogue without importing model code.
export const notificationCategoryDefaults = Object.freeze({
  categories: NOTIFICATION_CATEGORY_VALUES,
  defaults: DEFAULT_NOTIFICATION_SETTINGS,
  labels: NOTIFICATION_CATEGORY_LABELS,
  administrativeCategory: NOTIFICATION_CATEGORIES.ADMINISTRATIVE,
});
