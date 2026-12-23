import mongoose from "mongoose";

import {
  CLINIC_CONFIGURATION_KEY,
  CLINIC_PROFILE_LIMITS,
  CLINIC_TIMEZONES,
  CLINIC_WEEKDAY_VALUES,
  DEFAULT_APPOINTMENT_SETTINGS,
  DEFAULT_CLINIC_PROFILE,
  DEFAULT_NOTIFICATION_SETTINGS,
  DEFAULT_OPERATING_DAYS,
  NOTIFICATION_CATEGORY_VALUES,
} from "../constants/clinic.js";

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

const breakIntervalSchema = new mongoose.Schema(
  {
    startTime: {
      type: String,
      required: true,
      match: TIME_PATTERN,
      default: "13:00",
    },
    endTime: {
      type: String,
      required: true,
      match: TIME_PATTERN,
      default: "13:30",
    },
    label: {
      type: String,
      trim: true,
      maxlength: 80,
      default: "",
    },
  },
  { _id: false }
);

const operatingDaySchema = new mongoose.Schema(
  {
    dayOfWeek: {
      type: Number,
      required: true,
      min: 0,
      max: 6,
      enum: CLINIC_WEEKDAY_VALUES,
    },
    isOpen: { type: Boolean, default: false },
    openTime: {
      type: String,
      match: TIME_PATTERN,
      default: "09:00",
    },
    closeTime: {
      type: String,
      match: TIME_PATTERN,
      default: "18:00",
    },
    breaks: {
      type: [breakIntervalSchema],
      default: [],
    },
  },
  { _id: false }
);

const clinicAddressSchema = new mongoose.Schema(
  {
    line1: {
      type: String,
      trim: true,
      maxlength: CLINIC_PROFILE_LIMITS.ADDRESS_LINE_MAX,
      default: "",
    },
    line2: {
      type: String,
      trim: true,
      maxlength: CLINIC_PROFILE_LIMITS.ADDRESS_LINE_MAX,
      default: "",
    },
    city: {
      type: String,
      trim: true,
      maxlength: CLINIC_PROFILE_LIMITS.CITY_MAX,
      default: "",
    },
    state: {
      type: String,
      trim: true,
      maxlength: CLINIC_PROFILE_LIMITS.STATE_MAX,
      default: "",
    },
    postalCode: {
      type: String,
      trim: true,
      maxlength: CLINIC_PROFILE_LIMITS.POSTAL_CODE_MAX,
      default: "",
    },
    country: {
      type: String,
      trim: true,
      maxlength: CLINIC_PROFILE_LIMITS.COUNTRY_MAX,
      default: "India",
    },
  },
  { _id: false }
);

const clinicProfileSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      trim: true,
      minlength: CLINIC_PROFILE_LIMITS.NAME_MIN,
      maxlength: CLINIC_PROFILE_LIMITS.NAME_MAX,
      default: DEFAULT_CLINIC_PROFILE.name,
    },
    legalName: {
      type: String,
      trim: true,
      maxlength: CLINIC_PROFILE_LIMITS.LEGAL_NAME_MAX,
      default: "",
    },
    description: {
      type: String,
      trim: true,
      maxlength: CLINIC_PROFILE_LIMITS.DESCRIPTION_MAX,
      default: "",
    },
    about: {
      type: String,
      trim: true,
      maxlength: CLINIC_PROFILE_LIMITS.ABOUT_MAX,
      default: "",
    },
    registrationNumber: {
      type: String,
      trim: true,
      maxlength: CLINIC_PROFILE_LIMITS.REGISTRATION_NUMBER_MAX,
      default: "",
    },
    email: {
      type: String,
      trim: true,
      lowercase: true,
      maxlength: CLINIC_PROFILE_LIMITS.EMAIL_MAX,
      default: "",
    },
    phone: {
      type: String,
      trim: true,
      maxlength: CLINIC_PROFILE_LIMITS.PHONE_MAX,
      default: "",
    },
    alternatePhone: {
      type: String,
      trim: true,
      maxlength: CLINIC_PROFILE_LIMITS.PHONE_MAX,
      default: "",
    },
    website: {
      type: String,
      trim: true,
      maxlength: CLINIC_PROFILE_LIMITS.WEBSITE_MAX,
      default: "",
    },
    // Optional, deliberately public logo location. Internal storage
    // credentials and private document URLs are never stored here.
    logoUrl: {
      type: String,
      trim: true,
      maxlength: CLINIC_PROFILE_LIMITS.LOGO_URL_MAX,
      default: "",
    },
    timezone: {
      type: String,
      enum: CLINIC_TIMEZONES,
      default: DEFAULT_CLINIC_PROFILE.timezone,
    },
    address: {
      type: clinicAddressSchema,
      default: () => ({ ...DEFAULT_CLINIC_PROFILE.address }),
    },
  },
  { _id: false }
);

