
function Button({
  children,
  variant = "primary",
  size = "medium",
  type = "button",
  className = "",
  disabled = false,
  ...props
}) {
  const buttonClasses = [
    "ui-button",
    `ui-button--${variant}`,
    `ui-button--${size}`,
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <button
      {...props}
      type={type}
      className={buttonClasses}
      disabled={disabled}
    >
      {children}
    </button>
  );
}

export default Button;
