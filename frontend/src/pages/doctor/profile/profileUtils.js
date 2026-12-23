export const currentYear = new Date().getFullYear();
export const earliestYear = 1950;

export const normalizeText = (value) =>
  typeof value === "string" ? value.trim().replace(/\s+/g, " ") : "";

export const toQualificationDraft = (qualification) => ({
  id: qualification.id || null,
  degree: qualification.degree || "",
  institution: qualification.institution || "",
  year: qualification.year ? String(qualification.year) : "",
  description: qualification.description || "",
});

export const toExperienceDraft = (entry) => ({
  id: entry.id || null,
  institution: entry.institution || "",
  position: entry.position || "",
  startYear: entry.startYear ? String(entry.startYear) : "",
  endYear: entry.endYear ? String(entry.endYear) : "",
  isCurrent: Boolean(entry.isCurrent),
  description: entry.description || "",
});

export const emptyQualification = () => ({
  id: null,
  degree: "",
  institution: "",
  year: "",
  description: "",
});

export const emptyExperience = () => ({
  id: null,
  institution: "",
  position: "",
  startYear: "",
  endYear: "",
  isCurrent: false,
  description: "",
});

export const toQualificationPayload = (qualification) => ({
  ...(qualification.id ? { id: qualification.id } : {}),
  degree: normalizeText(qualification.degree),
  institution: normalizeText(qualification.institution),
  year: Number(qualification.year),
  description: normalizeText(qualification.description),
});

export const toExperiencePayload = (entry) => ({
  ...(entry.id ? { id: entry.id } : {}),
  institution: normalizeText(entry.institution),
  position: normalizeText(entry.position),
  startYear: Number(entry.startYear),
  endYear: entry.isCurrent ? null : Number(entry.endYear),
  isCurrent: Boolean(entry.isCurrent),
  description: normalizeText(entry.description),
});

export const toFeeDraft = (fee) => ({
  type: fee.type,
  label: fee.label || fee.type,
  currency: fee.currency || "INR",
  amount:
    fee.amount === null || fee.amount === undefined
      ? ""
      : String(fee.amount),
});

export const toFeePayload = (fee) => ({
  type: fee.type,
  amount: fee.amount === "" ? null : Number(fee.amount),
  currency: fee.currency || "INR",
});

export const isYearInRange = (value) => {
  const year = Number(value);
  return (
    Number.isInteger(year) &&
    year >= earliestYear &&
    year <= currentYear
  );
};

export const formatFee = (amount, currency = "INR") => {
  if (amount === null || amount === undefined) return "Not configured";
  if (amount === 0) return "Free";
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency,
    maximumFractionDigits: 2,
  }).format(amount);
};

export const formatDay = (dayOfWeek) =>
  ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][dayOfWeek] ||
  "Unknown day";

export const formatPeriods = (periods = []) =>
  periods.length
    ? periods.map(({ startTime, endTime }) => `${startTime}–${endTime}`).join(", ")
    : "None";

export const getSaveErrorMessage = (error) => {
  const issues = error.response?.data?.errors;

  if (Array.isArray(issues) && issues.length > 0) {
    const message = issues
      .map((issue) => issue.message)
      .filter(Boolean)
      .slice(0, 2)
      .join(" ");
    if (message) return message;
  }

  return (
    error.response?.data?.message ||
    "We couldn't save these details. Please try again."
  );
};
