
import { useState } from "react";
import { Link } from "react-router-dom";
import { Mail } from "lucide-react";

import Button from "../../components/ui/Button";
import Card from "../../components/ui/Card";
import { forgotPassword } from "../../services/authService";

import "./auth-pages.css";

function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const handleSubmit = async (event) => {
    event.preventDefault();

    setError("");
    setSuccess("");

    try {
      setIsSubmitting(true);

      const response = await forgotPassword(email.trim().toLowerCase());

      setSuccess(
        response.message ||
        "If an eligible account exists, password reset instructions will be sent."
      );
    } catch (requestError) {
      setError(
        requestError.response?.data?.message ||
        "Unable to process your request. Please try again."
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
            <Mail size={15} />
            ACCOUNT RECOVERY
          </span>

          <h1>
            Forgot your
            <span> password?</span>
          </h1>

          <p>
            Enter the email address associated with your account.
            We'll send instructions if an eligible account exists.
          </p>
        </div>

        <Card padding="large" className="auth-card">
          <div className="auth-card__heading">
            <h2>Reset your password</h2>
            <p>We'll help you get back into your account.</p>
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

          <form onSubmit={handleSubmit} className="auth-form">
            <div className="auth-field">
              <label htmlFor="forgot-email">Email address</label>

              <input
                id="forgot-email"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                maxLength={254}
                required
              />
            </div>

            <Button
              type="submit"
              size="large"
              className="auth-submit"
              disabled={isSubmitting}
            >
              {isSubmitting ? "Sending..." : "Send reset instructions"}
            </Button>
          </form>

          <div className="auth-card__footer">
            Remember your password?{" "}
            <Link to="/login">Sign in</Link>
          </div>
        </Card>
      </section>
    </main>
  );
}

export default ForgotPasswordPage;
