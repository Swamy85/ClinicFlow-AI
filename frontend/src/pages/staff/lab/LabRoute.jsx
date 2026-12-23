import { Navigate, Outlet, useOutletContext } from "react-router-dom";

import useAuth from "../../../hooks/useAuth";

const LAB_DESIGNATIONS = new Set(["lab_technician", "lab_supervisor"]);

function LabRoute() {
  const { user } = useAuth();
  const staffContext = useOutletContext();

  if (!user || !LAB_DESIGNATIONS.has(user.designation)) {
    return <Navigate to="/staff/dashboard" replace />;
  }

  return <Outlet context={staffContext} />;
}

export default LabRoute;
