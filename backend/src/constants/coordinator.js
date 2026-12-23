import { STAFF_DESIGNATIONS } from "./roles.js";

// Clinic coordination operates only across the real operational departments
// represented by staff designations. There is no synthetic department model.
export const COORDINATOR_DEPARTMENTS = Object.freeze({
  RECEPTION: "reception",
  NURSING: "nursing",
  LABORATORY: "laboratory",
  BILLING: "billing",
  PHARMACY: "pharmacy",
});

export const COORDINATOR_DEPARTMENT_LABELS = Object.freeze({
  [COORDINATOR_DEPARTMENTS.RECEPTION]: "Reception",
  [COORDINATOR_DEPARTMENTS.NURSING]: "Nursing",
  [COORDINATOR_DEPARTMENTS.LABORATORY]: "Laboratory",
  [COORDINATOR_DEPARTMENTS.BILLING]: "Billing",
  [COORDINATOR_DEPARTMENTS.PHARMACY]: "Pharmacy",
});

export const COORDINATOR_DEPARTMENT_DESIGNATIONS = Object.freeze({
  [COORDINATOR_DEPARTMENTS.RECEPTION]: Object.freeze([
    STAFF_DESIGNATIONS.RECEPTIONIST,
  ]),
  [COORDINATOR_DEPARTMENTS.NURSING]: Object.freeze([
    STAFF_DESIGNATIONS.NURSE,
  ]),
  [COORDINATOR_DEPARTMENTS.LABORATORY]: Object.freeze([
    STAFF_DESIGNATIONS.LAB_TECHNICIAN,
    STAFF_DESIGNATIONS.LAB_SUPERVISOR,
  ]),
  [COORDINATOR_DEPARTMENTS.BILLING]: Object.freeze([
    STAFF_DESIGNATIONS.BILLING_EXECUTIVE,
  ]),
  [COORDINATOR_DEPARTMENTS.PHARMACY]: Object.freeze([
    STAFF_DESIGNATIONS.PHARMACIST,
  ]),
});

export const COORDINATOR_ASSIGNABLE_DESIGNATIONS = Object.freeze(
  Object.values(COORDINATOR_DEPARTMENT_DESIGNATIONS).flat()
);

export const COORDINATOR_TASK_CATEGORIES = Object.freeze({
  APPOINTMENT_FLOW: "appointment_flow",
  DEPARTMENT_COORDINATION: "department_coordination",
  STAFFING: "staffing",
  PATIENT_EXPERIENCE: "patient_experience",
  COMPLIANCE: "compliance",
  OTHER: "other",
});

export const COORDINATOR_TASK_CATEGORY_LABELS = Object.freeze({
  [COORDINATOR_TASK_CATEGORIES.APPOINTMENT_FLOW]: "Appointment flow",
  [COORDINATOR_TASK_CATEGORIES.DEPARTMENT_COORDINATION]:
    "Department coordination",
  [COORDINATOR_TASK_CATEGORIES.STAFFING]: "Staffing",
  [COORDINATOR_TASK_CATEGORIES.PATIENT_EXPERIENCE]: "Patient experience",
  [COORDINATOR_TASK_CATEGORIES.COMPLIANCE]: "Compliance",
  [COORDINATOR_TASK_CATEGORIES.OTHER]: "Other",
});

export const COORDINATOR_REPORT_TYPES = Object.freeze({
  APPOINTMENT_FLOW: "appointment_flow",
  TASK_COMPLETION: "task_completion",
  DEPARTMENT_WORKLOAD: "department_workload",
});

export const COORDINATOR_LIMITS = Object.freeze({
  DEFAULT_LIST_LIMIT: 20,
  MAX_LIST_LIMIT: 50,
  DEFAULT_DIRECTORY_LIMIT: 20,
  MAX_DIRECTORY_LIMIT: 50,
  DEFAULT_APPOINTMENT_LIMIT: 20,
  MAX_APPOINTMENT_LIMIT: 50,
  MAX_SEARCH_LENGTH: 100,
  MAX_RANGE_DAYS: 31,
  DEFAULT_REPORT_DAYS: 7,
  MAX_TASK_HISTORY: 50,
  MAX_DASHBOARD_APPOINTMENTS: 6,
  MAX_DASHBOARD_ACTIVITY: 5,
});

export const getDepartmentForDesignation = (designation) => {
  for (const [department, designations] of Object.entries(
    COORDINATOR_DEPARTMENT_DESIGNATIONS
  )) {
    if (designations.includes(designation)) return department;
  }
  return null;
};

export const getCoordinatorDepartmentLabel = (department) =>
  COORDINATOR_DEPARTMENT_LABELS[department] || "Unassigned";
