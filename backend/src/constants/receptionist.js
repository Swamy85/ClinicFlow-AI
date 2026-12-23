export const QUEUE_STATUS = Object.freeze({
  WAITING: "waiting",
  CALLED: "called",
  IN_CONSULTATION: "in_consultation",
  COMPLETED: "completed",
  REMOVED: "removed",
});

export const ACTIVE_QUEUE_STATUSES = Object.freeze([
  QUEUE_STATUS.WAITING,
  QUEUE_STATUS.CALLED,
  QUEUE_STATUS.IN_CONSULTATION,
]);

// Receptionists may move a waiting patient to called, recall a called patient,
// or remove a patient who has left. Clinical completion is never theirs.
export const RECEPTIONIST_QUEUE_TRANSITIONS = Object.freeze({
  [QUEUE_STATUS.WAITING]: [QUEUE_STATUS.CALLED, QUEUE_STATUS.REMOVED],
  [QUEUE_STATUS.CALLED]: [QUEUE_STATUS.WAITING, QUEUE_STATUS.REMOVED],
});

export const QUEUE_LIMITS = Object.freeze({
  DEFAULT_LIST_LIMIT: 20,
  MAX_LIST_LIMIT: 50,
});

export const RECEPTIONIST_PATIENT_LIMITS = Object.freeze({
  DEFAULT_LIST_LIMIT: 10,
  MAX_LIST_LIMIT: 25,
});

export const RECEPTIONIST_APPOINTMENT_LIMITS = Object.freeze({
  DEFAULT_LIST_LIMIT: 20,
  MAX_LIST_LIMIT: 50,
});

export const RECEPTIONIST_APPOINTMENT_VIEWS = Object.freeze([
  "today",
  "upcoming",
  "checked_in",
  "waiting",
  "completed",
]);

export const COMMUNICATION_CHANNELS = Object.freeze({
  IN_APP: "in_app",
  EMAIL: "email",
  SMS: "sms",
});

export const COMMUNICATION_DELIVERY_STATUS = Object.freeze({
  QUEUED: "queued",
  SENT: "sent",
  FAILED: "failed",
});

export const COMMUNICATION_CATEGORIES = Object.freeze({
  APPOINTMENT_CONFIRMATION: "appointment_confirmation",
  APPOINTMENT_REMINDER: "appointment_reminder",
  APPOINTMENT_RESCHEDULED: "appointment_rescheduled",
  CHECK_IN_CONFIRMATION: "check_in_confirmation",
  GENERAL_ADMINISTRATIVE: "general_administrative",
});

export const COMMUNICATION_TEMPLATES = Object.freeze({
  [COMMUNICATION_CATEGORIES.APPOINTMENT_CONFIRMATION]: {
    label: "Appointment confirmation",
    subject: "Appointment confirmation",
    requiresAppointment: true,
    channels: [
      COMMUNICATION_CHANNELS.IN_APP,
      COMMUNICATION_CHANNELS.EMAIL,
    ],
    buildMessage: ({ doctorName, date, time }) =>
      `Your appointment with Dr. ${doctorName} on ${date} at ${time} is confirmed.`,
  },
  [COMMUNICATION_CATEGORIES.APPOINTMENT_REMINDER]: {
    label: "Appointment reminder",
    subject: "Appointment reminder",
    requiresAppointment: true,
    channels: [
      COMMUNICATION_CHANNELS.IN_APP,
      COMMUNICATION_CHANNELS.EMAIL,
    ],
    buildMessage: ({ doctorName, date, time }) =>
      `This is a reminder of your appointment with Dr. ${doctorName} on ${date} at ${time}.`,
  },
  [COMMUNICATION_CATEGORIES.APPOINTMENT_RESCHEDULED]: {
    label: "Reschedule notice",
    subject: "Appointment rescheduled",
    requiresAppointment: true,
    channels: [
      COMMUNICATION_CHANNELS.IN_APP,
      COMMUNICATION_CHANNELS.EMAIL,
    ],
    buildMessage: ({ doctorName, date, time }) =>
      `Your appointment with Dr. ${doctorName} has been moved to ${date} at ${time}.`,
  },
  [COMMUNICATION_CATEGORIES.CHECK_IN_CONFIRMATION]: {
    label: "Check-in confirmation",
    subject: "You are checked in",
    requiresAppointment: true,
    channels: [
      COMMUNICATION_CHANNELS.IN_APP,
      COMMUNICATION_CHANNELS.EMAIL,
    ],
    buildMessage: ({ doctorName, date, time }) =>
      `You are checked in for your appointment with Dr. ${doctorName} on ${date} at ${time}. Please wait to be called.`,
  },
  [COMMUNICATION_CATEGORIES.GENERAL_ADMINISTRATIVE]: {
    label: "General administrative update",
    subject: "Administrative update",
    requiresAppointment: false,
    channels: [
      COMMUNICATION_CHANNELS.IN_APP,
      COMMUNICATION_CHANNELS.EMAIL,
    ],
    buildMessage: () =>
      "This is an administrative update from ClinicFlow AI. Please contact reception if you need assistance.",
  },
});

export const COMMUNICATION_LIMITS = Object.freeze({
  DEFAULT_HISTORY_LIMIT: 20,
  MAX_HISTORY_LIMIT: 50,
});
