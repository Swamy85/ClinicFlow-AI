
import { Navigate, useLocation } from "react-router-dom";

import useAuth from "../../hooks/useAuth";
import "./auth.css";

const ProtectedRoute = ({ allowedRoles, children }) => {
  const {
    user,
    status,
    isAuthenticated,
    refreshUser,
  } = useAuth();

  const location = useLocation();

  // Wait until the initial session check completes.
  if (status === "loading") {
    return (
      <div className="auth-loading">
        <div className="auth-loading__spinner" />
        <p>Checking your session...</p>
      </div>
    );
  }

  // Allow retry if the backend is temporarily unavailable.
  if (status === "error") {
    return (
      <div className="auth-error">
        <h2>Unable to verify your session</h2>
        <p>
          Please check your connection and try again.
        </p>

        <button
          type="button"
          onClick={() => refreshUser()}
        >
          Try again
        </button>
      </div>
    );
  }

  // Redirect unauthenticated users to login.
  if (!isAuthenticated || !user) {
    return (
      <Navigate
        to="/login"
        replace
        state={{ from: location }}
      />
    );
  }

  // Restrict access based on the user's role.
  if (
    allowedRoles?.length > 0 &&
    !allowedRoles.includes(user.role)
  ) {
    return (
      <Navigate
        to="/unauthorized"
        replace
      />
    );
  }

  return children;
};

export default ProtectedRoute;
