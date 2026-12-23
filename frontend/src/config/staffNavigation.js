import {
  Activity,
  Banknote,
  BarChart3,
  Bell,
  Building2,
  CalendarCheck,
  CalendarClock,
  CalendarDays,
  ClipboardCheck,
  ClipboardList,
  CreditCard,
  FileText,
  FlaskConical,
  HeartPulse,
  History,
  LayoutDashboard,
  ListChecks,
  ListOrdered,
  MessageSquare,
  NotebookPen,
  PackageSearch,
  Pill,
  Receipt,
  RotateCcw,
  Search,
  TriangleAlert,
  UserPlus,
  UserRound,
  UsersRound,
} from "lucide-react";

export const STAFF_PERMISSION_KEYS = Object.freeze({
  RECEPTION_ACCESS: "reception:access",
  APPOINTMENT_VIEW: "appointment:view",
  APPOINTMENT_CREATE: "appointment:create",
  APPOINTMENT_UPDATE: "appointment:update",
  APPOINTMENT_CHECK_IN: "appointment:check-in",
  PATIENT_BASIC_VIEW: "patient:basic:view",
  PATIENT_REGISTER: "patient:register",
  PATIENT_COMMUNICATE: "patient:communicate",
  QUEUE_VIEW: "queue:view",
  QUEUE_MANAGE: "queue:manage",
  NURSING_VIEW: "nursing:view",
  VITALS_RECORD: "nursing:vitals:record",
  LAB_ORDER_VIEW: "lab:order:view",
  LAB_SAMPLE_UPDATE: "lab:sample:update",
  LAB_RESULT_RECORD: "lab:result:record",
  LAB_RESULT_VERIFY: "lab:result:verify",
  BILLING_VIEW: "billing:view",
  BILLING_CREATE: "billing:create",
  PAYMENT_RECORD: "billing:payment:record",
  BILLING_REFUND_REQUEST: "billing:refund:request",
  BILLING_REFUND_APPROVE: "billing:refund:approve",
  BILLING_REFUND_PROCESS: "billing:refund:process",
  PHARMACY_VIEW: "pharmacy:view",
  MEDICATION_DISPENSE: "pharmacy:medication:dispense",
  PHARMACY_STOCK_RECEIVE: "pharmacy:stock:receive",
  PHARMACY_STOCK_ADJUST: "pharmacy:stock:adjust",
  PHARMACY_BATCH_MANAGE: "pharmacy:batch:manage",
  PHARMACY_THRESHOLD_MANAGE: "pharmacy:threshold:manage",
  STAFF_VIEW: "staff:view",
  CLINIC_REPORT_VIEW: "clinic:report:view",
  COORDINATOR_ACCESS: "coordinator:access",
  COORDINATOR_DASHBOARD_VIEW: "coordinator:dashboard:view",
  COORDINATOR_STAFF_VIEW: "coordinator:staff:view",
  COORDINATOR_TASK_VIEW: "coordinator:task:view",
  COORDINATOR_TASK_ASSIGN: "coordinator:task:assign",
  COORDINATOR_TASK_REASSIGN: "coordinator:task:reassign",
  COORDINATOR_TASK_STATUS_UPDATE: "coordinator:task:status:update",
  COORDINATOR_DEPARTMENT_VIEW: "coordinator:department:view",
  COORDINATOR_APPOINTMENT_FLOW_VIEW: "coordinator:appointment-flow:view",
  COORDINATOR_REPORT_VIEW: "coordinator:report:view",
});

// Shared sections are available to every authenticated staff member.
export const STAFF_SHARED_NAVIGATION = Object.freeze([
  {
    id: "dashboard",
    label: "Dashboard",
    path: "/staff/dashboard",
    Icon: LayoutDashboard,
  },
  {
    id: "tasks",
    label: "My Tasks",
    path: "/staff/tasks",
    Icon: ListChecks,
  },
  {
    id: "schedule",
    label: "My Schedule",
    path: "/staff/schedule",
    Icon: CalendarDays,
  },
  {
    id: "activity",
    label: "Activity History",
    path: "/staff/activity",
    Icon: History,
  },
  {
    id: "notifications",
    label: "Notifications",
    path: "/staff/notifications",
    Icon: Bell,
  },
  {
    id: "profile",
    label: "My Profile",
    path: "/staff/profile",
    Icon: UserRound,
  },
]);

