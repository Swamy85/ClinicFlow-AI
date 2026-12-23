export const STAFF_TASK_STATUS_LABELS = Object.freeze({
  pending: "Pending",
  in_progress: "In progress",
  completed: "Completed",
  cancelled: "Cancelled",
});

export const STAFF_TASK_PRIORITY_LABELS = Object.freeze({
  low: "Low",
  normal: "Normal",
  high: "High",
  urgent: "Urgent",
});

export const STAFF_ACTIVITY_CATEGORY_LABELS = Object.freeze({
  task: "Task",
  profile: "Profile",
});

export const formatStaffDate = (value) => {
  if (!value) return "Not scheduled";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Not scheduled";
  return new Intl.DateTimeFormat(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
};

export const formatStaffTime = (value) => {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat(undefined, {
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
};

export const formatStaffDateTime = (value) => {
  if (!value) return "Not available";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Not available";
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
};

export const formatStaffDay = (value) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat(undefined, {
    weekday: "short",
    day: "numeric",
    month: "short",
  }).format(date);
};

export const startOfLocalDay = (value = new Date()) => {
  const date = new Date(value);
  date.setHours(0, 0, 0, 0);
  return date;
};

export const addLocalDays = (value, days) => {
  const date = new Date(value);
  date.setDate(date.getDate() + days);
  return date;
};

export const startOfLocalWeek = (value = new Date()) => {
  const date = startOfLocalDay(value);
  const day = date.getDay();
  const daysFromMonday = (day + 6) % 7;
  return addLocalDays(date, -daysFromMonday);
};

export const localDayKey = (value) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
};

export const groupTasksByDay = (tasks = []) => {
  const groups = new Map();
  tasks.forEach((task) => {
    if (!task.dueAt) return;
    const key = localDayKey(task.dueAt);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(task);
  });
  return groups;
};

export const formatStaffStatus = (status) =>
  STAFF_TASK_STATUS_LABELS[status] || status;

export const formatStaffPriority = (priority) =>
  STAFF_TASK_PRIORITY_LABELS[priority] || priority;

export const formatActivityCategory = (category) =>
  STAFF_ACTIVITY_CATEGORY_LABELS[category] || category;
