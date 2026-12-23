export const LAB_ORDER_STATUS_LABELS = {
  pending: "Pending",
  processing: "Processing",
  completed: "Completed",
  cancelled: "Cancelled",
};

export const LAB_PRIORITY_LABELS = {
  routine: "Routine",
  urgent: "Urgent",
  stat: "STAT",
};

export const LAB_SAMPLE_STATUS_LABELS = {
  awaiting_collection: "Awaiting collection",
  collected: "Collected",
  received: "Received",
  processing: "Processing",
  processed: "Processed",
  rejected: "Rejected",
  recollection_required: "Recollection required",
};

export const LAB_RESULT_STATUS_LABELS = {
  draft: "Draft",
  submitted: "Awaiting verification",
  approved: "Approved",
  rejected: "Rejected",
};

export const LAB_REPORT_STATUS_LABELS = {
  pending: "Pending release",
  available: "Released",
  withheld: "Withheld",
};

export const LAB_VERIFICATION_LABELS = {
  pending: "Awaiting verification",
  approved: "Verified",
  rejected: "Rejected",
};

export const LAB_SAMPLE_TYPE_LABELS = {
  blood: "Blood",
  urine: "Urine",
  stool: "Stool",
  sputum: "Sputum",
  swab: "Swab",
  tissue: "Tissue",
  csf: "CSF",
  other: "Other",
};

export const LAB_RESULT_TYPE_LABELS = {
  numeric: "Numeric",
  text: "Text",
  qualitative: "Qualitative",
};

export const labelFor = (map, value, fallback = "Unknown") =>
  map[value] || value || fallback;

export const formatDateTime = (value) => {
  if (!value) return "Not recorded";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Not recorded";
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
};

export const formatDate = (value) => {
  if (!value) return "Not recorded";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Not recorded";
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
  }).format(date);
};

export const formatTime = (value) => {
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

// Convert a datetime-local value into an ISO timestamp with an explicit offset
// so the backend receives an unambiguous, offset-aware date.
export const localInputToIso = (value) => {
  if (!value) return undefined;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return undefined;
  return parsed.toISOString();
};

export const isPositiveInteger = (value) =>
  typeof value === "number" && Number.isInteger(value) && value > 1;

export const getApiError = (error, fallback) =>
  error?.response?.data?.message || fallback;

export const getFieldErrors = (error) => {
  const errors = {};
  const items = error?.response?.data?.errors || [];
  items.forEach((item) => {
    if (!item?.field) return;
    errors[item.field.split(".")[0]] = item.message;
  });
  return errors;
};

// Return the current version of each test's sample/result/report data.
export const latestSampleForTest = (test) => {
  const samples = test?.sampleHistory || [];
  return samples.find((sample) => sample.isCurrent) || samples.at(-1) || null;
};

export const currentResultForTest = (test) => {
  const results = test?.resultHistory || [];
  return results.find((result) => result.isCurrent) || results.at(-1) || null;
};

export const latestReportForTest = (test) => {
  const reports = test?.reports || [];
  return reports[0] || null;
};