// Designation-specific tools are permission-gated. Their detailed routes are
// intentionally deferred to later roadmap sections.
export const STAFF_ROLE_NAVIGATION = Object.freeze([
  {
    id: "appointments",
    label: "Appointments",
    permission: STAFF_PERMISSION_KEYS.APPOINTMENT_VIEW,
    Icon: CalendarDays,
  },
  {
    id: "patient-registration",
    label: "Patient Registration",
    permission: STAFF_PERMISSION_KEYS.PATIENT_REGISTER,
    Icon: UserPlus,
  },
  {
    id: "nursing-queue",
    label: "Nursing Queue",
    permission: STAFF_PERMISSION_KEYS.NURSING_VIEW,
    Icon: HeartPulse,
  },
  {
    id: "vitals",
    label: "Record Vitals",
    permission: STAFF_PERMISSION_KEYS.VITALS_RECORD,
    Icon: Activity,
  },
  {
    id: "lab-orders",
    label: "Lab Orders",
    permission: STAFF_PERMISSION_KEYS.LAB_ORDER_VIEW,
    Icon: FlaskConical,
  },
  {
    id: "lab-samples",
    label: "Sample Tracking",
    permission: STAFF_PERMISSION_KEYS.LAB_SAMPLE_UPDATE,
    Icon: ClipboardList,
  },
  {
    id: "lab-results",
    label: "Lab Results",
    permission: STAFF_PERMISSION_KEYS.LAB_RESULT_RECORD,
    Icon: ClipboardList,
  },
  {
    id: "billing",
    label: "Billing",
    permission: STAFF_PERMISSION_KEYS.BILLING_VIEW,
    Icon: Receipt,
  },
  {
    id: "payments",
    label: "Record Payments",
    permission: STAFF_PERMISSION_KEYS.PAYMENT_RECORD,
    Icon: Receipt,
  },
  {
    id: "pharmacy",
    label: "Pharmacy Queue",
    permission: STAFF_PERMISSION_KEYS.PHARMACY_VIEW,
    Icon: Pill,
  },
  {
    id: "dispensing",
    label: "Medication Dispensing",
    permission: STAFF_PERMISSION_KEYS.MEDICATION_DISPENSE,
    Icon: Pill,
  },
  {
    id: "staff-directory",
    label: "Staff Directory",
    permission: STAFF_PERMISSION_KEYS.STAFF_VIEW,
    Icon: UsersRound,
  },
  {
    id: "clinic-reports",
    label: "Clinic Reports",
    permission: STAFF_PERMISSION_KEYS.CLINIC_REPORT_VIEW,
    Icon: BarChart3,
  },
]);

export const getStaffRoleNavigation = (permissions = []) =>
  STAFF_ROLE_NAVIGATION.filter((item) =>
    permissions.includes(item.permission)
  );

export const STAFF_RECEPTIONIST_NAVIGATION = Object.freeze([
  {
    id: "receptionist-dashboard",
    label: "Front Desk",
    path: "/staff/receptionist/dashboard",
    permission: STAFF_PERMISSION_KEYS.RECEPTION_ACCESS,
    Icon: LayoutDashboard,
  },
  {
    id: "patient-registration",
    label: "Register Patient",
    path: "/staff/receptionist/patients/new",
    permission: STAFF_PERMISSION_KEYS.PATIENT_REGISTER,
    Icon: UserPlus,
  },
  {
    id: "patient-lookup",
    label: "Patient Lookup",
    path: "/staff/receptionist/patients",
    permission: STAFF_PERMISSION_KEYS.PATIENT_BASIC_VIEW,
    Icon: Search,
  },
  {
    id: "receptionist-booking",
    label: "Book Appointment",
    path: "/staff/receptionist/appointments/new",
    permission: STAFF_PERMISSION_KEYS.APPOINTMENT_CREATE,
    Icon: CalendarCheck,
  },
  {
    id: "receptionist-check-in",
    label: "Check-in",
    path: "/staff/receptionist/check-in",
    permission: STAFF_PERMISSION_KEYS.APPOINTMENT_CHECK_IN,
    Icon: CalendarClock,
  },
  {
    id: "receptionist-queue",
    label: "Waiting Queue",
    path: "/staff/receptionist/queue",
    permission: STAFF_PERMISSION_KEYS.QUEUE_VIEW,
    Icon: ListOrdered,
  },
  {
    id: "receptionist-reschedule",
    label: "Reschedule",
    path: "/staff/receptionist/reschedule",
    permission: STAFF_PERMISSION_KEYS.APPOINTMENT_UPDATE,
    Icon: CalendarDays,
  },
  {
    id: "receptionist-communication",
    label: "Patient Messages",
    path: "/staff/receptionist/communication",
    permission: STAFF_PERMISSION_KEYS.PATIENT_COMMUNICATE,
    Icon: MessageSquare,
  },
]);

