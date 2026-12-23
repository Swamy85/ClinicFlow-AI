import { Navigate, Outlet, useOutletContext } from "react-router-dom";

import useAuth from "../../../hooks/useAuth";

const COORDINATOR_DESIGNATIONS = new Set(["clinic_coordinator"]);

function CoordinatorRoute() {
  const { user } = useAuth();
  const staffContext = useOutletContext();

  if (!user || !COORDINATOR_DESIGNATIONS.has(user.designation)) {
    return <Navigate to="/staff/dashboard" replace />;
  }

  return <Outlet context={staffContext} />;
}

export default CoordinatorRoute;
