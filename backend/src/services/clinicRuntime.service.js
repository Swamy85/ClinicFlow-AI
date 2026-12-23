import mongoose from "mongoose";

import ClinicConfiguration from "../models/ClinicConfiguration.js";
import {
  CLINIC_CONFIGURATION_KEY,
  CLINIC_WEEKDAYS,
  DEFAULT_CLINIC_PROFILE,
  DEFAULT_OPERATING_DAYS,
  getDefaultClinicConfiguration,
  getNotificationCategory,
} from "../constants/clinic.js";
import {
  getDatePartsInTimeZone,
  timeToMinutes,
} from "../utils/scheduleTime.js";

const RUNTIME_CACHE_TTL_MS = 15_000;

let runtimeCache = null;

export const normalizeOperatingDays = (days) => {
  const source =
    Array.isArray(days) && days.length > 0 ? days : DEFAULT_OPERATING_DAYS;

  return CLINIC_WEEKDAYS.map(({ value }) => {
    const saved = source.find((day) => Number(day.dayOfWeek) === value);

    if (!saved) {
      const fallback = DEFAULT_OPERATING_DAYS.find(
        (day) => day.dayOfWeek === value
      );
      return {
        ...fallback,
        breaks: (fallback?.breaks || []).map((interval) => ({ ...interval })),
      };
    }

    return {
      dayOfWeek: value,
      isOpen: Boolean(saved.isOpen),
      openTime: saved.openTime || "09:00",
      closeTime: saved.closeTime || "18:00",
      breaks: (Array.isArray(saved.breaks) ? saved.breaks : []).map(
        (interval) => ({
          startTime: interval.startTime,
          endTime: interval.endTime,
          label: interval.label || "",
        })
      ),
    };
  });
};

export const mergeWithDefaults = (document) => {
  const defaults = getDefaultClinicConfiguration();
  const value = document?.toObject ? document.toObject() : document || {};

  return {
    profile: {
      ...defaults.profile,
      ...(value.profile || {}),
      address: {
        ...defaults.profile.address,
        ...(value.profile?.address || {}),
      },
    },
    operatingHours: {
      configured: Boolean(value.operatingHours?.configured),
      days: normalizeOperatingDays(value.operatingHours?.days),
    },
    departments: {
      disabledClinicalDepartments: [
        ...new Set(value.departments?.disabledClinicalDepartments || []),
      ],
      disabledOperationalDepartments: [
        ...new Set(value.departments?.disabledOperationalDepartments || []),
      ],
    },
    appointmentSettings: {
      ...defaults.appointmentSettings,
      ...(value.appointmentSettings || {}),
    },
    notificationSettings: {
      ...defaults.notificationSettings,
      ...(value.notificationSettings || {}),
    },
    updatedAt: value.updatedAt || null,
    updatedBy: value.updatedBy ? String(value.updatedBy) : null,
  };
};

/**
 * Resolve the singleton configuration with defaults filled in. When no
 * database connection exists (for example in focused unit tests) defaults are
 * returned, preserving the repository's existing booking and notification
 * behavior until an administrator explicitly configures a topic.
 */
export const getClinicRuntimeSettings = async () => {
  const now = Date.now();
  if (runtimeCache && runtimeCache.expiresAt > now) {
    return runtimeCache.value;
  }

  let value;
  if (mongoose.connection.readyState !== 1) {
    value = mergeWithDefaults(null);
  } else {
    try {
      const document = await ClinicConfiguration.findOne({
        key: CLINIC_CONFIGURATION_KEY,
      }).lean();
      value = mergeWithDefaults(document);
    } catch {
      // Clinic configuration must never break booking or notifications.
      value = mergeWithDefaults(null);
    }
  }

  runtimeCache = { value, expiresAt: now + RUNTIME_CACHE_TTL_MS };
  return value;
};

export const invalidateClinicRuntimeSettingsCache = () => {
  runtimeCache = null;
};

export const isNotificationTypeEnabled = async (type) => {
  try {
    const config = await getClinicRuntimeSettings();
    const category = getNotificationCategory(type);
    return config.notificationSettings[category] !== false;
  } catch {
    return true;
  }
};

