import { useEffect, useState } from "react";
import { Link, useOutletContext } from "react-router-dom";
import { ArrowRight, Pencil, RefreshCw, Search, Send } from "lucide-react";

import {
  amendLabResult,
  listLabResults,
  submitLabResult,
  updateLabResult,
} from "../../../services/labService";
import {
  Field,
  InlineNotice,
  LabConfirmDialog,
  LabEmpty,
  LabError,
  LabHeader,
  LabLoading,
  Pagination,
  ResultStatusBadge,
} from "./LabComponents";
import {
  formatDateTime,
  getApiError,
  getFieldErrors,
  personName,
} from "./labUtils";
import "../StaffPages.css";
import "./LabPages.css";

const STATUS_FILTERS = [
  { value: "current", label: "Current versions" },
  { value: "draft", label: "Draft" },
  { value: "submitted", label: "Awaiting verification" },
  { value: "approved", label: "Approved" },
  { value: "rejected", label: "Rejected" },
];

const RESULT_TYPES = [
  { value: "numeric", label: "Numeric" },
  { value: "text", label: "Text" },
  { value: "qualitative", label: "Qualitative" },
];

const emptyForm = {
  resultType: "numeric",
  value: "",
  unit: "",
  referenceRange: "",
  observations: "",
};

function validateForm(form) {
  const errors = {};
  if (!form.value.trim()) errors.value = "Enter the result value.";
  if (form.resultType === "numeric" && !Number.isFinite(Number(form.value))) {
    errors.value = "Numeric results must contain a valid number.";
  }
  if (form.resultType === "qualitative" && form.value.length > 120) {
    errors.value = "Qualitative results cannot exceed 120 characters.";
  }
  if (form.unit.length > 50) errors.unit = "Unit cannot exceed 50 characters.";
  if (form.referenceRange.length > 200) {
    errors.referenceRange = "Reference range cannot exceed 200 characters.";
  }
  if (form.observations.length > 2000) {
    errors.observations = "Observations cannot exceed 2000 characters.";
  }
  return errors;
}

