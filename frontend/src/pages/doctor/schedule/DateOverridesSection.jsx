import { useEffect, useMemo, useState } from "react";
import {
  CalendarDays,
  CheckCircle2,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  X,
} from "lucide-react";

import { updateDoctorAvailability } from "../../../services/doctorProfileService";
import ConflictNotice from "./ConflictNotice";
import IntervalEditor from "./IntervalEditor";
import {
  formatDate,
  formatPeriods,
  getConflicts,
  getScheduleErrorMessage,
  toOverrideDraft,
  toOverridesPayload,
  validateOverride,
} from "./scheduleUtils";

const normalize = (overrides) => toOverridesPayload(overrides);

function DateOverridesSection({ availability, onSaved, onDirtyChange }) {
  const [overrides, setOverrides] = useState(() =>
    normalize(availability?.dateOverrides || [])
  );
  const [editor, setEditor] = useState(null);
  const [editorErrors, setEditorErrors] = useState([]);
  const [baseline, setBaseline] = useState(() =>
    JSON.stringify(normalize(availability?.dateOverrides || []))
  );
  const [formError, setFormError] = useState("");
  const [conflicts, setConflicts] = useState([]);
  const [conflictMessage, setConflictMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  const isDirty = useMemo(
    () => JSON.stringify(normalize(overrides)) !== baseline,
    [baseline, overrides]
  );

  useEffect(() => {
    onDirtyChange("overrides", isDirty);
  }, [isDirty, onDirtyChange]);

  const resetDraft = () => {
    const next = normalize(availability?.dateOverrides || []);
    setOverrides(next);
    setBaseline(JSON.stringify(next));
    setEditor(null);
    setEditorErrors([]);
    setFormError("");
    setConflicts([]);
    setConflictMessage("");
    setSuccessMessage("");
  };

  const beginAdd = () => {
    setEditor({ index: null, draft: toOverrideDraft() });
    setEditorErrors([]);
    setSuccessMessage("");
  };

  const beginEdit = (index) => {
    setEditor({ index, draft: toOverrideDraft(overrides[index]) });
    setEditorErrors([]);
    setSuccessMessage("");
  };

  const updateEditor = (patch) => {
    setEditor((current) =>
      current ? { ...current, draft: { ...current.draft, ...patch } } : current
    );
    setEditorErrors([]);
  };

  const applyEditor = () => {
    if (!editor) return;
    const errors = validateOverride(editor.draft, overrides, editor.index);
    setEditorErrors(errors);
    if (errors.length > 0) return;

    setOverrides((current) => {
      const normalized = normalize([editor.draft])[0];
      if (editor.index === null) return [...current, normalized];
      return current.map((item, index) =>
        index === editor.index ? normalized : item
      );
    });
    setEditor(null);
    setSuccessMessage("");
  };

  const removeOverride = (index) => {
    setOverrides((current) =>
      current.filter((_, currentIndex) => currentIndex !== index)
    );
    if (editor?.index === index) setEditor(null);
    setSuccessMessage("");
  };

  const handleSave = async () => {
    setFormError("");
    setConflicts([]);
    setConflictMessage("");
    setSuccessMessage("");

    for (const [index, override] of overrides.entries()) {
      const errors = validateOverride(override, overrides, index);
      if (errors.length > 0) {
        setFormError(errors[0]);
        return;
      }
    }

    setIsSaving(true);
    try {
      const data = await updateDoctorAvailability({
        dateOverrides: toOverridesPayload(overrides),
      });
      const next = normalize(data?.availability?.dateOverrides || overrides);
      setOverrides(next);
      setBaseline(JSON.stringify(next));
      setEditor(null);
      onSaved(data);
      setSuccessMessage(
        "Date overrides saved. Overrides take precedence over weekly hours."
      );
    } catch (error) {
      const errorConflicts = getConflicts(error);
      if (errorConflicts.length > 0) {
        setConflicts(errorConflicts);
        setConflictMessage(getScheduleErrorMessage(error));
      } else {
        setFormError(getScheduleErrorMessage(error));
      }
    } finally {
      setIsSaving(false);
    }
  };

  const sortedOverrides = overrides
    .map((override, index) => ({ override, index }))
    .sort((a, b) => a.override.date.localeCompare(b.override.date));

  return (
    <section className="doctor-schedule__card" aria-labelledby="date-overrides-title">
      <div className="doctor-schedule__card-heading">
        <span className="doctor-schedule__icon" aria-hidden="true">
          <CalendarDays size={20} />
        </span>
        <div>
          <h2 id="date-overrides-title">Date-specific overrides</h2>
          <p>
            Special hours or full-day closures for a single date. An override always
            takes precedence over your weekly schedule for that date.
          </p>
        </div>
        <button
          type="button"
          className="doctor-schedule__button doctor-schedule__button--secondary"
          onClick={beginAdd}
          disabled={isSaving}
        >
          <Plus size={15} aria-hidden="true" />
          Add override
        </button>
      </div>

      {successMessage && (
        <p className="doctor-schedule__success" role="status">
          <CheckCircle2 size={16} aria-hidden="true" />
          {successMessage}
        </p>
      )}

      {formError && (
        <div className="doctor-schedule__form-error" role="alert">
          {formError}
        </div>
      )}

      <ConflictNotice message={conflictMessage} conflicts={conflicts} />

      {editor && (
        <div className="doctor-schedule__editor">
          <div className="doctor-schedule__editor-heading">
            <strong>{editor.index === null ? "New date override" : "Edit date override"}</strong>
            <button
              type="button"
              className="doctor-schedule__icon-button"
              onClick={() => setEditor(null)}
              aria-label="Close override editor"
            >
              <X size={16} aria-hidden="true" />
            </button>
          </div>

          <div className="doctor-schedule__editor-grid">
            <label className="doctor-schedule__field">
              <span>Date</span>
              <input
                type="date"
                value={editor.draft.date}
                onChange={(event) => updateEditor({ date: event.target.value })}
                disabled={isSaving}
              />
            </label>

            <label className="doctor-schedule__switch doctor-schedule__switch--inline">
              <input
                type="checkbox"
                checked={editor.draft.isAvailable}
                onChange={(event) =>
                  updateEditor({ isAvailable: event.target.checked })
                }
                disabled={isSaving}
              />
              <span className="doctor-schedule__switch-track" aria-hidden="true" />
              <span>
                {editor.draft.isAvailable
                  ? "Special working hours"
                  : "Unavailable for the full day"}
              </span>
            </label>
          </div>

          {editor.draft.isAvailable && (
            <div className="doctor-schedule__editor-periods">
              <IntervalEditor
                label="Override working hours"
                intervals={editor.draft.workingHours}
                onChange={(workingHours) => updateEditor({ workingHours })}
                disabled={isSaving}
              />
              <IntervalEditor
                label="Override breaks"
                intervals={editor.draft.breaks}
                onChange={(breaks) => updateEditor({ breaks })}
                disabled={isSaving}
                addLabel="Add break"
                emptyLabel="No breaks added."
              />
            </div>
          )}

          <label className="doctor-schedule__field">
            <span>Reason (optional)</span>
            <input
              type="text"
              value={editor.draft.reason}
              maxLength={200}
              placeholder="e.g. Special clinic, personal appointment"
              onChange={(event) => updateEditor({ reason: event.target.value })}
              disabled={isSaving}
            />
          </label>

          {editorErrors.length > 0 && (
            <ul className="doctor-schedule__day-errors">
              {editorErrors.map((error) => (
                <li key={error}>{error}</li>
              ))}
            </ul>
          )}

          <div className="doctor-schedule__actions doctor-schedule__actions--compact">
            <button
              type="button"
              className="doctor-schedule__button doctor-schedule__button--primary"
              onClick={applyEditor}
              disabled={isSaving}
            >
              Apply override
            </button>
            <button
              type="button"
              className="doctor-schedule__button doctor-schedule__button--secondary"
              onClick={() => setEditor(null)}
              disabled={isSaving}
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {sortedOverrides.length === 0 ? (
        <div className="doctor-schedule__empty" role="status">
          <CalendarDays size={20} aria-hidden="true" />
          <div>
            <strong>No date overrides configured.</strong>
            <p>Your weekly schedule applies to every date until you add an override.</p>
          </div>
        </div>
      ) : (
        <ul className="doctor-schedule__override-list">
          {sortedOverrides.map(({ override, index }) => (
            <li className="doctor-schedule__override" key={override.date}>
              <div className="doctor-schedule__override-main">
                <strong>{formatDate(override.date)}</strong>
                <span
                  className={`doctor-schedule__pill${
                    override.isAvailable ? " is-open" : " is-closed"
                  }`}
                >
                  {override.isAvailable ? "Special hours" : "Unavailable"}
                </span>
                {override.isAvailable && (
                  <p>
                    Hours: {formatPeriods(override.workingHours)} · Breaks:{" "}
                    {formatPeriods(override.breaks)}
                  </p>
                )}
                {override.reason && <small>{override.reason}</small>}
              </div>
              <div className="doctor-schedule__override-actions">
                <button
                  type="button"
                  className="doctor-schedule__icon-button"
                  onClick={() => beginEdit(index)}
                  disabled={isSaving}
                  aria-label={`Edit override for ${override.date}`}
                >
                  <Pencil size={15} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className="doctor-schedule__icon-button"
                  onClick={() => removeOverride(index)}
                  disabled={isSaving}
                  aria-label={`Remove override for ${override.date}`}
                >
                  <Trash2 size={15} aria-hidden="true" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <div className="doctor-schedule__actions">
        <button
          type="button"
          className="doctor-schedule__button doctor-schedule__button--primary"
          onClick={handleSave}
          disabled={isSaving || !isDirty}
        >
          <Save size={16} aria-hidden="true" />
          {isSaving ? "Saving overrides…" : "Save date overrides"}
        </button>
        <button
          type="button"
          className="doctor-schedule__button doctor-schedule__button--secondary"
          onClick={resetDraft}
          disabled={isSaving || !isDirty}
        >
          <RotateCcw size={16} aria-hidden="true" />
          Reset changes
        </button>
        {isDirty && (
          <span className="doctor-schedule__dirty-hint">Unsaved changes</span>
        )}
      </div>
    </section>
  );
}

export default DateOverridesSection;
