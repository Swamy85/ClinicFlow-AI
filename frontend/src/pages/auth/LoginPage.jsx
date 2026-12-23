
import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Eye, EyeOff, ShieldCheck } from "lucide-react";

import Button from "../../components/ui/Button";
import Card from "../../components/ui/Card";
import useAuth from "../../hooks/useAuth";
import { resendVerificationEmail } from "../../services/authService";

import "./auth-pages.css";

const dashboardPaths = {
  patient: "/patient/dashboard",
  doctor: "/doctor/dashboard",
  staff: "/staff/dashboard",
  admin: "/admin/dashboard",
};

function getSafeRedirect(search) {
  const params = new URLSearchParams(search);
  const redirect = params.get("redirect");

  // Only allow internal application paths.
  if (redirect?.startsWith("/") && !redirect.startsWith("//")) {
    return redirect;
  }

  return null;
}

function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [formData, setFormData] = useState({
    email: "",
    password: "",
  });

  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [needsVerification, setNeedsVerification] = useState(false);
  const [isResending, setIsResending] = useState(false);
  const [resendMessage, setResendMessage] = useState("");

  const redirectPath = getSafeRedirect(location.search);

  const handleChange = (event) => {
    setFormData((previous) => ({
      ...previous,
      [event.target.name]: event.target.value,
    }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");
    setNeedsVerification(false);
    setResendMessage("");

    if (!formData.email.trim() || !formData.password) {
      setError("Please enter your email and password.");
      return;
    }

    try {
      setIsSubmitting(true);

      const authenticatedUser = await login({
        email: formData.email.trim(),
        password: formData.password,
      });

      const requestedLocation = location.state?.from;

      const destination = requestedLocation?.pathname
        ? {
            pathname: requestedLocation.pathname,
            search: requestedLocation.search || "",
            hash: requestedLocation.hash || "",
          }
        : redirectPath || dashboardPaths[authenticatedUser?.role] || "/";

      navigate(destination, { replace: true });
    } catch (requestError) {
      const message = requestError.response?.data?.message || requestError.message || "Unable to sign in. Please try again.";
      setError(message);
      setNeedsVerification(requestError.response?.status === 403 && /verify your email/i.test(message));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResendVerification = async () => {
    setIsResending(true);
    setResendMessage("");
    try {
      const response = await resendVerificationEmail(formData.email.trim().toLowerCase());
      setResendMessage(response.message);
    } catch (requestError) {
      setResendMessage(requestError.response?.data?.message || "We couldn’t resend the verification email. Please try again.");
    } finally {
      setIsResending(false);
    }
  };

  const registerLink = redirectPath
    ? `/register?redirect=${encodeURIComponent(redirectPath)}`
    : "/register";

  return (
    <main className="auth-page">
      <section className="auth-page__container">
        <div className="auth-page__intro">
          <span className="auth-page__eyebrow">
            <ShieldCheck size={15} />
            SECURE HEALTHCARE ACCESS
          </span>

          <h1>
            Welcome back to
            <span> ClinicFlow AI.</span>
          </h1>

          <p>
            Sign in to manage your healthcare experience
            through one connected platform.
          </p>
        </div>

        <Card padding="large" className="auth-card">
          <div className="auth-card__heading">
            <h2>Sign in</h2>
            <p>Enter your account details to continue.</p>
          </div>

          {redirectPath && (
            <div className="auth-message auth-message--success" role="status">
              Sign in to continue booking your appointment.
            </div>
          )}

          {error && (
            <div className="auth-message auth-message--error" role="alert">
              {error}
            </div>
          )}

          {needsVerification && (
            <div className="auth-resend-verification">
              <p>Need a new verification email?</p>
              <button type="button" onClick={handleResendVerification} disabled={isResending}>
                {isResending ? "Sending…" : "Resend verification email"}
              </button>
              {resendMessage && <p role="status">{resendMessage}</p>}
            </div>
          )}

          <form onSubmit={handleSubmit} className="auth-form">
            <div className="auth-field">
              <label htmlFor="login-email">Email address</label>

              <input
                id="login-email"
                name="email"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                value={formData.email}
                onChange={handleChange}
                required
              />
            </div>

            <div className="auth-field">
              <div className="auth-field__label-row">
                <label htmlFor="login-password">Password</label>

                <Link to="/forgot-password">Forgot password?</Link>
              </div>

              <div className="auth-password-input">
                <input
                  id="login-password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  placeholder="Enter your password"
                  value={formData.password}
                  onChange={handleChange}
                  required
                />

                <button
                  type="button"
                  className="auth-password-toggle"
                  onClick={() => setShowPassword((value) => !value)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? (
                    <EyeOff size={19} />
                  ) : (
                    <Eye size={19} />
                  )}
                </button>
              </div>
            </div>

            <Button
              type="submit"
              size="large"
              className="auth-submit"
              disabled={isSubmitting}
            >
              {isSubmitting ? "Signing in..." : "Sign in"}
            </Button>
          </form>

          <div className="auth-card__footer">
            Don't have an account?{" "}
            <Link to={registerLink}>Create an account</Link>
          </div>
        </Card>

        <p className="auth-page__security">
          <ShieldCheck size={15} />
          Your account is protected with secure session authentication.
        </p>
      </section>
    </main>
  );
}

export default LoginPage;
