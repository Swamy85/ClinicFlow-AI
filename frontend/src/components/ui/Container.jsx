
function Container({
  children,
  size = "default",
  className = "",
}) {
  const containerClasses = [
    "ui-container",
    `ui-container--${size}`,
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div className={containerClasses}>
      {children}
    </div>
  );
}

export default Container;
