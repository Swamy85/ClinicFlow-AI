import { Navigate, Outlet, useOutletContext } from "react-router-dom";

import useAuth from "../../../hooks/useAuth";

function ReceptionistRoute() {
  const { user } = useAuth();
  const staffContext = useOutletContext();

  if (!user || user.designation !== "receptionist") {
    return <Navigate to="/staff/dashboard" replace />;
  }

  return <Outlet context={staffContext} />;
}

export default ReceptionistRoute;
