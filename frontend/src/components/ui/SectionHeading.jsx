
function SectionHeading({
  eyebrow,
  title,
  description,
  align = "center",
  className = "",
}) {
  return (
    <div
      className={[
        "ui-section-heading",
        `ui-section-heading--${align}`,
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      {eyebrow && (
        <span className="ui-section-heading__eyebrow">
          {eyebrow}
        </span>
      )}

      <h2 className="ui-section-heading__title">
        {title}
      </h2>

      {description && (
        <p className="ui-section-heading__description">
          {description}
        </p>
      )}
    </div>
  );
}

export default SectionHeading;
