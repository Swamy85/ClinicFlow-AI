import express from "express";

import {
  getAdminActivityController,
  getAdminDashboardController,
  getAdminRevenueOverviewController,
} from "../../controllers/adminDashboard.controller.js";
import {
  activateAdminUserController,
  createAdminUserController,
  deactivateAdminUserController,
  getAdminUserDetailsController,
  getAdminUserSummaryController,
  listAdminUsersController,
} from "../../controllers/adminUserManagement.controller.js";
import {
  createAdminDoctorController,
  getAdminDoctorAvailabilityController,
  getAdminDoctorDetailsController,
  getAdminDoctorOptionsController,
  listAdminDoctorsController,
  updateAdminDoctorController,
  updateAdminDoctorFeesController,
} from "../../controllers/adminDoctor.controller.js";
import {
  assignAdminStaffTaskController,
  createAdminStaffController,
  getAdminStaffActivityController,
  getAdminStaffPermissionsController,
  getAdminStaffTaskOverviewController,
  listAdminAssignableStaffController,
  listAdminStaffTasksController,
  reassignAdminStaffTaskController,
  updateAdminStaffDesignationController,
  updateAdminStaffPermissionsController,
  updateAdminStaffStatusController,
} from "../../controllers/adminStaff.controller.js";
import {
  createAdminServiceController,
  getAdminAppointmentSettingsController,
  getAdminClinicProfileController,
  getAdminDepartmentsController,
  getAdminNotificationSettingsController,
  getAdminOperatingHoursController,
  getAdminServicesController,
  updateAdminAppointmentSettingsController,
  updateAdminClinicProfileController,
  updateAdminDepartmentsController,
  updateAdminNotificationSettingsController,
  updateAdminOperatingHoursController,
  updateAdminServiceController,
} from "../../controllers/adminClinicConfiguration.controller.js";
import {
  ADMIN_ACCOUNT_TYPES,
  ADMIN_PERMISSIONS,
} from "../../constants/admin.js";
import adminFinancialRoutes from "./adminFinancial.routes.js";
import { appointmentReportController, clinicalAuditController, configurationHistoryController, searchAuditController, staffActivityController } from "../../controllers/adminAuditReports.controller.js";
import { USER_ROLES } from "../../constants/roles.js";
import { authenticate } from "../../middleware/auth.middleware.js";
import { authorizeAdmin } from "../../middleware/authorizeAdmin.middleware.js";
import { authorizeRoles } from "../../middleware/authorize.middleware.js";

const router = express.Router();

// Only authenticated administrators can access this route.
router.get(
  "/access-check",
  authenticate,
  authorizeRoles(USER_ROLES.ADMIN),
  (req, res) => {
    res.status(200).json({
      success: true,
      message: "Admin access granted",
      data: {
        user: req.user,
      },
    });
  }
);

// Financial management. Every nested route enforces its own granular
// administrator permission and derives the acting administrator from the
// authenticated request.
router.use("/finance", adminFinancialRoutes);

router.get("/audit/activity", authenticate, authorizeRoles(USER_ROLES.ADMIN), authorizeAdmin(ADMIN_PERMISSIONS.ACTIVITY_VIEW), searchAuditController);
router.get("/audit/clinical", authenticate, authorizeRoles(USER_ROLES.ADMIN), authorizeAdmin(ADMIN_PERMISSIONS.CLINICAL_AUDIT_VIEW), clinicalAuditController);
router.get("/audit/staff", authenticate, authorizeRoles(USER_ROLES.ADMIN), authorizeAdmin(ADMIN_PERMISSIONS.STAFF_ACTIVITY_VIEW), staffActivityController);
router.get("/audit/configuration", authenticate, authorizeRoles(USER_ROLES.ADMIN), authorizeAdmin(ADMIN_PERMISSIONS.CONFIGURATION_HISTORY_VIEW), configurationHistoryController);
router.get("/reports/appointments", authenticate, authorizeRoles(USER_ROLES.ADMIN), authorizeAdmin(ADMIN_PERMISSIONS.APPOINTMENT_REPORTS_VIEW), appointmentReportController);

