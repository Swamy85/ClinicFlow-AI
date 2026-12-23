
import { useEffect, useRef, useState } from "react";
import {
  Link,
  useSearchParams,
} from "react-router-dom";
import {
  CheckCircle2,
  MailCheck,
  XCircle,
} from "lucide-react";

import Button from "../../components/ui/Button";
import Card from "../../components/ui/Card";
import { verifyEmail } from "../../services/authService";

import "./auth-pages.css";

function VerifyEmailPage() {
  const [searchParams] = useSearchParams();

  const token = searchParams.get("token");
  const requestedRedirect = searchParams.get("redirect");

  // Only allow internal application destinations.
  const safeRedirect =
    requestedRedirect?.startsWith("/") &&
    !requestedRedirect.startsWith("//")
      ? requestedRedirect
      : null;

  const loginLink = safeRedirect
    ? `/login?redirect=${encodeURIComponent(safeRedirect)}`
    : "/login";

  const [status, setStatus] = useState("loading");
  const [message, setMessage] = useState("");
  const displayStatus = token ? status : "error";
  const displayMessage = token
    ? message
    : "The verification link is missing its token.";

  const verificationRequest = useRef(null);

  useEffect(() => {
    let isMounted = true;

    if (!token) {
      return undefined;
    }

    // React Strict Mode runs effects twice in development. Reuse the first
    // request so the active effect still receives its result after cleanup.
    if (verificationRequest.current?.token !== token) {
      verificationRequest.current = {
        token,
        promise: verifyEmail(token),
      };
    }

    verificationRequest.current.promise
      .then((response) => {
        if (!isMounted) return;

        setStatus("success");
        setMessage(response.message || "Your email has been verified.");
      })
      .catch((error) => {
        if (!isMounted) return;

        setStatus("error");
        setMessage(
          error.response?.data?.message ||
            (error.code === "ECONNABORTED" || !error.response
              ? "We could not reach the verification service. Check your connection and try the link again."
              : "This verification link is invalid or has expired.")
        );
      });

    return () => {
      isMounted = false;
    };
  }, [token]);

  return (
    <main className="auth-page">
      <section className="auth-page__container">
        <Card
          padding="large"
          className="auth-card auth-result-card"
        >
          {displayStatus === "loading" && (
            <>
              <div className="auth-result-icon">
                <MailCheck size={32} />
              </div>

              <h2>Verifying your email</h2>

              <p>
                Please wait while we verify your account.
              </p>

              <div className="auth-loading__spinner" />
            </>
          )}

          {displayStatus === "success" && (
            <>
              <div className="auth-result-icon auth-result-icon--success">
                <CheckCircle2 size={36} />
              </div>

              <h2>Email verified!</h2>

              <p>{displayMessage}</p>

              {safeRedirect && (
                <p>
                  Your appointment selection is ready.
                  Sign in to continue booking.
                </p>
              )}

              <Link
                to={loginLink}
                className="auth-result-link"
              >
                <Button size="large">
                  Continue to sign in
                </Button>
              </Link>
            </>
          )}

          {displayStatus === "error" && (
            <>
              <div className="auth-result-icon auth-result-icon--error">
                <XCircle size={36} />
              </div>

              <h2>Verification unsuccessful</h2>

              <p role="alert">{displayMessage}</p>

              <Link
                to={loginLink}
                className="auth-result-link"
              >
                <Button variant="outline" size="large">
                  Return to sign in
                </Button>
              </Link>
            </>
          )}
        </Card>
      </section>
    </main>
  );
}

export default VerifyEmailPage;
