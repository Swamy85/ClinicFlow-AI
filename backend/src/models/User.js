
import mongoose from "mongoose";

import {
  USER_ROLES,
  STAFF_DESIGNATIONS,
  ACCOUNT_STATUS,
} from "../constants/roles.js";
import { CONSULTATION_CURRENCY } from "../constants/doctorProfile.js";
import { APPOINTMENT_TYPES } from "../constants/appointment.js";
import { ADMIN_PERMISSION_VALUES } from "../constants/admin.js";
import { STAFF_PERMISSION_VALUES } from "../constants/permissions.js";
import {
  isValidPhoneNumber,
  normalizePhoneDigits,
} from "../utils/phone.js";

const normalizeContactValue = (value) =>
  typeof value === "string" ? value.trim().replace(/\s+/g, " ") : value;

const isValidEmergencyPhone = (value) => {
  if (typeof value !== "string" || !/^\+?[0-9().\-\s]+$/.test(value)) {
    return false;
  }

  const digits = value.replace(/\D/g, "");
  return digits.length >= 7 && digits.length <= 15;
};

const emergencyContactSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      set: normalizeContactValue,
      maxlength: 100,
    },
    relationship: {
      type: String,
      required: true,
      trim: true,
      set: normalizeContactValue,
      maxlength: 60,
    },
    phone: {
      type: String,
      required: true,
      trim: true,
      set: normalizeContactValue,
      maxlength: 25,
      validate: {
        validator: isValidEmergencyPhone,
        message: "Enter a valid phone number.",
      },
    },
  },
  { _id: false }
);

const profilePhotoSchema = new mongoose.Schema(
  {
    provider: { type: String, enum: ["cloudinary"], required: true },
    publicId: { type: String, required: true },
    secureUrl: { type: String, required: true },
    format: { type: String, enum: ["jpg", "png", "webp"], required: true },
    version: { type: Number, required: true },
  },
  { _id: false }
);

const qualificationSchema = new mongoose.Schema(
  {
    degree: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    institution: {
      type: String,
      required: true,
      trim: true,
      maxlength: 160,
    },
    year: {
      type: Number,
      required: true,
      min: 1950,
      validate: {
        validator: (value) => Number.isInteger(value) && value <= new Date().getFullYear(),
        message: "Qualification year cannot be in the future.",
      },
    },
    description: {
      type: String,
      trim: true,
      maxlength: 500,
      default: "",
    },
  }
);

const experienceSchema = new mongoose.Schema(
  {
    institution: {
      type: String,
      required: true,
      trim: true,
      maxlength: 160,
    },
    position: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    startYear: {
      type: Number,
      required: true,
      min: 1950,
      validate: {
        validator: (value) => Number.isInteger(value) && value <= new Date().getFullYear(),
        message: "Start year cannot be in the future.",
      },
    },
    endYear: {
      type: Number,
      default: null,
      validate: {
        validator: (value) => value === null
          || (Number.isInteger(value) && value <= new Date().getFullYear()),
        message: "End year cannot be in the future.",
      },
    },
    isCurrent: {
      type: Boolean,
      default: false,
    },
    description: {
      type: String,
      trim: true,
      maxlength: 500,
      default: "",
    },
  }
);

const consultationFeeSchema = new mongoose.Schema(
  {
    type: {
      type: String,
      enum: Object.values(APPOINTMENT_TYPES),
      required: true,
    },
    amount: {
      type: Number,
      default: null,
      min: 0,
      max: 1_000_000,
      validate: {
        validator: (value) => value === null
          || Math.abs(value * 100 - Math.round(value * 100)) < 1e-8,
        message: "Consultation fee can have at most two decimal places.",
      },
    },
    currency: {
      type: String,
      enum: [CONSULTATION_CURRENCY],
      default: CONSULTATION_CURRENCY,
    },
  },
  { _id: false }
);

const doctorProfileSchema = new mongoose.Schema(
  {
    designation: {
      type: String,
      trim: true,
      maxlength: 120,
      default: "",
    },
    biography: {
      type: String,
      trim: true,
      maxlength: 2_000,
      default: "",
    },
    department: {
      type: String,
      trim: true,
      maxlength: 120,
      default: "",
    },
    qualifications: {
      type: [qualificationSchema],
      default: [],
    },
    specialties: {
      primary: {
        type: String,
        trim: true,
        maxlength: 80,
        default: null,
      },
      additional: {
        type: [{ type: String, trim: true, maxlength: 80 }],
        default: [],
      },
    },
    experience: {
      type: [experienceSchema],
      default: [],
    },
    consultationFees: {
      type: [consultationFeeSchema],
      default: [],
    },
  },
  { _id: false }
);

