import { useEffect } from "react";
import { Routes, Route, Navigate, useLocation } from "react-router-dom";

import PublicLayout from "../layouts/PublicLayout";
import App from "../App";

import AboutPage from "../pages/public/AboutPage";
import ServicesPage from "../pages/public/ServicesPage";
import SpecialtiesPage from "../pages/public/SpecialtiesPage";
import DoctorsPage from "../pages/public/DoctorsPage";
import DoctorProfilePage from "../pages/public/DoctorProfilePage";
import ContactPage from "../pages/public/ContactPage";
import FAQPage from "../pages/public/FAQPage";
import PrivacyPolicyPage from "../pages/public/PrivacyPolicyPage";
import TermsPage from "../pages/public/TermsPage";
import NotFoundPage from "../pages/public/NotFoundPage";
import UnauthorizedPage from "../pages/public/UnauthorizedPage";

import LoginPage from "../pages/auth/LoginPage";
import RegisterPage from "../pages/auth/RegisterPage";
import VerifyEmailPage from "../pages/auth/VerifyEmailPage";
import ForgotPasswordPage from "../pages/auth/ForgotPasswordPage";
import ResetPasswordPage from "../pages/auth/ResetPasswordPage";

import ProtectedRoute from "../components/auth/ProtectedRoute";
import DoctorLayout from "../layouts/DoctorLayout";
import StaffLayout from "../layouts/StaffLayout";
import AdminLayout from "../layouts/AdminLayout";
import DoctorDashboard from "../pages/doctor/DoctorDashboard";
import DoctorSchedulePage from "../pages/doctor/schedule/DoctorSchedulePage";
import DoctorAppointmentsPage from "../pages/doctor/appointments/DoctorAppointmentsPage";
import DoctorAppointmentDetailsPage from "../pages/doctor/appointments/DoctorAppointmentDetailsPage";
import DoctorConsultationPage from "../pages/doctor/consultation/DoctorConsultationPage";
import DoctorPrescriptionsPage from "../pages/doctor/consultation/DoctorPrescriptionsPage";
import DoctorWorkspaceProfilePage from "../pages/doctor/profile/DoctorProfilePage";
import DoctorPatientsPage from "../pages/doctor/patients/DoctorPatientsPage";
import DoctorPatientDetailsPage from "../pages/doctor/patients/DoctorPatientDetailsPage";
import DoctorPrescriptionsDashboardPage from "../pages/doctor/prescriptions/DoctorPrescriptionsDashboardPage";
import DoctorPrescriptionDetailsPage from "../pages/doctor/prescriptions/DoctorPrescriptionDetailsPage";
import PatientDashboard from "../pages/patient/PatientDashboard";
import PatientProfilePage from "../pages/patient/PatientProfilePage";
import AppointmentDetailsPage from "../pages/patient/AppointmentDetailsPage";
import PatientAppointmentsPage from "../pages/patient/PatientAppointmentsPage";
import PatientDoctorsPage from "../pages/patient/PatientDoctorsPage";
import PatientSectionPlaceholder from "../pages/patient/PatientSectionPlaceholder";
import PatientAIAssistantPage from "../pages/patient/PatientAIAssistantPage";
import AllergiesPage from "../pages/patient/AllergiesPage";
import ExistingConditionsPage from "../pages/patient/ExistingConditionsPage";
import VisitHistoryPage from "../pages/patient/VisitHistoryPage";
import ClinicalNotesPage from "../pages/patient/ClinicalNotesPage";
import LabReportsPage from "../pages/patient/LabReportsPage";
import DiagnosticReportsPage from "../pages/patient/DiagnosticReportsPage";
import PrescriptionsPage from "../pages/patient/PrescriptionsPage";
import PrescriptionDetailsPage from "../pages/patient/PrescriptionDetailsPage";
import DownloadableDocumentsPage from "../pages/patient/DownloadableDocumentsPage";
import InvoicesPage from "../pages/patient/InvoicesPage";
import PaymentHistoryPage from "../pages/patient/PaymentHistoryPage";
import PaymentStatusPage from "../pages/patient/PaymentStatusPage";
import StaffDashboardPage from "../pages/staff/StaffDashboardPage";
import StaffProfilePage from "../pages/staff/StaffProfilePage";
import StaffTasksPage from "../pages/staff/StaffTasksPage";
import StaffNotificationsPage from "../pages/staff/StaffNotificationsPage";
import StaffActivityPage from "../pages/staff/StaffActivityPage";
import StaffSchedulePage from "../pages/staff/StaffSchedulePage";
import ReceptionistRoute from "../pages/staff/receptionist/ReceptionistRoute";
import ReceptionistDashboardPage from "../pages/staff/receptionist/ReceptionistDashboardPage";
import PatientRegistrationPage from "../pages/staff/receptionist/PatientRegistrationPage";
import PatientLookupPage from "../pages/staff/receptionist/PatientLookupPage";
import PatientDetailsPage from "../pages/staff/receptionist/PatientDetailsPage";
import AppointmentBookingPage from "../pages/staff/receptionist/AppointmentBookingPage";
import AppointmentCheckInPage from "../pages/staff/receptionist/AppointmentCheckInPage";
import QueueManagementPage from "../pages/staff/receptionist/QueueManagementPage";
import AppointmentReschedulingPage from "../pages/staff/receptionist/AppointmentReschedulingPage";
import PatientCommunicationPage from "../pages/staff/receptionist/PatientCommunicationPage";
import NurseRoute from "../pages/staff/nurse/NurseRoute";
import NurseDashboardPage from "../pages/staff/nurse/NurseDashboardPage";
import NursingCheckInPage from "../pages/staff/nurse/NursingCheckInPage";
import NursePatientsPage from "../pages/staff/nurse/NursePatientsPage";
import NursingVitalsPage from "../pages/staff/nurse/NursingVitalsPage";
import NursingNotesPage from "../pages/staff/nurse/NursingNotesPage";
import LabRoute from "../pages/staff/lab/LabRoute";
import LabDashboardPage from "../pages/staff/lab/LabDashboardPage";
import LabOrdersPage from "../pages/staff/lab/LabOrdersPage";
import LabOrderDetailPage from "../pages/staff/lab/LabOrderDetailPage";
import LabSamplesPage from "../pages/staff/lab/LabSamplesPage";
import LabProcessingPage from "../pages/staff/lab/LabProcessingPage";
import LabResultsPage from "../pages/staff/lab/LabResultsPage";
import LabVerificationPage from "../pages/staff/lab/LabVerificationPage";
import BillingRoute from "../pages/staff/billing/BillingRoute";
import BillingDashboardPage from "../pages/staff/billing/BillingDashboardPage";
import BillingInvoicesPage from "../pages/staff/billing/BillingInvoicesPage";
import BillingInvoiceCreatePage from "../pages/staff/billing/BillingInvoiceCreatePage";
import BillingInvoiceDetailPage from "../pages/staff/billing/BillingInvoiceDetailPage";
import BillingConsultationChargesPage from "../pages/staff/billing/BillingConsultationChargesPage";
import BillingLabChargesPage from "../pages/staff/billing/BillingLabChargesPage";
import BillingPaymentsPage from "../pages/staff/billing/BillingPaymentsPage";
import BillingPaymentDetailPage from "../pages/staff/billing/BillingPaymentDetailPage";
import BillingRefundsPage from "../pages/staff/billing/BillingRefundsPage";
import BillingRefundDetailPage from "../pages/staff/billing/BillingRefundDetailPage";
import BillingOutstandingPage from "../pages/staff/billing/BillingOutstandingPage";
import PharmacyRoute from "../pages/staff/pharmacy/PharmacyRoute";
import PharmacyDashboardPage from "../pages/staff/pharmacy/PharmacyDashboardPage";
import PharmacyPrescriptionsPage from "../pages/staff/pharmacy/PharmacyPrescriptionsPage";
import PharmacyPrescriptionDetailPage from "../pages/staff/pharmacy/PharmacyPrescriptionDetailPage";
import PharmacyInventoryPage from "../pages/staff/pharmacy/PharmacyInventoryPage";
import PharmacyMedicineDetailPage from "../pages/staff/pharmacy/PharmacyMedicineDetailPage";
import PharmacyBatchesPage from "../pages/staff/pharmacy/PharmacyBatchesPage";
import PharmacyBatchDetailPage from "../pages/staff/pharmacy/PharmacyBatchDetailPage";
import PharmacyStockPage from "../pages/staff/pharmacy/PharmacyStockPage";
import PharmacyDispensingsPage from "../pages/staff/pharmacy/PharmacyDispensingsPage";
import PharmacyDispensingDetailPage from "../pages/staff/pharmacy/PharmacyDispensingDetailPage";
import PharmacyAlertsPage from "../pages/staff/pharmacy/PharmacyAlertsPage";
import CoordinatorRoute from "../pages/staff/coordinator/CoordinatorRoute";
import CoordinatorDashboardPage from "../pages/staff/coordinator/CoordinatorDashboardPage";
import CoordinatorStaffPage from "../pages/staff/coordinator/CoordinatorStaffPage";
import CoordinatorTasksPage from "../pages/staff/coordinator/CoordinatorTasksPage";
import CoordinatorTaskDetailPage from "../pages/staff/coordinator/CoordinatorTaskDetailPage";
import CoordinatorDepartmentsPage from "../pages/staff/coordinator/CoordinatorDepartmentsPage";
import CoordinatorAppointmentFlowPage from "../pages/staff/coordinator/CoordinatorAppointmentFlowPage";
import CoordinatorReportsPage from "../pages/staff/coordinator/CoordinatorReportsPage";
import AdminDashboardPage from "../pages/admin/AdminDashboardPage";
import AdminUsersOverviewPage from "../pages/admin/AdminUsersOverviewPage";
import AdminUserDirectoryPage from "../pages/admin/AdminUserDirectoryPage";
import AdminUserDetailPage from "../pages/admin/AdminUserDetailPage";
import AdminClinicConfigurationPage from "../pages/admin/AdminClinicConfigurationPage";
import AdminBillingOverviewPage from "../pages/admin/AdminBillingOverviewPage";
import AdminInvoicesPage from "../pages/admin/AdminInvoicesPage";
import AdminInvoiceDetailPage from "../pages/admin/AdminInvoiceDetailPage";
import AdminPaymentsPage from "../pages/admin/AdminPaymentsPage";
import AdminPaymentDetailPage from "../pages/admin/AdminPaymentDetailPage";
import AdminRefundsPage from "../pages/admin/AdminRefundsPage";
import AdminRefundDetailPage from "../pages/admin/AdminRefundDetailPage";
import AdminRevenueReportsPage from "../pages/admin/AdminRevenueReportsPage";
import AdminAuditReportsPage from "../pages/admin/AdminAuditReportsPage";
import { PatientNotificationsProvider } from "../context/PatientNotificationsContext.jsx";