export const getReceptionistNavigation = (permissions = []) =>
  STAFF_RECEPTIONIST_NAVIGATION.filter((item) =>
    permissions.includes(item.permission)
  );

export const STAFF_NURSE_NAVIGATION = Object.freeze([
  {
    id: "nurse-dashboard",
    label: "Nursing Overview",
    path: "/staff/nurse/dashboard",
    permission: STAFF_PERMISSION_KEYS.NURSING_VIEW,
    Icon: LayoutDashboard,
  },
  {
    id: "nurse-check-in",
    label: "Nursing Check-in",
    path: "/staff/nurse/check-in",
    permission: STAFF_PERMISSION_KEYS.NURSING_VIEW,
    Icon: ClipboardCheck,
  },
  {
    id: "nurse-patients",
    label: "Assigned Patients",
    path: "/staff/nurse/patients",
    permission: STAFF_PERMISSION_KEYS.NURSING_VIEW,
    Icon: HeartPulse,
  },
  {
    id: "nurse-vitals",
    label: "Record Vitals",
    path: "/staff/nurse/vitals",
    permission: STAFF_PERMISSION_KEYS.VITALS_RECORD,
    Icon: Activity,
  },
  {
    id: "nurse-notes",
    label: "Nursing Notes",
    path: "/staff/nurse/notes",
    permission: STAFF_PERMISSION_KEYS.VITALS_RECORD,
    Icon: NotebookPen,
  },
]);

export const getNurseNavigation = (permissions = []) =>
  STAFF_NURSE_NAVIGATION.filter((item) =>
    permissions.includes(item.permission)
  );

export const STAFF_LAB_NAVIGATION = Object.freeze([
  {
    id: "lab-dashboard",
    label: "Laboratory Overview",
    path: "/staff/lab/dashboard",
    permission: STAFF_PERMISSION_KEYS.LAB_ORDER_VIEW,
    Icon: LayoutDashboard,
  },
  {
    id: "lab-orders",
    label: "Lab Orders",
    path: "/staff/lab/orders",
    permission: STAFF_PERMISSION_KEYS.LAB_ORDER_VIEW,
    Icon: FlaskConical,
  },
  {
    id: "lab-samples",
    label: "Sample Tracking",
    path: "/staff/lab/samples",
    permission: STAFF_PERMISSION_KEYS.LAB_SAMPLE_UPDATE,
    Icon: ClipboardList,
  },
  {
    id: "lab-processing",
    label: "Test Processing",
    path: "/staff/lab/processing",
    permission: STAFF_PERMISSION_KEYS.LAB_SAMPLE_UPDATE,
    Icon: Activity,
  },
  {
    id: "lab-results",
    label: "Result Entry",
    path: "/staff/lab/results",
    permission: STAFF_PERMISSION_KEYS.LAB_RESULT_RECORD,
    Icon: ClipboardList,
  },
  {
    id: "lab-verification",
    label: "Verification",
    path: "/staff/lab/verification",
    permission: STAFF_PERMISSION_KEYS.LAB_RESULT_VERIFY,
    Icon: ClipboardCheck,
  },
]);

export const getLabNavigation = (permissions = []) =>
  STAFF_LAB_NAVIGATION.filter((item) =>
    permissions.includes(item.permission)
  );