/**
 * Pure override checks. A department is available unless an administrator has
 * explicitly disabled it. Existing doctors and staff keep their assignment;
 * these checks are only used when a new or changed assignment is requested.
 */
export const isClinicalDepartmentAvailable = (config, department) =>
  !department ||
  !(config?.departments?.disabledClinicalDepartments || []).includes(
    department
  );

export const isOperationalDepartmentAvailable = (config, department) =>
  !department ||
  !(config?.departments?.disabledOperationalDepartments || []).includes(
    department
  );

export const isClinicalDepartmentEnabled = async (department) => {
  const config = await getClinicRuntimeSettings();
  return isClinicalDepartmentAvailable(config, department);
};

export const isOperationalDepartmentEnabled = async (department) => {
  const config = await getClinicRuntimeSettings();
  return isOperationalDepartmentAvailable(config, department);
};

export const evaluatePatientAppointmentAction = ({
  settings,
  scheduledAt,
  action,
  now = new Date(),
}) => {
  const actionSettings =
    action === "cancel"
      ? {
          enabled: settings?.allowPatientCancellation !== false,
          cutoff: Number(settings?.cancellationCutoffMinutes) || 0,
          label: "cancellation",
          pastTense: "cancelled",
        }
      : {
          enabled: settings?.allowPatientReschedule !== false,
          cutoff: Number(settings?.rescheduleCutoffMinutes) || 0,
          label: "rescheduling",
          pastTense: "rescheduled",
        };

  if (!actionSettings.enabled) {
    return {
      allowed: false,
      message: `Patient ${actionSettings.label} is currently disabled by the clinic. Please contact the clinic for help.`,
    };
  }

  if (actionSettings.cutoff > 0) {
    const remainingMinutes =
      (new Date(scheduledAt).getTime() - new Date(now).getTime()) / 60_000;
    if (remainingMinutes < actionSettings.cutoff) {
      return {
        allowed: false,
        message: `This appointment can no longer be ${actionSettings.pastTense} online. Please contact the clinic at least ${actionSettings.cutoff} minutes before the appointment.`,
      };
    }
  }

  return { allowed: true, message: "" };
};

const intervalsOverlap = (startA, endA, startB, endB) =>
  startA < endB && endA > startB;

/**
 * Return whether the complete appointment interval falls inside an open clinic
 * day and outside configured clinic breaks. Both boundaries are evaluated in
 * the clinic timezone, so overnight or cross-timezone slots are rejected.
 */
export const isSlotWithinClinicOperatingHours = ({
  start,
  end,
  operatingHours,
}) => {
  if (!operatingHours?.configured) return true;

  const timezone = operatingHours.timezone || DEFAULT_CLINIC_PROFILE.timezone;
  const startDate = new Date(start);
  const endDate = new Date(end);

  if (
    Number.isNaN(startDate.getTime()) ||
    Number.isNaN(endDate.getTime()) ||
    endDate <= startDate
  ) {
    return false;
  }

  let startParts;
  let endParts;
  try {
    startParts = getDatePartsInTimeZone(startDate, timezone);
    // Use the final millisecond of the interval so an end exactly on midnight
    // is still attributed to the correct closing day.
    endParts = getDatePartsInTimeZone(
      new Date(endDate.getTime() - 1),
      timezone
    );
  } catch {
    return false;
  }

  if (startParts.localDate !== endParts.localDate) return false;

  const day = normalizeOperatingDays(operatingHours.days).find(
    (entry) => entry.dayOfWeek === startParts.dayOfWeek
  );
  if (!day || !day.isOpen) return false;

  const openMinutes = timeToMinutes(day.openTime);
  const closeMinutes = timeToMinutes(day.closeTime);
  if (
    openMinutes === null ||
    closeMinutes === null ||
    startParts.minutes < openMinutes ||
    endParts.minutes > closeMinutes
  ) {
    return false;
  }

  return !(day.breaks || []).some((interval) => {
    const breakStart = timeToMinutes(interval.startTime);
    const breakEnd = timeToMinutes(interval.endTime);
    if (breakStart === null || breakEnd === null) return false;
    return intervalsOverlap(
      startParts.minutes,
      endParts.minutes,
      breakStart,
      breakEnd
    );
  });
};