// The combined dashboard requires the administration dashboard permission.
// Financial and audit/activity data are separately gated below and are only
// included in the combined response when the administrator holds them.
router.get(
  "/dashboard",
  authenticate,
  authorizeRoles(USER_ROLES.ADMIN),
  authorizeAdmin(ADMIN_PERMISSIONS.DASHBOARD_VIEW),
  getAdminDashboardController
);

router.get(
  "/dashboard/revenue",
  authenticate,
  authorizeRoles(USER_ROLES.ADMIN),
  authorizeAdmin(ADMIN_PERMISSIONS.FINANCE_VIEW),
  getAdminRevenueOverviewController
);

router.get(
  "/dashboard/activity",
  authenticate,
  authorizeRoles(USER_ROLES.ADMIN),
  authorizeAdmin(ADMIN_PERMISSIONS.ACTIVITY_VIEW),
  getAdminActivityController
);

// User management. The consolidated overview requires the user-management
// permission; each directory and detail route additionally requires the
// permission for that account category.
router.get(
  "/users/summary",
  authenticate,
  authorizeRoles(USER_ROLES.ADMIN),
  authorizeAdmin(ADMIN_PERMISSIONS.USERS_VIEW),
  getAdminUserSummaryController
);

router.post(
  "/users/admins",
  authenticate,
  authorizeRoles(USER_ROLES.ADMIN),
  authorizeAdmin(ADMIN_PERMISSIONS.ADMINS_CREATE),
  createAdminUserController
);

const USER_DIRECTORY_PERMISSIONS = Object.freeze({
  [ADMIN_ACCOUNT_TYPES.PATIENTS]: ADMIN_PERMISSIONS.PATIENTS_VIEW,
  [ADMIN_ACCOUNT_TYPES.DOCTORS]: ADMIN_PERMISSIONS.DOCTORS_VIEW,
  [ADMIN_ACCOUNT_TYPES.STAFF]: ADMIN_PERMISSIONS.STAFF_VIEW,
  [ADMIN_ACCOUNT_TYPES.ADMINS]: ADMIN_PERMISSIONS.ADMINS_VIEW,
});

for (const [accountType, permission] of Object.entries(
  USER_DIRECTORY_PERMISSIONS
)) {
  router.get(
    `/users/${accountType}`,
    authenticate,
    authorizeRoles(USER_ROLES.ADMIN),
    authorizeAdmin(permission),
    (req, res, next) => {
      req.adminAccountType = accountType;
      next();
    },
    listAdminUsersController
  );

  router.get(
    `/users/${accountType}/:userId`,
    authenticate,
    authorizeRoles(USER_ROLES.ADMIN),
    authorizeAdmin(permission),
    (req, res, next) => {
      req.adminAccountType = accountType;
      next();
    },
    getAdminUserDetailsController
  );
}

router.post(
  "/users/:accountType/:userId/activate",
  authenticate,
  authorizeRoles(USER_ROLES.ADMIN),
  authorizeAdmin(ADMIN_PERMISSIONS.ACCOUNTS_ACTIVATE),
  activateAdminUserController
);

router.post(
  "/users/:accountType/:userId/deactivate",
  authenticate,
  authorizeRoles(USER_ROLES.ADMIN),
  authorizeAdmin(ADMIN_PERMISSIONS.ACCOUNTS_DEACTIVATE),
  deactivateAdminUserController
);

// Doctor and department management. The account directory lives under
// /users/doctors; these routes add clinical profile, specialty, department,
// fee and read-only availability oversight. Fees reuse DOCTORS_VIEW for
// visibility and a dedicated mutation permission.
router.get(
  "/doctors/options",
  authenticate,
  authorizeRoles(USER_ROLES.ADMIN),
  authorizeAdmin(ADMIN_PERMISSIONS.DOCTORS_VIEW),
  getAdminDoctorOptionsController
);