const operatingHoursSchema = new mongoose.Schema(
  {
    // Existing appointment and slot behavior remains unchanged until this flag
    // is explicitly enabled by saving operating hours in administration.
    configured: { type: Boolean, default: false },
    days: {
      type: [operatingDaySchema],
      default: () =>
        DEFAULT_OPERATING_DAYS.map((day) => ({
          ...day,
          breaks: day.breaks.map((interval) => ({ ...interval })),
        })),
    },
  },
  { _id: false }
);

const departmentsSchema = new mongoose.Schema(
  {
    disabledClinicalDepartments: {
      type: [{ type: String, trim: true, maxlength: 120 }],
      default: [],
    },
    disabledOperationalDepartments: {
      type: [{ type: String, trim: true, maxlength: 60 }],
      default: [],
    },
  },
  { _id: false }
);

const appointmentSettingsSchema = new mongoose.Schema(
  {
    // Tracks whether an administrator has ever saved appointment settings.
    // Until then the clinic keeps the repository's original, unrestricted
    // booking-window behavior even though defaults are shown in the form.
    configured: { type: Boolean, default: false },
    defaultDurationMinutes: {
      type: Number,
      min: 15,
      max: 120,
      default: DEFAULT_APPOINTMENT_SETTINGS.defaultDurationMinutes,
    },
    bufferMinutes: {
      type: Number,
      min: 0,
      max: 120,
      default: DEFAULT_APPOINTMENT_SETTINGS.bufferMinutes,
    },
    minimumAdvanceMinutes: {
      type: Number,
      min: 0,
      max: 7 * 24 * 60,
      default: DEFAULT_APPOINTMENT_SETTINGS.minimumAdvanceMinutes,
    },
    maximumAdvanceDays: {
      type: Number,
      min: 1,
      max: 365,
      default: DEFAULT_APPOINTMENT_SETTINGS.maximumAdvanceDays,
    },
    allowPatientCancellation: {
      type: Boolean,
      default: DEFAULT_APPOINTMENT_SETTINGS.allowPatientCancellation,
    },
    cancellationCutoffMinutes: {
      type: Number,
      min: 0,
      max: 7 * 24 * 60,
      default: DEFAULT_APPOINTMENT_SETTINGS.cancellationCutoffMinutes,
    },
    allowPatientReschedule: {
      type: Boolean,
      default: DEFAULT_APPOINTMENT_SETTINGS.allowPatientReschedule,
    },
    rescheduleCutoffMinutes: {
      type: Number,
      min: 0,
      max: 7 * 24 * 60,
      default: DEFAULT_APPOINTMENT_SETTINGS.rescheduleCutoffMinutes,
    },
  },
  { _id: false }
);

const notificationSettingsSchema = new mongoose.Schema(
  Object.fromEntries(
    NOTIFICATION_CATEGORY_VALUES.map((category) => [
      category,
      {
        type: Boolean,
        default: DEFAULT_NOTIFICATION_SETTINGS[category],
      },
    ])
  ),
  { _id: false }
);

const clinicConfigurationSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      required: true,
      unique: true,
      immutable: true,
      default: CLINIC_CONFIGURATION_KEY,
      enum: [CLINIC_CONFIGURATION_KEY],
    },
    profile: {
      type: clinicProfileSchema,
      default: () => ({}),
    },
    operatingHours: {
      type: operatingHoursSchema,
      default: () => ({}),
    },
    departments: {
      type: departmentsSchema,
      default: () => ({}),
    },
    appointmentSettings: {
      type: appointmentSettingsSchema,
      default: () => ({}),
    },
    notificationSettings: {
      type: notificationSettingsSchema,
      default: () => ({}),
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

clinicConfigurationSchema.pre("validate", function normalizeClinicConfiguration() {
  if (this.profile?.email) {
    this.profile.email = this.profile.email.toLowerCase().trim();
  }

  if (Array.isArray(this.operatingHours?.days)) {
    const uniqueDays = new Map();
    for (const day of this.operatingHours.days) {
      uniqueDays.set(Number(day.dayOfWeek), day);
    }
    this.operatingHours.days = CLINIC_WEEKDAY_VALUES.map(
      (dayOfWeek) => uniqueDays.get(dayOfWeek)
    ).filter(Boolean);

    if (this.operatingHours.days.length !== CLINIC_WEEKDAY_VALUES.length) {
      this.invalidate(
        "operatingHours.days",
        "Operating hours must define each day of the week exactly once."
      );
    }

    for (const day of this.operatingHours.days) {
      if (day.isOpen && day.openTime >= day.closeTime) {
        this.invalidate(
          "operatingHours.days",
          "Closing time must be later than opening time on open days."
        );
      }
    }
  }

  if (Array.isArray(this.departments?.disabledClinicalDepartments)) {
    this.departments.disabledClinicalDepartments = [
      ...new Set(this.departments.disabledClinicalDepartments),
    ];
  }

  if (Array.isArray(this.departments?.disabledOperationalDepartments)) {
    this.departments.disabledOperationalDepartments = [
      ...new Set(this.departments.disabledOperationalDepartments),
    ];
  }
});

const ClinicConfiguration = mongoose.model(
  "ClinicConfiguration",
  clinicConfigurationSchema
);

export default ClinicConfiguration;
