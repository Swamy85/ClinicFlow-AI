import { Navigate, Outlet, useOutletContext } from "react-router-dom";

import useAuth from "../../../hooks/useAuth";

const BILLING_DESIGNATIONS = new Set([
  "billing_executive",
  "clinic_coordinator",
]);

function BillingRoute() {
  const { user } = useAuth();
  const staffContext = useOutletContext();

  if (!user || !BILLING_DESIGNATIONS.has(user.designation)) {
    return <Navigate to="/staff/dashboard" replace />;
  }

  return <Outlet context={staffContext} />;
}

export default BillingRoute;