export const STAFF_BILLING_NAVIGATION = Object.freeze([
  {
    id: "billing-dashboard",
    label: "Billing Overview",
    path: "/staff/billing/dashboard",
    permission: STAFF_PERMISSION_KEYS.BILLING_VIEW,
    Icon: LayoutDashboard,
  },
  {
    id: "billing-invoices",
    label: "Invoices",
    path: "/staff/billing/invoices",
    permission: STAFF_PERMISSION_KEYS.BILLING_VIEW,
    Icon: FileText,
  },
  {
    id: "billing-consultations",
    label: "Consultation Charges",
    path: "/staff/billing/consultations",
    permission: STAFF_PERMISSION_KEYS.BILLING_VIEW,
    Icon: Receipt,
  },
  {
    id: "billing-lab-charges",
    label: "Laboratory Charges",
    path: "/staff/billing/lab-charges",
    permission: STAFF_PERMISSION_KEYS.BILLING_VIEW,
    Icon: FlaskConical,
  },
  {
    id: "billing-payments",
    label: "Payments",
    path: "/staff/billing/payments",
    permission: STAFF_PERMISSION_KEYS.BILLING_VIEW,
    Icon: CreditCard,
  },
  {
    id: "billing-refunds",
    label: "Refunds",
    path: "/staff/billing/refunds",
    permission: STAFF_PERMISSION_KEYS.BILLING_VIEW,
    Icon: RotateCcw,
  },
  {
    id: "billing-outstanding",
    label: "Outstanding Payments",
    path: "/staff/billing/outstanding",
    permission: STAFF_PERMISSION_KEYS.BILLING_VIEW,
    Icon: Banknote,
  },
]);

export const getBillingNavigation = (permissions = []) =>
  STAFF_BILLING_NAVIGATION.filter((item) =>
    permissions.includes(item.permission)
  );

export const STAFF_PHARMACY_NAVIGATION = Object.freeze([
  {
    id: "pharmacy-dashboard",
    label: "Pharmacy Overview",
    path: "/staff/pharmacy/dashboard",
    permission: STAFF_PERMISSION_KEYS.PHARMACY_VIEW,
    Icon: LayoutDashboard,
  },
  {
    id: "pharmacy-prescriptions",
    label: "Prescription Queue",
    path: "/staff/pharmacy/prescriptions",
    permission: STAFF_PERMISSION_KEYS.PHARMACY_VIEW,
    Icon: ClipboardList,
  },
  {
    id: "pharmacy-inventory",
    label: "Medicine Inventory",
    path: "/staff/pharmacy/inventory",
    permission: STAFF_PERMISSION_KEYS.PHARMACY_VIEW,
    Icon: PackageSearch,
  },
  {
    id: "pharmacy-batches",
    label: "Batches & Expiry",
    path: "/staff/pharmacy/batches",
    permission: STAFF_PERMISSION_KEYS.PHARMACY_VIEW,
    Icon: CalendarClock,
  },
  {
    id: "pharmacy-stock",
    label: "Stock Ledger",
    path: "/staff/pharmacy/stock",
    permission: STAFF_PERMISSION_KEYS.PHARMACY_VIEW,
    Icon: History,
  },
  {
    id: "pharmacy-dispensings",
    label: "Dispensing History",
    path: "/staff/pharmacy/dispensings",
    permission: STAFF_PERMISSION_KEYS.PHARMACY_VIEW,
    Icon: Pill,
  },
  {
    id: "pharmacy-alerts",
    label: "Stock Alerts",
    path: "/staff/pharmacy/alerts",
    permission: STAFF_PERMISSION_KEYS.PHARMACY_VIEW,
    Icon: TriangleAlert,
  },
]);

export const getPharmacyNavigation = (permissions = []) =>
  STAFF_PHARMACY_NAVIGATION.filter((item) =>
    permissions.includes(item.permission)
  );