const staffPermissionOverridesSchema = new mongoose.Schema(
  {
    granted: {
      type: [{ type: String, enum: STAFF_PERMISSION_VALUES }],
      default: [],
    },
    revoked: {
      type: [{ type: String, enum: STAFF_PERMISSION_VALUES }],
      default: [],
    },
  },
  { _id: false }
);

const userSchema = new mongoose.Schema(
  {
    fullName: {
      type: String,
      required: [true, "Full name is required"],
      trim: true,
      minlength: 2,
      maxlength: 100,
    },

    email: {
      type: String,
      required: [true, "Email is required"],
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: 254,
    },

    dateOfBirth: {
      type: Date,
      default: null,
      validate: {
        validator: (value) => !value || value <= new Date(),
        message: "Date of birth cannot be in the future.",
      },
    },

    phone: {
      type: String,
      trim: true,
      maxlength: 25,
      default: null,
      validate: {
        validator: (value) => value === null || value === "" || isValidPhoneNumber(value),
        message: "Enter a valid phone number.",
      },
    },

    phoneNormalized: {
      type: String,
      index: true,
      sparse: true,
      select: false,
    },

    address: {
      type: String,
      trim: true,
      maxlength: 500,
      default: "",
    },

    bloodGroup: {
      type: String,
      enum: ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-", null],
      default: null,
    },

    password: {
      type: String,
      required: [true, "Password is required"],
      select: false,
    },

    role: {
      type: String,
      enum: Object.values(USER_ROLES),
      required: true,
      default: USER_ROLES.PATIENT,
      immutable: true,
    },

    designation: {
      type: String,
      enum: [
        ...Object.values(STAFF_DESIGNATIONS),
        null,
      ],
      default: null,
    },

    status: {
      type: String,
      enum: Object.values(ACCOUNT_STATUS),
      default: ACCOUNT_STATUS.PENDING_VERIFICATION,
    },

    isEmailVerified: {
      type: Boolean,
      default: false,
    },

    emailVerifiedAt: {
      type: Date,
      default: null,
    },

    lastLoginAt: {
      type: Date,
      default: null,
    },

    emergencyContact: {
      type: emergencyContactSchema,
      default: undefined,
    },

    profilePhoto: {
      type: profilePhotoSchema,
      default: undefined,
    },

    // Administrator-only reporting permissions. Patient, doctor and staff
    // accounts never receive this field.
    adminPermissions: {
      type: [{ type: String, enum: ADMIN_PERMISSION_VALUES }],
      default: undefined,
    },

    // Staff-only per-account permission overrides. Designation permissions
    // remain the baseline; granted adds to it and revoked removes from it.
    staffPermissions: {
      type: staffPermissionOverridesSchema,
      default: undefined,
    },

    // Doctor-only professional profile. Doctor identity remains on the shared
    // User account; availability continues to live in DoctorAvailability.
    doctorProfile: {
      type: doctorProfileSchema,
      default: undefined,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);


userSchema.pre("validate", function () {
  if (this.email) {
    this.email = this.email.toLowerCase().trim();
  }

  if (typeof this.phone === "string") {
    this.phone = this.phone.trim();
  }

  if (this.phone) {
    this.phoneNormalized = normalizePhoneDigits(this.phone);
  } else {
    this.phone = null;
    this.phoneNormalized = undefined;
  }

  if (
    this.role === USER_ROLES.STAFF &&
    !this.designation
  ) {
    this.invalidate(
      "designation",
      "Staff designation is required"
    );
  }

  if (this.role !== USER_ROLES.STAFF) {
    this.designation = null;
  }

  if (this.role !== USER_ROLES.ADMIN) {
    this.adminPermissions = undefined;
  }

  if (this.role !== USER_ROLES.STAFF) {
    this.staffPermissions = undefined;
  } else if (this.staffPermissions) {
    const granted = Array.isArray(this.staffPermissions.granted)
      ? this.staffPermissions.granted
      : [];
    const revoked = Array.isArray(this.staffPermissions.revoked)
      ? this.staffPermissions.revoked
      : [];

    if (granted.length === 0 && revoked.length === 0) {
      this.staffPermissions = undefined;
    }
  }
});


const User = mongoose.model("User", userSchema);

export default User;