router.get(
  "/doctors",
  authenticate,
  authorizeRoles(USER_ROLES.ADMIN),
  authorizeAdmin(ADMIN_PERMISSIONS.DOCTORS_VIEW),
  listAdminDoctorsController
);

router.post(
  "/doctors",
  authenticate,
  authorizeRoles(USER_ROLES.ADMIN),
  authorizeAdmin(ADMIN_PERMISSIONS.DOCTORS_CREATE),
  createAdminDoctorController
);

router.get(
  "/doctors/:doctorId",
  authenticate,
  authorizeRoles(USER_ROLES.ADMIN),
  authorizeAdmin(ADMIN_PERMISSIONS.DOCTORS_VIEW),
  getAdminDoctorDetailsController
);

router.patch(
  "/doctors/:doctorId",
  authenticate,
  authorizeRoles(USER_ROLES.ADMIN),
  authorizeAdmin(ADMIN_PERMISSIONS.DOCTORS_UPDATE),
  updateAdminDoctorController
);

router.put(
  "/doctors/:doctorId/fees",
  authenticate,
  authorizeRoles(USER_ROLES.ADMIN),
  authorizeAdmin(ADMIN_PERMISSIONS.DOCTOR_FEES_UPDATE),
  updateAdminDoctorFeesController
);

router.get(
  "/doctors/:doctorId/availability",
  authenticate,
  authorizeRoles(USER_ROLES.ADMIN),
  authorizeAdmin(ADMIN_PERMISSIONS.DOCTOR_AVAILABILITY_VIEW),
  getAdminDoctorAvailabilityController
);

// Staff management. The staff directory and detail reuse /users/staff; these
// capabilities add creation, designation, permission, status-adjacent audit
// and operational task assignment. Every mutation derives the acting
// administrator from the authenticated request.
router.post(
  "/staff",
  authenticate,
  authorizeRoles(USER_ROLES.ADMIN),
  authorizeAdmin(ADMIN_PERMISSIONS.STAFF_CREATE),
  createAdminStaffController
);

router.get(
  "/staff/assignable",
  authenticate,
  authorizeRoles(USER_ROLES.ADMIN),
  authorizeAdmin(ADMIN_PERMISSIONS.STAFF_VIEW),
  listAdminAssignableStaffController
);

router.get(
  "/staff/tasks/overview",
  authenticate,
  authorizeRoles(USER_ROLES.ADMIN),
  authorizeAdmin(ADMIN_PERMISSIONS.STAFF_VIEW),
  getAdminStaffTaskOverviewController
);

router.post(
  "/staff/tasks/:taskId/reassign",
  authenticate,
  authorizeRoles(USER_ROLES.ADMIN),
  authorizeAdmin(ADMIN_PERMISSIONS.STAFF_TASKS_ASSIGN),
  reassignAdminStaffTaskController
);

router.get(
  "/staff/:staffId/permissions",
  authenticate,
  authorizeRoles(USER_ROLES.ADMIN),
  authorizeAdmin(ADMIN_PERMISSIONS.STAFF_VIEW),
  getAdminStaffPermissionsController
);

router.put(
  "/staff/:staffId/permissions",
  authenticate,
  authorizeRoles(USER_ROLES.ADMIN),
  authorizeAdmin(ADMIN_PERMISSIONS.STAFF_PERMISSIONS_MANAGE),
  updateAdminStaffPermissionsController
);

router.patch(
  "/staff/:staffId/status",
  authenticate,
  authorizeRoles(USER_ROLES.ADMIN),
  authorizeAdmin(ADMIN_PERMISSIONS.STAFF_STATUS_MANAGE),
  updateAdminStaffStatusController
);

router.get(
  "/staff/:staffId/activity",
  authenticate,
  authorizeRoles(USER_ROLES.ADMIN),
  authorizeAdmin(ADMIN_PERMISSIONS.STAFF_VIEW),
  getAdminStaffActivityController
);

