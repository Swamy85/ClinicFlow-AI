import { useContext } from "react";

import { PatientNotificationsContext } from "../context/patientNotificationsContext.js";

export default function usePatientNotifications() {
  const context = useContext(PatientNotificationsContext);
  if (!context) throw new Error("usePatientNotifications must be used within PatientNotificationsProvider");
  return context;
}
