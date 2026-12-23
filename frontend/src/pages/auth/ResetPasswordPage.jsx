
import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { KeyRound, Eye, EyeOff } from "lucide-react";

import Button from "../../components/ui/Button";
import Card from "../../components/ui/Card";
import { resetPassword } from "../../services/authService";

import "./auth-pages.css";

function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token");

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const handleSubmit = async (event) => {
    event.preventDefault();

    setError("");
    setSuccess("");

    if (!token) {
      setError("The password reset link is missing its token.");
      return;
    }

    if (password.length < 8) {
      setError("Password must contain at least 8 characters.");
      return;
    }

    if (new TextEncoder().encode(password).length > 72) {
      setError("Password must not exceed 72 UTF-8 bytes.");
      return;
    }

    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    try {
      setIsSubmitting(true);

      const response = await resetPassword({
        token,
        newPassword: password,
      });

      setSuccess(
        response.message || "Your password has been reset successfully."
      );

      setPassword("");
      setConfirmPassword("");
    } catch (requestError) {
      setError(
        requestError.response?.data?.message ||
        "Unable to reset your password. The link may have expired."
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <main className="auth-page">
      <section className="auth-page__container">
        <div className="auth-page__intro">
          <span className="auth-page__eyebrow">
            <KeyRound size={15} />
            SECURE PASSWORD RESET
          </span>

          <h1>
            Create a new
            <span> password.</span>
          </h1>

          <p>
            Choose a new password to secure your ClinicFlow AI account.
          </p>
        </div>

        <Card padding="large" className="auth-card">
          <div className="auth-card__heading">
            <h2>New password</h2>
            <p>Enter and confirm your new password.</p>
          </div>

          {error && (
            <div className="auth-message auth-message--error" role="alert">
              {error}
            </div>
          )}

          {success && (
            <div className="auth-message auth-message--success" role="status">
              {success}
            </div>
          )}

          {!success && (
            <form onSubmit={handleSubmit} className="auth-form">
              <div className="auth-field">
                <label htmlFor="reset-password">New password</label>

                <div className="auth-password-input">
                  <input
                    id="reset-password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="new-password"
                    placeholder="Enter new password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    minLength={8}
                    required
                  />

                  <button
                    type="button"
                    className="auth-password-toggle"
                    onClick={() => setShowPassword((value) => !value)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                  >
                    {showPassword ? <EyeOff size={19} /> : <Eye size={19} />}
                  </button>
                </div>

                <span className="auth-field__hint">
                  Minimum 8 characters, maximum 72 UTF-8 bytes.
                </span>
              </div>

              <div className="auth-field">
                <label htmlFor="reset-confirm-password">
                  Confirm new password
                </label>

                <input
                  id="reset-confirm-password"
                  type="password"
                  autoComplete="new-password"
                  placeholder="Re-enter new password"
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  required
                />
              </div>

              <Button
                type="submit"
                size="large"
                className="auth-submit"
                disabled={isSubmitting || !token}
              >
                {isSubmitting ? "Updating password..." : "Reset password"}
              </Button>
            </form>
          )}

          <div className="auth-card__footer">
            <Link to="/login">
              {success ? "Continue to sign in" : "Back to sign in"}
            </Link>
          </div>
        </Card>
      </section>
    </main>
  );
}

export default ResetPasswordPage;
