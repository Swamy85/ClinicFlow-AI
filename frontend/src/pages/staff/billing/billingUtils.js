export const INVOICE_STATUS_LABELS = {
  draft: "Draft",
  issued: "Issued",
  unpaid: "Unpaid",
  partially_paid: "Partially paid",
  paid: "Paid",
  overdue: "Overdue",
  cancelled: "Cancelled",
  refunded: "Refunded",
};

export const PAYMENT_STATUS_LABELS = {
  pending: "Pending",
  processing: "Processing",
  successful: "Successful",
  failed: "Failed",
  cancelled: "Cancelled",
  refunded: "Refunded",
  partially_refunded: "Partially refunded",
};

export const REFUND_STATUS_LABELS = {
  requested: "Requested",
  pending_approval: "Pending approval",
  approved: "Approved",
  rejected: "Rejected",
  processing: "Processing",
  completed: "Completed",
  failed: "Failed",
  cancelled: "Cancelled",
};

export const PAYMENT_METHOD_LABELS = {
  cash: "Cash",
  upi: "UPI",
  card: "Card",
  bank_transfer: "Bank transfer",
  other: "Other",
};

export const PAYMENT_METHOD_OPTIONS = Object.entries(PAYMENT_METHOD_LABELS).map(
  ([value, label]) => ({ value, label }),
);

export const labelFor = (map, value, fallback = "Unknown") =>
  map[value] || value || fallback;

export const formatMoney = (value, currency = "INR") => {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return "-";
  try {
    return new Intl.NumberFormat(undefined, {
      style: "currency",
      currency: currency || "INR",
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${currency || ""} ${amount.toFixed(2)}`.trim();
  }
};

export const formatDate = (value) => {
  if (!value) return "Not recorded";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Not recorded";
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(
    date,
  );
};

export const formatDateTime = (value) => {
  if (!value) return "Not recorded";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Not recorded";
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
};

export const personName = (person, fallback = "Patient") =>
  person?.name || person?.fullName || fallback;

export const doctorName = (doctor, fallback = "Doctor") => {
  const name = doctor?.name || doctor?.fullName;
  if (!name) return fallback;
  return /^dr\.?\s/i.test(name) ? name : `Dr. ${name}`;
};

export const toDateTimeLocal = (date = new Date()) => {
  const pad = (value) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
    date.getDate(),
  )}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
};

export const localInputToIso = (value) => {
  if (!value) return undefined;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return undefined;
  return parsed.toISOString();
};

export const getApiError = (error, fallback) =>
  error?.response?.data?.message ||
  error?.message ||
  fallback ||
  "Something went wrong. Please try again.";

export const getFieldErrors = (error) => {
  const errors = {};
  (error?.response?.data?.errors || []).forEach((item) => {
    if (!item?.field) return;
    errors[item.field.split(".")[0]] = item.message;
  });
  return errors;
};

export const invoiceTone = (status) => {
  if (status === "paid") return "completed";
  if (status === "partially_paid" || status === "issued") return "in-progress";
  if (status === "overdue") return "urgent";
  if (status === "cancelled" || status === "refunded") return "cancelled";
  if (status === "draft") return "neutral";
  return "pending";
};

export const paymentTone = (status) => {
  if (status === "successful") return "completed";
  if (status === "partially_refunded" || status === "processing") {
    return "in-progress";
  }
  if (status === "failed" || status === "cancelled") return "cancelled";
  if (status === "refunded") return "neutral";
  return "pending";
};

export const refundTone = (status) => {
  if (status === "completed" || status === "approved") return "completed";
  if (status === "processing") return "in-progress";
  if (status === "rejected" || status === "failed" || status === "cancelled") {
    return "cancelled";
  }
  return "pending";
};
