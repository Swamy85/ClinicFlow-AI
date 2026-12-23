
import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { BadgeCheck, Eye, EyeOff, Mail, RefreshCw, UserPlus } from "lucide-react";

import Button from "../../components/ui/Button";
import Card from "../../components/ui/Card";
import { registerUser, resendVerificationEmail } from "../../services/authService";

import "./auth-pages.css";

function RegisterPage() {
  const location = useLocation();

  // Preserve the requested destination after registration.
  const registerRedirect = new URLSearchParams(
    location.search
  ).get("redirect");

  // Allow only internal application paths.
  const safeRedirect =
    registerRedirect?.startsWith("/") &&
    !registerRedirect.startsWith("//")
      ? registerRedirect
      : null;

  const loginLink = safeRedirect
    ? `/login?redirect=${encodeURIComponent(safeRedirect)}`
    : "/login";

  const [formData, setFormData] = useState({
    fullName: "",
    email: "",
    password: "",
    confirmPassword: "",
  });

  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [successEmail, setSuccessEmail] = useState("");
  const [verificationEmailSent, setVerificationEmailSent] = useState(true);
  const [isResending, setIsResending] = useState(false);
  const [resendMessage, setResendMessage] = useState("");
  const [resendError, setResendError] = useState("");

  const handleChange = (event) => {
    setFormData((previous) => ({
      ...previous,
      [event.target.name]: event.target.value,
    }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    setError("");
    setSuccessEmail("");
    setResendMessage("");
    setResendError("");

    if (formData.fullName.trim().length < 2) {
      setError("Please enter your full name.");
      return;
    }

    if (formData.password.length < 8) {
      setError("Password must contain at least 8 characters.");
      return;
    }

    if (
      new TextEncoder().encode(formData.password).length > 72
    ) {
      setError("Password must not exceed 72 UTF-8 bytes.");
      return;
    }

    if (formData.password !== formData.confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    try {
      setIsSubmitting(true);

      const registrationResponse = await registerUser({
        fullName: formData.fullName.trim(),
        email: formData.email.trim().toLowerCase(),
        password: formData.password,
        ...(safeRedirect ? { redirect: safeRedirect } : {}),
      });

      setSuccessEmail(formData.email.trim().toLowerCase());
      setVerificationEmailSent(registrationResponse?.data?.verificationEmailSent !== false);
    } catch (requestError) {
      setError(
        requestError.response?.data?.message ||
          "Registration failed. Please try again."
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResendVerification = async () => {
    setIsResending(true);
    setResendMessage("");
    setResendError("");
    try {
      const response = await resendVerificationEmail(successEmail);
      setResendMessage(response.message);
    } catch (requestError) {
      setResendError(requestError.response?.data?.message || "We couldn’t resend the verification email. Please try again.");
    } finally {
      setIsResending(false);
    }
  };

  return (
    <main className="auth-page">
      <section className="auth-page__container">
        <div className="auth-page__intro">
          <span className="auth-page__eyebrow">
            <UserPlus size={15} />
            JOIN CLINICFLOW AI
          </span>

          <h1>
            Your healthcare journey,
            <span> connected.</span>
          </h1>

          <p>
            Create your patient account to access a more
            organized healthcare experience.
          </p>
        </div>

        <Card padding="large" className="auth-card">
          <div className="auth-card__heading">
            <h2>Create account</h2>
            <p>Enter your details to get started.</p>
          </div>

          {!successEmail && error && (
            <div
              className="auth-message auth-message--error"
              role="alert"
            >
              {error}
            </div>
          )}

          {!successEmail && <form onSubmit={handleSubmit} className="auth-form">
            <div className="auth-field">
              <label htmlFor="register-name">Full name</label>

              <input
                id="register-name"
                name="fullName"
                type="text"
                autoComplete="name"
                placeholder="Enter your full name"
                value={formData.fullName}
                onChange={handleChange}
                minLength={2}
                maxLength={100}
                required
              />
            </div>

            <div className="auth-field">
              <label htmlFor="register-email">
                Email address
              </label>

              <input
                id="register-email"
                name="email"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                value={formData.email}
                onChange={handleChange}
                maxLength={254}
                required
              />
            </div>

            <div className="auth-field">
              <label htmlFor="register-password">
                Password
              </label>

              <div className="auth-password-input">
                <input
                  id="register-password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  placeholder="Create a password"
                  value={formData.password}
                  onChange={handleChange}
                  minLength={8}
                  required
                />

                <button
                  type="button"
                  className="auth-password-toggle"
                  onClick={() =>
                    setShowPassword((value) => !value)
                  }
                  aria-label={
                    showPassword
                      ? "Hide password"
                      : "Show password"
                  }
                >
                  {showPassword ? (
                    <EyeOff size={19} />
                  ) : (
                    <Eye size={19} />
                  )}
                </button>
              </div>

              <span className="auth-field__hint">
                Minimum 8 characters.
              </span>
            </div>

            <div className="auth-field">
              <label htmlFor="register-confirm-password">
                Confirm password
              </label>

              <input
                id="register-confirm-password"
                name="confirmPassword"
                type="password"
                autoComplete="new-password"
                placeholder="Re-enter your password"
                value={formData.confirmPassword}
                onChange={handleChange}
                required
              />
            </div>

            <Button
              type="submit"
              size="large"
              className="auth-submit"
              disabled={isSubmitting}
            >
              {isSubmitting
                ? "Creating account..."
                : "Create account"}
            </Button>
          </form>}

          {!successEmail && <div className="auth-card__footer">
            Already registered?{" "}
            <Link to={loginLink}>Sign in</Link>
          </div>}
        </Card>
      </section>

      {successEmail && (
        <div className="register-success-backdrop">
          <section
            className="register-success-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="register-success-title"
            aria-describedby="register-success-description"
          >
            <div className="register-success-icon"><BadgeCheck size={34} /></div>
            <span className="register-success-eyebrow"><Mail size={15} /> EMAIL VERIFICATION</span>
            <h2 id="register-success-title">Account created successfully</h2>
            <p id="register-success-description">
              {verificationEmailSent
                ? "Please verify your email to proceed. We sent a verification link to:"
                : "Your account is ready, but we couldn’t send the verification email yet. Request another email below to verify and proceed:"}
            </p>
            <strong className="register-success-email">{successEmail}</strong>
            <p className="register-success-help">Open the email and follow the verification link. If you don’t see it soon, check your spam or junk folder.</p>
            {resendMessage && <p className="register-resend-message" role="status">{resendMessage}</p>}
            {resendError && <p className="register-resend-error" role="alert">{resendError}</p>}
            <button type="button" className="register-resend-button" onClick={handleResendVerification} disabled={isResending}>
              <RefreshCw size={16} className={isResending ? "is-spinning" : ""} />
              {isResending ? "Sending…" : "Resend verification email"}
            </button>
            {safeRedirect && <p className="register-success-redirect">After verification, sign in to continue your appointment request.</p>}
            <Link className="register-success-login" to={loginLink}>Continue to sign in</Link>
          </section>
        </div>
      )}
    </main>
  );
}

export default RegisterPage;
