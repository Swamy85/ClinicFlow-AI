
export const APPOINTMENT_STATUS = Object.freeze({
  PENDING: "pending",
  CONFIRMED: "confirmed",
  CANCELLED: "cancelled",
  COMPLETED: "completed",
  NO_SHOW: "no_show",
});

export const APPOINTMENT_TYPES = Object.freeze({
  IN_PERSON: "in_person",
  VIDEO: "video",
});

export const APPOINTMENT_DURATION_MINUTES = Object.freeze({
  DEFAULT: 30,
  MINIMUM: 15,
  MAXIMUM: 120,
});
