
import mongoose from "mongoose";

const timeIntervalSchema = new mongoose.Schema(
  {
    startTime: {
      type: String,
      required: true,
      match: /^([01]\d|2[0-3]):[0-5]\d$/,
    },

    endTime: {
      type: String,
      required: true,
      match: /^([01]\d|2[0-3]):[0-5]\d$/,
    },
  },
  {
    _id: false,
  }
);

const weeklyScheduleSchema = new mongoose.Schema(
  {
    dayOfWeek: {
      type: Number,
      required: true,
      min: 0,
      max: 6,
    },

    isAvailable: {
      type: Boolean,
      default: true,
    },

    workingHours: {
      type: [timeIntervalSchema],
      default: [],
    },

    breaks: {
      type: [timeIntervalSchema],
      default: [],
    },
  },
  {
    _id: false,
  }
);

const dateOverrideSchema = new mongoose.Schema(
  {
    date: {
      type: String,
      required: true,
      match: /^\d{4}-\d{2}-\d{2}$/,
    },

    isAvailable: {
      type: Boolean,
      required: true,
    },

    workingHours: {
      type: [timeIntervalSchema],
      default: [],
    },

    breaks: {
      type: [timeIntervalSchema],
      default: [],
    },

    reason: {
      type: String,
      trim: true,
      maxlength: 200,
      default: "",
    },
  },
  {
    _id: false,
  }
);

const leaveSchema = new mongoose.Schema(
  {
    startDate: {
      type: String,
      required: true,
      match: /^\d{4}-\d{2}-\d{2}$/,
    },

    endDate: {
      type: String,
      required: true,
      match: /^\d{4}-\d{2}-\d{2}$/,
    },

    reason: {
      type: String,
      trim: true,
      maxlength: 300,
      default: "",
    },

    // Leave is self-managed in this application: there is no administrator
    // approval workflow. Active leave blocks new appointment slots; cancelling
    // preserves the record for the doctor's history.
    status: {
      type: String,
      enum: ["active", "cancelled"],
      default: "active",
    },

    cancelledAt: {
      type: Date,
      default: null,
    },
  },
  {
    _id: true,
    timestamps: true,
  }
);

const doctorAvailabilitySchema = new mongoose.Schema(
  {
    doctorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true,
      index: true,
    },

    timezone: {
      type: String,
      required: true,
      default: "Asia/Kolkata",
    },

    weeklySchedule: {
      type: [weeklyScheduleSchema],
      default: [],
    },

    dateOverrides: {
      type: [dateOverrideSchema],
      default: [],
    },

    // Full-day leave ranges in the doctor's configured timezone. Leave is a
    // hard unavailability block layered above weekly hours and date overrides.
    leaves: {
      type: [leaveSchema],
      default: [],
    },

    slotDurationMinutes: {
      type: Number,
      default: 30,
      min: 15,
      max: 120,
    },

    isAcceptingAppointments: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

const DoctorAvailability = mongoose.model(
  "DoctorAvailability",
  doctorAvailabilitySchema
);

export default DoctorAvailability;
