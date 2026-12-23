
import { Link } from "react-router-dom";
import "./Logo.css";

function Logo({
  size = "medium",
  variant = "default",
  showTagline = false,
  href = "/",
  className = "",
}) {
  const logoClasses = [
    "brand-logo",
    `brand-logo--${size}`,
    `brand-logo--${variant}`,
    className,
  ]
    .filter(Boolean)
    .join(" ");

  const logoImage =
    variant === "light"
      ? "/clinicflow-marklight.svg"
      : "/clinicflow-mark.svg";

  return (
    <Link
      to={href}
      className={logoClasses}
      aria-label="ClinicFlow AI home"
    >
      <img
        src={logoImage}
        className="brand-logo__icon"
        alt=""
        aria-hidden="true"
      />

      <span className="brand-logo__content">
        <span className="brand-logo__name">
          ClinicFlow <span>AI</span>
        </span>

        {showTagline && (
          <span className="brand-logo__tagline">
            Healthcare, connected.
          </span>
        )}
      </span>
    </Link>
  );
}

export default Logo;