router.get(
  "/staff/:staffId/tasks",
  authenticate,
  authorizeRoles(USER_ROLES.ADMIN),
  authorizeAdmin(ADMIN_PERMISSIONS.STAFF_VIEW),
  listAdminStaffTasksController
);

router.post(
  "/staff/:staffId/tasks",
  authenticate,
  authorizeRoles(USER_ROLES.ADMIN),
  authorizeAdmin(ADMIN_PERMISSIONS.STAFF_TASKS_ASSIGN),
  assignAdminStaffTaskController
);

router.patch(
  "/staff/:staffId/designation",
  authenticate,
  authorizeRoles(USER_ROLES.ADMIN),
  authorizeAdmin(ADMIN_PERMISSIONS.STAFF_PROFILE_UPDATE),
  updateAdminStaffDesignationController
);

// Clinic configuration. Each topic has independent view and update
// permissions, so an administrator may be allowed to review settings without
// changing operational behavior. No route returns SMTP details, integration
// credentials or private asset identifiers.
const clinicConfigurationRoutes = [
  {
    path: "/clinic/profile",
    view: ADMIN_PERMISSIONS.CLINIC_PROFILE_VIEW,
    update: ADMIN_PERMISSIONS.CLINIC_PROFILE_UPDATE,
    getController: getAdminClinicProfileController,
    updateController: updateAdminClinicProfileController,
  },
  {
    path: "/clinic/operating-hours",
    view: ADMIN_PERMISSIONS.OPERATING_HOURS_VIEW,
    update: ADMIN_PERMISSIONS.OPERATING_HOURS_UPDATE,
    getController: getAdminOperatingHoursController,
    updateController: updateAdminOperatingHoursController,
  },
  {
    path: "/clinic/departments",
    view: ADMIN_PERMISSIONS.DEPARTMENTS_VIEW,
    update: ADMIN_PERMISSIONS.DEPARTMENTS_UPDATE,
    getController: getAdminDepartmentsController,
    updateController: updateAdminDepartmentsController,
  },
  {
    path: "/clinic/appointment-settings",
    view: ADMIN_PERMISSIONS.APPOINTMENT_SETTINGS_VIEW,
    update: ADMIN_PERMISSIONS.APPOINTMENT_SETTINGS_UPDATE,
    getController: getAdminAppointmentSettingsController,
    updateController: updateAdminAppointmentSettingsController,
  },
  {
    path: "/clinic/notification-settings",
    view: ADMIN_PERMISSIONS.NOTIFICATION_SETTINGS_VIEW,
    update: ADMIN_PERMISSIONS.NOTIFICATION_SETTINGS_UPDATE,
    getController: getAdminNotificationSettingsController,
    updateController: updateAdminNotificationSettingsController,
  },
];

for (const route of clinicConfigurationRoutes) {
  router.get(
    route.path,
    authenticate,
    authorizeRoles(USER_ROLES.ADMIN),
    authorizeAdmin(route.view),
    route.getController
  );

  router.put(
    route.path,
    authenticate,
    authorizeRoles(USER_ROLES.ADMIN),
    authorizeAdmin(route.update),
    route.updateController
  );
}

router.get(
  "/clinic/services",
  authenticate,
  authorizeRoles(USER_ROLES.ADMIN),
  authorizeAdmin(ADMIN_PERMISSIONS.SERVICES_VIEW),
  getAdminServicesController
);

router.post(
  "/clinic/services",
  authenticate,
  authorizeRoles(USER_ROLES.ADMIN),
  authorizeAdmin(ADMIN_PERMISSIONS.SERVICES_UPDATE),
  createAdminServiceController
);

router.patch(
  "/clinic/services/:serviceId",
  authenticate,
  authorizeRoles(USER_ROLES.ADMIN),
  authorizeAdmin(ADMIN_PERMISSIONS.SERVICES_UPDATE),
  updateAdminServiceController
);

export default router;