export const STAFF_COORDINATOR_NAVIGATION = Object.freeze([
  {
    id: "coordinator-dashboard",
    label: "Coordination Overview",
    path: "/staff/coordinator/dashboard",
    permission: STAFF_PERMISSION_KEYS.COORDINATOR_DASHBOARD_VIEW,
    Icon: LayoutDashboard,
  },
  {
    id: "coordinator-staff",
    label: "Staff Directory",
    path: "/staff/coordinator/staff",
    permission: STAFF_PERMISSION_KEYS.COORDINATOR_STAFF_VIEW,
    Icon: UsersRound,
  },
  {
    id: "coordinator-tasks",
    label: "Task Board",
    path: "/staff/coordinator/tasks",
    permission: STAFF_PERMISSION_KEYS.COORDINATOR_TASK_VIEW,
    Icon: ListChecks,
  },
  {
    id: "coordinator-departments",
    label: "Departments",
    path: "/staff/coordinator/departments",
    permission: STAFF_PERMISSION_KEYS.COORDINATOR_DEPARTMENT_VIEW,
    Icon: Building2,
  },
  {
    id: "coordinator-appointment-flow",
    label: "Appointment Flow",
    path: "/staff/coordinator/appointment-flow",
    permission: STAFF_PERMISSION_KEYS.COORDINATOR_APPOINTMENT_FLOW_VIEW,
    Icon: CalendarClock,
  },
  {
    id: "coordinator-reports",
    label: "Operational Reports",
    path: "/staff/coordinator/reports",
    permission: STAFF_PERMISSION_KEYS.COORDINATOR_REPORT_VIEW,
    Icon: BarChart3,
  },
]);

export const getCoordinatorNavigation = (permissions = []) =>
  STAFF_COORDINATOR_NAVIGATION.filter((item) =>
    permissions.includes(item.permission)
  );

export const getStaffPageTitle = (pathname) => {
  if (/^\/staff\/coordinator\/tasks\/[^/]+$/.test(pathname)) {
    return "Task Details";
  }
  if (pathname === "/staff/billing/invoices/new") {
    return "Create Invoice";
  }
  if (/^\/staff\/billing\/invoices\/[^/]+$/.test(pathname)) {
    return "Invoice Details";
  }
  if (/^\/staff\/billing\/payments\/[^/]+$/.test(pathname)) {
    return "Payment Details";
  }
  if (/^\/staff\/billing\/refunds\/[^/]+$/.test(pathname)) {
    return "Refund Details";
  }

  if (/^\/staff\/pharmacy\/prescriptions\/[^/]+$/.test(pathname)) {
    return "Prescription Dispensing";
  }
  if (/^\/staff\/pharmacy\/inventory\/[^/]+$/.test(pathname)) {
    return "Medicine Details";
  }
  if (/^\/staff\/pharmacy\/batches\/[^/]+$/.test(pathname)) {
    return "Batch Details";
  }
  if (/^\/staff\/pharmacy\/dispensings\/[^/]+$/.test(pathname)) {
    return "Dispensing Record";
  }

  const pharmacy = [...STAFF_PHARMACY_NAVIGATION]
    .sort((a, b) => b.path.length - a.path.length)
    .find((item) => pathname.startsWith(item.path));
  if (pharmacy) return pharmacy.label;

  const coordinator = [...STAFF_COORDINATOR_NAVIGATION]
    .sort((a, b) => b.path.length - a.path.length)
    .find((item) => pathname.startsWith(item.path));
  if (coordinator) return coordinator.label;

  const billing = [...STAFF_BILLING_NAVIGATION]
    .sort((a, b) => b.path.length - a.path.length)
    .find((item) => pathname.startsWith(item.path));
  if (billing) return billing.label;

  const labOrder = pathname.match(/^\/staff\/lab\/orders\/[^/]+$/);
  if (labOrder) return "Laboratory Order";

  const lab = [...STAFF_LAB_NAVIGATION]
    .sort((a, b) => b.path.length - a.path.length)
    .find((item) => pathname.startsWith(item.path));
  if (lab) return lab.label;

  const nurseWorkspace = pathname.match(
    /^\/staff\/nurse\/appointments\/[^/]+\/(vitals|notes)$/
  );
  if (nurseWorkspace) {
    return nurseWorkspace[1] === "vitals" ? "Record Vitals" : "Nursing Notes";
  }

  const nurse = [...STAFF_NURSE_NAVIGATION]
    .sort((a, b) => b.path.length - a.path.length)
    .find((item) => pathname.startsWith(item.path));
  if (nurse) return nurse.label;

  const receptionist = [...STAFF_RECEPTIONIST_NAVIGATION]
    .sort((a, b) => b.path.length - a.path.length)
    .find((item) => pathname.startsWith(item.path));
  if (receptionist) return receptionist.label;

  const shared = STAFF_SHARED_NAVIGATION.find((item) =>
    pathname.startsWith(item.path)
  );
  return shared?.label || "Dashboard";
};