function LabResultsPage() {
  const { profile } = useOutletContext();
  const [results, setResults] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [status, setStatus] = useState("current");
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retryKey, setRetryKey] = useState(0);
  const [editor, setEditor] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [fieldErrors, setFieldErrors] = useState({});
  const [actionError, setActionError] = useState("");
  const [success, setSuccess] = useState("");
  const [busy, setBusy] = useState(false);
  const [submitting, setSubmitting] = useState(null);
  const [submitTarget, setSubmitTarget] = useState(null);

  useEffect(() => {
    let isCurrent = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoading(true);
    setError("");

    listLabResults({ status, q: query, page, limit: 20 })
      .then((result) => {
        if (!isCurrent) return;
        setResults(result.results || []);
        setPagination(result.pagination);
      })
      .catch((requestError) => {
        if (isCurrent) {
          setError(
            getApiError(requestError, "We could not load laboratory results."),
          );
        }
      })
      .finally(() => {
        if (isCurrent) setLoading(false);
      });

    return () => {
      isCurrent = false;
    };
  }, [status, query, page, retryKey]);

  const retry = () => {
    setLoading(true);
    setRetryKey((value) => value + 1);
  };

  const refresh = () => {
    setRetryKey((value) => value + 1);
  };

  const openEditor = (result, mode) => {
    setEditor({ result, mode });
    setForm({
      resultType: result.resultType || "numeric",
      value: result.value || "",
      unit: result.unit || "",
      referenceRange: result.referenceRange || "",
      observations: result.observations || "",
    });
    setFieldErrors({});
    setActionError("");
    setSuccess("");
  };

  const closeEditor = () => {
    if (busy) return;
    setEditor(null);
    setFieldErrors({});
    setActionError("");
  };

  const updateField = (field, value) => {
    setForm((current) => ({ ...current, [field]: value }));
    setFieldErrors((current) => {
      if (!current[field]) return current;
      const next = { ...current };
      delete next[field];
      return next;
    });
  };

  const saveEditor = async () => {
    if (!editor || busy) return;
    const errors = validateForm(form);
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setBusy(true);
    setActionError("");
    try {
      const payload = {
        resultType: form.resultType,
        value: form.value.trim(),
        unit: form.unit.trim(),
        referenceRange: form.referenceRange.trim(),
        observations: form.observations.trim(),
      };
      if (editor.mode === "amend") {
        await amendLabResult(editor.result.id, payload);
        setSuccess(
          "Amendment draft created. Review the new version and submit it for verification.",
        );
      } else {
        await updateLabResult(editor.result.id, payload);
        setSuccess("Draft result updated.");
      }
      setEditor(null);
      refresh();
    } catch (requestError) {
      setFieldErrors(getFieldErrors(requestError));
      setActionError(
        getApiError(requestError, "We could not save this result draft."),
      );
    } finally {
      setBusy(false);
    }
  };

  const confirmSubmit = async () => {
    if (!submitTarget) return;
    const target = submitTarget;
    setSubmitting(target.id);
    setActionError("");
    setSuccess("");
    try {
      await submitLabResult(target.id);
      setSuccess("Result submitted for verification. It can no longer be edited.");
      setSubmitTarget(null);
      refresh();
    } catch (requestError) {
      setActionError(
        getApiError(requestError, "We could not submit this result."),
      );
    } finally {
      setSubmitting(null);
    }
  };

  const canEdit = (result) =>
    result.status === "draft" &&
    String(result.enteredBy?.id) === String(profile?.id);

  return (
    <div className="staff-page">
      <LabHeader
        eyebrow="Result entry"
        title="Laboratory results"
        subtitle="Drafts are private to the technician who created them. Submitted results await independent verification; approved results can only be amended."
      >
        <button
          type="button"
          className="staff-button staff-button--secondary"
          onClick={retry}
          disabled={loading}
        >
          <RefreshCw size={14} aria-hidden="true" />
          Refresh
        </button>
      </LabHeader>

      {success && <InlineNotice tone="success">{success}</InlineNotice>}
      {actionError && <InlineNotice tone="error">{actionError}</InlineNotice>}

      <section className="staff-panel lab-toolbar">
        <form
          className="lab-searchbar"
          role="search"
          onSubmit={(event) => {
            event.preventDefault();
            setPage(1);
            setQuery(search.trim());
          }}
        >
          <div className="lab-search-input">
            <Search size={16} aria-hidden="true" />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search by order number or patient"
              aria-label="Search laboratory results"
            />
          </div>
          <button type="submit" className="staff-button staff-button--primary">
            Search
          </button>
        </form>

        <div className="lab-filter-row">
          <label className="lab-compact-field">
            <span>Result status</span>
            <select
              value={status}
              onChange={(event) => {
                setStatus(event.target.value);
                setPage(1);
              }}
            >
              {STATUS_FILTERS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
        </div>
      </section>

      {loading ? (
        <LabLoading label="Loading laboratory results..." />
      ) : error ? (
        <LabError title="We could not load results" description={error} onRetry={retry} />
      ) : results.length === 0 ? (
        <section className="staff-panel">
          <LabEmpty
            title="No results match this view"
            description="Enter results from an order once its sample has completed processing."
          />
        </section>
      ) : (
        <section className="staff-panel">
          <div className="lab-table-wrap">
            <table className="lab-table">
              <thead>
                <tr>
                  <th scope="col">Order / patient</th>
                  <th scope="col">Test</th>
                  <th scope="col">Result</th>
                  <th scope="col">Version</th>
                  <th scope="col">Status</th>
                  <th scope="col">Entered by</th>
                  <th scope="col">Updated</th>
                  <th scope="col">
                    <span className="lab-sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {results.map((result) => (
                  <tr key={result.id}>
                    <td>
                      <span className="lab-table__strong">
                        {result.order?.orderNumber || "Order unavailable"}
                      </span>
                      <span className="lab-table__muted">
                        {personName(result.order?.patient)}
                      </span>
                    </td>
                    <td>{result.testName || "Test unavailable"}</td>
                    <td>
                      <span className="lab-table__strong">
                        {result.value}
                        {result.unit ? ` ${result.unit}` : ""}
                      </span>
                      <span className="lab-table__muted">
                        {result.referenceRange
                          ? `Ref: ${result.referenceRange}`
                          : result.resultType}
                      </span>
                    </td>
                    <td>v{result.version}</td>
                    <td>
                      <ResultStatusBadge status={result.status} />
                    </td>
                    <td>{result.enteredBy?.name || "Unknown"}</td>
                    <td>{formatDateTime(result.updatedAt)}</td>
                    <td>
                      <div className="lab-row-actions">
                        {canEdit(result) && (
                          <>
                            <button
                              type="button"
                              className="staff-button staff-button--secondary staff-button--small"
                              onClick={() => openEditor(result, "edit")}
                            >
                              <Pencil size={12} aria-hidden="true" />
                              Edit
                            </button>
                            <button
                              type="button"
                              className="staff-button staff-button--primary staff-button--small"
                              onClick={() => {
                                setActionError("");
                                setSuccess("");
                                setSubmitTarget(result);
                              }}
                              disabled={submitting === result.id}
                            >
                              <Send size={12} aria-hidden="true" />
                              {submitting === result.id
                                ? "Submitting..."
                                : "Submit"}
                            </button>
                          </>
                        )}
                        {result.status === "approved" && result.isCurrent && (
                          <button
                            type="button"
                            className="staff-button staff-button--secondary staff-button--small"
                            onClick={() => openEditor(result, "amend")}
                          >
                            <Pencil size={12} aria-hidden="true" />
                            Amend
                          </button>
                        )}
                        {result.orderId && (
                          <Link
                            className="staff-panel__link"
                            to={`/staff/lab/orders/${result.orderId}`}
                          >
                            Order
                            <ArrowRight size={12} aria-hidden="true" />
                          </Link>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination
            pagination={pagination}
            label="results"
            onPageChange={(nextPage) => setPage(nextPage)}
          />
        </section>
      )}

      <LabConfirmDialog
        open={Boolean(editor)}
        title={
          editor?.mode === "amend"
            ? "Amend approved result"
            : "Edit result draft"
        }
        description={
          editor?.mode === "amend"
            ? "Saving creates a new version and supersedes the current approved version. The new draft must be submitted and independently verified before release."
            : "Only you can edit this draft. Changes are saved to the same draft version."
        }
        confirmLabel={editor?.mode === "amend" ? "Create amendment" : "Save draft"}
        tone="primary"
        busy={busy}
        onConfirm={saveEditor}
        onCancel={closeEditor}
      >
        {actionError && <InlineNotice tone="error">{actionError}</InlineNotice>}
        <div className="lab-form-grid">
          <Field label="Result type" htmlFor="lab-result-type" required>
            <select
              id="lab-result-type"
              value={form.resultType}
              onChange={(event) => updateField("resultType", event.target.value)}
            >
              {RESULT_TYPES.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </Field>

          <Field
            label="Value"
            htmlFor="lab-result-value"
            required
            error={fieldErrors.value}
          >
            <input
              id="lab-result-value"
              type="text"
              value={form.value}
              onChange={(event) => updateField("value", event.target.value)}
            />
          </Field>

          <Field label="Unit" htmlFor="lab-result-unit" error={fieldErrors.unit}>
            <input
              id="lab-result-unit"
              type="text"
              value={form.unit}
              onChange={(event) => updateField("unit", event.target.value)}
            />
          </Field>

          <Field
            label="Reference range"
            htmlFor="lab-result-range"
            error={fieldErrors.referenceRange}
          >
            <input
              id="lab-result-range"
              type="text"
              value={form.referenceRange}
              onChange={(event) =>
                updateField("referenceRange", event.target.value)
              }
            />
          </Field>
        </div>

        <Field
          label="Observations"
          htmlFor="lab-result-observations"
          error={fieldErrors.observations}
        >
          <textarea
            id="lab-result-observations"
            rows={3}
            value={form.observations}
            onChange={(event) => updateField("observations", event.target.value)}
          />
        </Field>
      </LabConfirmDialog>

      <LabConfirmDialog
        open={Boolean(submitTarget)}
        title="Submit result for verification"
        description="This draft will be locked and sent for independent verification. It cannot be edited after submission."
        confirmLabel="Submit result"
        busy={Boolean(submitting)}
        onConfirm={confirmSubmit}
        onCancel={() => !submitting && setSubmitTarget(null)}
      >
        {actionError && <InlineNotice tone="error">{actionError}</InlineNotice>}
      </LabConfirmDialog>
    </div>
  );
}

export default LabResultsPage;
