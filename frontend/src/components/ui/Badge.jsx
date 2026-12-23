
function Badge({
  children,
  variant = "success",
  className = "",
}) {
  return (
    <span
      className={[
        "ui-badge",
        `ui-badge--${variant}`,
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      {children}
    </span>
  );
}

export default Badge;
