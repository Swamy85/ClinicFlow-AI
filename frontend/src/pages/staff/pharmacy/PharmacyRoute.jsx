import { Navigate, Outlet, useOutletContext } from "react-router-dom";

import useAuth from "../../../hooks/useAuth";

const PHARMACY_DESIGNATIONS = new Set(["pharmacist"]);

function PharmacyRoute() {
  const { user } = useAuth();
  const staffContext = useOutletContext();

  if (!user || !PHARMACY_DESIGNATIONS.has(user.designation)) {
    return <Navigate to="/staff/dashboard" replace />;
  }

  return <Outlet context={staffContext} />;
}

export default PharmacyRoute;