function ScrollToTop() {
  const { pathname, search, hash } = useLocation();

  useEffect(() => {
    if (hash) {
      let targetId = hash.slice(1);

      try {
        targetId = decodeURIComponent(targetId);
      } catch {
        targetId = hash.slice(1);
      }

      const target = document.getElementById(targetId);
      if (target) {
        target.scrollIntoView({ behavior: "smooth" });
        return;
      }
    }

    window.scrollTo(0, 0);
  }, [pathname, search, hash]);

  return null;
}


function AppRoutes() {
  return (
    <>
      <ScrollToTop />

      <PatientNotificationsProvider>
      <Routes>
        {/* Authentication pages */}
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/verify-email" element={<VerifyEmailPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />

        {/* Protected routes */}

        {/* Doctor portal */}
        <Route
          path="/doctor"
          element={
            <ProtectedRoute allowedRoles={["doctor"]}>
              <DoctorLayout />
            </ProtectedRoute>
          }
        >
          <Route index element={<Navigate to="dashboard" replace />} />
          <Route path="dashboard" element={<DoctorDashboard />} />
          <Route path="appointments" element={<DoctorAppointmentsPage />} />
          <Route path="appointments/:appointmentId" element={<DoctorAppointmentDetailsPage />} />
          <Route
            path="appointments/:appointmentId/consultation"
            element={<DoctorConsultationPage />}
          />
          <Route
            path="appointments/:appointmentId/consultation/prescriptions"
            element={<DoctorPrescriptionsPage />}
          />
          <Route path="schedule" element={<DoctorSchedulePage />} />
          <Route path="profile" element={<DoctorWorkspaceProfilePage />} />
          <Route path="patients" element={<DoctorPatientsPage />} />
          <Route path="patients/:patientId" element={<DoctorPatientDetailsPage />} />
          <Route path="prescriptions" element={<DoctorPrescriptionsDashboardPage />} />
          <Route path="prescriptions/:prescriptionId" element={<DoctorPrescriptionDetailsPage />} />
          <Route path="*" element={<Navigate to="/doctor/dashboard" replace />} />
        </Route>

        {/* Staff portal */}
        <Route
          path="/staff"
          element={
            <ProtectedRoute allowedRoles={["staff"]}>
              <StaffLayout />
            </ProtectedRoute>
          }
        >
          <Route index element={<Navigate to="dashboard" replace />} />
          <Route path="dashboard" element={<StaffDashboardPage />} />
          <Route path="profile" element={<StaffProfilePage />} />
          <Route path="tasks" element={<StaffTasksPage />} />
          <Route path="notifications" element={<StaffNotificationsPage />} />
          <Route path="activity" element={<StaffActivityPage />} />
          <Route path="schedule" element={<StaffSchedulePage />} />
          <Route path="receptionist" element={<ReceptionistRoute />}>
            <Route index element={<Navigate to="dashboard" replace />} />
            <Route path="dashboard" element={<ReceptionistDashboardPage />} />
            <Route path="patients/new" element={<PatientRegistrationPage />} />
            <Route path="patients" element={<PatientLookupPage />} />
            <Route path="patients/:patientId" element={<PatientDetailsPage />} />
            <Route path="appointments/new" element={<AppointmentBookingPage />} />
            <Route path="check-in" element={<AppointmentCheckInPage />} />
            <Route path="queue" element={<QueueManagementPage />} />
            <Route path="reschedule" element={<AppointmentReschedulingPage />} />
            <Route path="communication" element={<PatientCommunicationPage />} />
          </Route>
          <Route path="nurse" element={<NurseRoute />}>
            <Route index element={<Navigate to="dashboard" replace />} />
            <Route path="dashboard" element={<NurseDashboardPage />} />
            <Route path="check-in" element={<NursingCheckInPage />} />
            <Route path="patients" element={<NursePatientsPage />} />
            <Route path="vitals" element={<NursingVitalsPage />} />
            <Route path="notes" element={<NursingNotesPage />} />
            <Route
              path="appointments/:appointmentId"
              element={<Navigate to="vitals" replace />}
            />
            <Route
              path="appointments/:appointmentId/vitals"
              element={<NursingVitalsPage />}
            />
            <Route
              path="appointments/:appointmentId/notes"
              element={<NursingNotesPage />}
            />
          </Route>
          <Route path="lab" element={<LabRoute />}>
            <Route index element={<Navigate to="dashboard" replace />} />
            <Route path="dashboard" element={<LabDashboardPage />} />
            <Route path="orders" element={<LabOrdersPage />} />
            <Route path="orders/:orderId" element={<LabOrderDetailPage />} />
            <Route path="samples" element={<LabSamplesPage />} />
            <Route path="processing" element={<LabProcessingPage />} />
            <Route path="results" element={<LabResultsPage />} />
            <Route path="verification" element={<LabVerificationPage />} />
          </Route>
          <Route path="billing" element={<BillingRoute />}>
            <Route index element={<Navigate to="dashboard" replace />} />
            <Route path="dashboard" element={<BillingDashboardPage />} />
            <Route path="invoices" element={<BillingInvoicesPage />} />
            <Route path="invoices/new" element={<BillingInvoiceCreatePage />} />
            <Route
              path="invoices/:invoiceId"
              element={<BillingInvoiceDetailPage />}
            />
            <Route
              path="consultations"
              element={<BillingConsultationChargesPage />}
            />
            <Route path="lab-charges" element={<BillingLabChargesPage />} />
            <Route path="payments" element={<BillingPaymentsPage />} />
            <Route
              path="payments/:paymentId"
              element={<BillingPaymentDetailPage />}
            />
            <Route path="refunds" element={<BillingRefundsPage />} />
            <Route
              path="refunds/:refundId"
              element={<BillingRefundDetailPage />}
            />
            <Route path="outstanding" element={<BillingOutstandingPage />} />
          </Route>
          <Route path="pharmacy" element={<PharmacyRoute />}>
            <Route index element={<Navigate to="dashboard" replace />} />
            <Route path="dashboard" element={<PharmacyDashboardPage />} />
            <Route path="prescriptions" element={<PharmacyPrescriptionsPage />} />
            <Route
              path="prescriptions/:prescriptionId"
              element={<PharmacyPrescriptionDetailPage />}
            />
            <Route path="inventory" element={<PharmacyInventoryPage />} />
            <Route
              path="inventory/:medicineId"
              element={<PharmacyMedicineDetailPage />}
            />
            <Route path="batches" element={<PharmacyBatchesPage />} />
            <Route
              path="batches/:batchId"
              element={<PharmacyBatchDetailPage />}
            />
            <Route path="stock" element={<PharmacyStockPage />} />
            <Route path="dispensings" element={<PharmacyDispensingsPage />} />
            <Route
              path="dispensings/:dispensingId"
              element={<PharmacyDispensingDetailPage />}
            />
            <Route path="alerts" element={<PharmacyAlertsPage />} />
          </Route>
          <Route path="coordinator" element={<CoordinatorRoute />}>
            <Route index element={<Navigate to="dashboard" replace />} />
            <Route path="dashboard" element={<CoordinatorDashboardPage />} />
            <Route path="staff" element={<CoordinatorStaffPage />} />
            <Route path="tasks" element={<CoordinatorTasksPage />} />
            <Route
              path="tasks/:taskId"
              element={<CoordinatorTaskDetailPage />}
            />
            <Route
              path="departments"
              element={<CoordinatorDepartmentsPage />}
            />
            <Route
              path="appointment-flow"
              element={<CoordinatorAppointmentFlowPage />}
            />
            <Route path="reports" element={<CoordinatorReportsPage />} />
          </Route>
          <Route path="*" element={<Navigate to="/staff/dashboard" replace />} />
        </Route>

        {/* Administration portal */}
        <Route
          path="/admin"
          element={
            <ProtectedRoute allowedRoles={["admin"]}>
              <AdminLayout />
            </ProtectedRoute>
          }
        >
          <Route index element={<Navigate to="dashboard" replace />} />
          <Route path="dashboard" element={<AdminDashboardPage />} />
          <Route path="audit-reports" element={<AdminAuditReportsPage />} />
          <Route path="users" element={<AdminUsersOverviewPage />} />
          <Route path="users/:accountType" element={<AdminUserDirectoryPage />} />
          <Route
            path="users/:accountType/:userId"
            element={<AdminUserDetailPage />}
          />
          <Route
            path="clinic-configuration"
            element={<AdminClinicConfigurationPage />}
          />
          <Route path="finance" element={<AdminBillingOverviewPage />} />
          <Route path="finance/invoices" element={<AdminInvoicesPage />} />
          <Route
            path="finance/invoices/:invoiceId"
            element={<AdminInvoiceDetailPage />}
          />
          <Route path="finance/payments" element={<AdminPaymentsPage />} />
          <Route
            path="finance/payments/:paymentId"
            element={<AdminPaymentDetailPage />}
          />
          <Route path="finance/refunds" element={<AdminRefundsPage />} />
          <Route
            path="finance/refunds/:refundId"
            element={<AdminRefundDetailPage />}
          />
          <Route
            path="finance/reports"
            element={<AdminRevenueReportsPage />}
          />
          <Route path="*" element={<Navigate to="/admin/dashboard" replace />} />
        </Route>

        {/* Patient portal */}
        <Route
          path="/patient/dashboard"
          element={
            <ProtectedRoute allowedRoles={["patient"]}>
              <PatientDashboard />
            </ProtectedRoute>
          }
        />
        <Route
          path="/patient/profile"
          element={
            <ProtectedRoute allowedRoles={["patient"]}>
              <PatientProfilePage />
            </ProtectedRoute>
          }
        />
        <Route path="/patient/medical-history" element={<Navigate to="/patient/medical-records/allergies" replace />} />
        <Route
          path="/patient/medical-records/allergies"
          element={
            <ProtectedRoute allowedRoles={["patient"]}>
              <AllergiesPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/patient/medical-records/conditions"
          element={
            <ProtectedRoute allowedRoles={["patient"]}>
              <ExistingConditionsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/patient/medical-records/visits"
          element={
            <ProtectedRoute allowedRoles={["patient"]}>
              <VisitHistoryPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/patient/medical-records/clinical-notes"
          element={
            <ProtectedRoute allowedRoles={["patient"]}>
              <ClinicalNotesPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/patient/reports/lab-reports"
          element={
            <ProtectedRoute allowedRoles={["patient"]}>
              <LabReportsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/patient/reports/diagnostic-reports"
          element={
            <ProtectedRoute allowedRoles={["patient"]}>
              <DiagnosticReportsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/patient/reports/prescriptions"
          element={
            <ProtectedRoute allowedRoles={["patient"]}>
              <PrescriptionsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/patient/reports/prescriptions/:prescriptionId"
          element={
            <ProtectedRoute allowedRoles={["patient"]}>
              <PrescriptionDetailsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/patient/reports/documents"
          element={
            <ProtectedRoute allowedRoles={["patient"]}>
              <DownloadableDocumentsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/patient/billing/invoices/:invoiceId"
          element={
            <ProtectedRoute allowedRoles={["patient"]}>
              <InvoicesPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/patient/billing/invoices"
          element={
            <ProtectedRoute allowedRoles={["patient"]}>
              <InvoicesPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/patient/billing/payments/:paymentId"
          element={
            <ProtectedRoute allowedRoles={["patient"]}>
              <PaymentHistoryPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/patient/billing/payments"
          element={
            <ProtectedRoute allowedRoles={["patient"]}>
              <PaymentHistoryPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/patient/billing/payment-status"
          element={
            <ProtectedRoute allowedRoles={["patient"]}>
              <PaymentStatusPage />
            </ProtectedRoute>
          }
        />
        <Route path="/patient/sections/billing" element={<Navigate to="/patient/billing/invoices" replace />} />
        <Route path="/patient/sections/ai-assistant" element={<Navigate to="/patient/ai-assistant" replace />} />
        <Route path="/patient/medical-records/lab-reports" element={<Navigate to="/patient/reports/lab-reports" replace />} />
        <Route path="/patient/allergies" element={<Navigate to="/patient/medical-records/allergies" replace />} />
        <Route path="/patient/conditions" element={<Navigate to="/patient/medical-records/conditions" replace />} />
        <Route path="/patient/visit-history" element={<Navigate to="/patient/medical-records/visits" replace />} />
        <Route
          path="/patient/appointments"
          element={
            <ProtectedRoute allowedRoles={["patient"]}>
              <PatientAppointmentsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/patient/appointments/:appointmentId"
          element={
            <ProtectedRoute allowedRoles={["patient"]}>
              <AppointmentDetailsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/patient/doctors/:doctorId"
          element={
            <ProtectedRoute allowedRoles={["patient"]}>
              <PatientDoctorsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/patient/doctors"
          element={
            <ProtectedRoute allowedRoles={["patient"]}>
              <PatientDoctorsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/patient/ai-assistant"
          element={
            <ProtectedRoute allowedRoles={["patient"]}>
              <PatientAIAssistantPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/patient/sections/:section"
          element={
            <ProtectedRoute allowedRoles={["patient"]}>
              <PatientSectionPlaceholder />
            </ProtectedRoute>
          }
        />

        {/* Existing public website */}
        <Route element={<PublicLayout />}>
          <Route path="/" element={<App />} />

          <Route path="/about" element={<AboutPage />} />
          <Route path="/services" element={<ServicesPage />} />
          <Route path="/specialties" element={<SpecialtiesPage />} />
          <Route path="/doctors" element={<DoctorsPage />} />
          <Route
            path="/doctors/:doctorId"
            element={<DoctorProfilePage />}
          />
          <Route path="/contact" element={<ContactPage />} />
          <Route path="/faq" element={<FAQPage />} />
          <Route path="/privacy-policy" element={<PrivacyPolicyPage />} />
          <Route path="/terms" element={<TermsPage />} />
          <Route path="/unauthorized" element={<UnauthorizedPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
      </PatientNotificationsProvider>
    </>
  );
}


export default AppRoutes;
