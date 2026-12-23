
function Card({
  children,
  padding = "medium",
  hover = false,
  className = "",
}) {
  const cardClasses = [
    "ui-card",
    `ui-card--${padding}`,
    hover ? "ui-card--hover" : "",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <article className={cardClasses}>
      {children}
    </article>
  );
}

export default Card;
