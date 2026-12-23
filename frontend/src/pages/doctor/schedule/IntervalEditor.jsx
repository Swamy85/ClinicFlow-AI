import { Plus, Trash2 } from "lucide-react";

function IntervalEditor({
  label,
  intervals,
  onChange,
  disabled = false,
  addLabel = "Add period",
  emptyLabel = "No periods added.",
}) {
  const updateInterval = (index, field, value) => {
    onChange(
      intervals.map((interval, currentIndex) =>
        currentIndex === index ? { ...interval, [field]: value } : interval
      )
    );
  };

  const removeInterval = (index) => {
    onChange(intervals.filter((_, currentIndex) => currentIndex !== index));
  };

  return (
    <div className="doctor-schedule__intervals">
      <div className="doctor-schedule__intervals-heading">
        <span>{label}</span>
        <button
          type="button"
          className="doctor-schedule__text-button"
          onClick={() => onChange([...intervals, { startTime: "", endTime: "" }])}
          disabled={disabled}
        >
          <Plus size={14} aria-hidden="true" />
          {addLabel}
        </button>
      </div>

      {intervals.length === 0 ? (
        <p className="doctor-schedule__interval-empty">{emptyLabel}</p>
      ) : (
        <div className="doctor-schedule__interval-list">
          {intervals.map((interval, index) => (
            <div className="doctor-schedule__interval-row" key={`${label}-${index}`}>
              <label className="doctor-schedule__time-field">
                <span>Start</span>
                <input
                  type="time"
                  value={interval.startTime}
                  onChange={(event) =>
                    updateInterval(index, "startTime", event.target.value)
                  }
                  disabled={disabled}
                  aria-label={`${label} start time ${index + 1}`}
                />
              </label>
              <span className="doctor-schedule__time-separator" aria-hidden="true">to</span>
              <label className="doctor-schedule__time-field">
                <span>End</span>
                <input
                  type="time"
                  value={interval.endTime}
                  onChange={(event) =>
                    updateInterval(index, "endTime", event.target.value)
                  }
                  disabled={disabled}
                  aria-label={`${label} end time ${index + 1}`}
                />
              </label>
              <button
                type="button"
                className="doctor-schedule__icon-button"
                onClick={() => removeInterval(index)}
                disabled={disabled}
                aria-label={`Remove ${label.toLowerCase()} ${index + 1}`}
              >
                <Trash2 size={15} aria-hidden="true" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default IntervalEditor;
