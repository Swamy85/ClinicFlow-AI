export const DEPARTMENT_LABELS = {
  reception: "Reception",
  nursing: "Nursing",
  laboratory: "Laboratory",
  billing: "Billing",
  pharmacy: "Pharmacy",
};

export const DEPARTMENT_OPTIONS = [
  { value: "reception", label: "Reception" },
  { value: "nursing", label: "Nursing" },
  { value: "laboratory", label: "Laboratory" },
  { value: "billing", label: "Billing" },
  { value: "pharmacy", label: "Pharmacy" },
];

export const TASK_CATEGORY_LABELS = {
  appointment_flow: "Appointment flow",
  department_coordination: "Department coordination",
  staffing: "Staffing",
  patient_experience: "Patient experience",
  compliance: "Compliance",
  other: "Other",
};

export const TASK_CATEGORY_OPTIONS = Object.entries(TASK_CATEGORY_LABELS).map(
  ([value, label]) => ({ value, label }),
);

export const TASK_STATUS_LABELS = {
  pending: "Pending",
  in_progress: "In progress",
  completed: "Completed",
  cancelled: "Cancelled",
};

export const TASK_STATUS_OPTIONS = Object.entries(TASK_STATUS_LABELS).map(
  ([value, label]) => ({ value, label }),
);

export const PRIORITY_LABELS = {
  low: "Low",
  normal: "Normal",
  high: "High",
  urgent: "Urgent",
};

export const PRIORITY_OPTIONS = Object.entries(PRIORITY_LABELS).map(
  ([value, label]) => ({ value, label }),
);

export const APPOINTMENT_STATUS_LABELS = {
  pending: "Pending",
  confirmed: "Confirmed",
  cancelled: "Cancelled",
  completed: "Completed",
  no_show: "No show",
};

export const APPOINTMENT_TYPE_LABELS = {
  in_person: "In person",
  video: "Video",
};

export const QUEUE_STATUS_LABELS = {
  waiting: "Waiting",
  called: "Called",
  in_consultation: "In consultation",
  completed: "Completed",
  removed: "Removed",
};

export const STAFF_STATUS_LABELS = {
  active: "Active",
  inactive: "Inactive",
  suspended: "Suspended",
  pending_verification: "Pending verification",
};

export const DESIGNATION_LABELS = {
  receptionist: "Receptionist",
  nurse: "Nurse",
  lab_technician: "Lab Technician",
  lab_supervisor: "Lab Supervisor",
  billing_executive: "Billing Executive",
  pharmacist: "Pharmacist",
  clinic_coordinator: "Clinic Coordinator",
};

export const REPORT_TYPE_LABELS = {
  appointment_flow: "Appointment flow",
  task_completion: "Task completion",
  department_workload: "Department workload",
};

export const REPORT_TYPE_OPTIONS = Object.entries(REPORT_TYPE_LABELS).map(
  ([value, label]) => ({ value, label }),
);

export const labelFor = (map, value, fallback = "Unknown") =>
  map[value] || value || fallback;

export const departmentLabel = (value) =>
  labelFor(DEPARTMENT_LABELS, value, "Unassigned");

export const designationLabel = (value) =>
  labelFor(DESIGNATION_LABELS, value, "Staff");

export const personName = (person, fallback) =>
  person?.fullName || person?.name || person?.designationLabel || fallback;

export const formatDate = (value) => {
  if (!value) return "Not recorded";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "Not recorded";
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(
    date,
  );
};

export const formatDateOnly = (value) => {
  if (!value) return "Not recorded";
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return "Not recorded";
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(
    date,
  );
};

export const formatTime = (value) => {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat(undefined, {
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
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

export const isOverdue = (task) =>
  Boolean(task?.dueAt) &&
  ["pending", "in_progress"].includes(task?.status) &&
  new Date(task.dueAt).getTime() < Date.now();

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

export const taskTone = (status) => {
  if (status === "completed") return "completed";
  if (status === "in_progress") return "in-progress";
  if (status === "cancelled") return "cancelled";
  return "pending";
};

export const priorityTone = (priority) =>
  ["low", "normal", "high", "urgent"].includes(priority) ? priority : "neutral";

export const appointmentTone = (status) => {
  if (status === "completed") return "completed";
  if (status === "confirmed") return "in-progress";
  if (status === "cancelled") return "cancelled";
  if (status === "no_show") return "high";
  return "pending";
};

export const queueTone = (status) => {
  if (status === "completed") return "completed";
  if (status === "called" || status === "in_consultation") return "in-progress";
  if (status === "removed") return "cancelled";
  return "pending";
};

export const staffStatusTone = (status) => {
  if (status === "active") return "completed";
  if (status === "suspended") return "cancelled";
  if (status === "pending_verification") return "pending";
  return "neutral";
};

export const transitionLabel = (status) => {
  if (status === "in_progress") return "Start task";
  if (status === "pending") return "Reopen task";
  if (status === "completed") return "Mark complete";
  if (status === "cancelled") return "Cancel task";
  return "Update status";
};

const pad = (value) => String(value).padStart(2, "0");

export const toDateInput = (date = new Date()) =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

export const todayDateInput = () => toDateInput(new Date());

export const addDaysToDateInput = (value, days) => {
  const date = value ? new Date(`${value}T00:00:00`) : new Date();
  if (Number.isNaN(date.getTime())) return todayDateInput();
  date.setDate(date.getDate() + days);
  return toDateInput(date);
};

export const defaultReportRange = (days = 7) => {
  const to = todayDateInput();
  return { from: addDaysToDateInput(to, -(days - 1)), to };
};

export const dateInputToIso = (value) => {
  if (!value) return undefined;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return undefined;
  return parsed.toISOString();
};

export const formatRange = (range) => {
  if (!range?.from || !range?.to) return "Selected range";
  return `${formatDateOnly(range.from)} – ${formatDateOnly(range.to)}`;
};
