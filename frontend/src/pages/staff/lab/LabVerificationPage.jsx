import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  FileText,
  RefreshCw,
  ShieldCheck,
  ShieldX,
} from "lucide-react";

import {
  getLabReportDocument,
  getLabVerificationQueue,
  verifyLabReport,
  verifyLabResult,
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
  ReportVerificationBadge,
  ResultStatusBadge,
} from "./LabComponents";
import {
  formatDateTime,
  getApiError,
  personName,
} from "./labUtils";
import {
  closePreviewWindow,
  openPreviewWindow,
  showBlobInWindow,
} from "../../../services/documentBlob";
import "../StaffPages.css";
import "./LabPages.css";

const emptyDecision = { type: null, item: null, decision: null, reason: "" };

function LabVerificationPage() {
  const [tab, setTab] = useState("results");
  const [results, setResults] = useState([]);
  const [reports, setReports] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [resultPage, setResultPage] = useState(1);
  const [reportPage, setReportPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retryKey, setRetryKey] = useState(0);
  const [decision, setDecision] = useState(emptyDecision);
  const [fieldError, setFieldError] = useState("");
  const [actionError, setActionError] = useState("");
  const [success, setSuccess] = useState("");
  const [busy, setBusy] = useState(false);
  const [documentBusy, setDocumentBusy] = useState(false);

  useEffect(() => {
    let isCurrent = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoading(true);
    setError("");

    getLabVerificationQueue({
      page: tab === "results" ? resultPage : reportPage,
      limit: 20,
    })
      .then((data) => {
        if (!isCurrent) return;
        setResults(data.results || []);
        setReports(data.reports || []);
        setPagination(data.pagination);
      })
      .catch((requestError) => {
        if (isCurrent) {
          setError(
            getApiError(
              requestError,
              "We could not load the verification queue.",
            ),
          );
        }
      })
      .finally(() => {
        if (isCurrent) setLoading(false);
      });

    return () => {
      isCurrent = false;
    };
  }, [tab, resultPage, reportPage, retryKey]);

  const retry = () => {
    setLoading(true);
    setRetryKey((value) => value + 1);
  };

  const refresh = () => {
    setRetryKey((value) => value + 1);
  };

  const openDecision = (type, item, nextDecision) => {
    setDecision({ type, item, decision: nextDecision, reason: "" });
    setFieldError("");
    setActionError("");
    setSuccess("");
  };

  const closeDecision = () => {
    if (busy) return;
    setDecision(emptyDecision);
    setFieldError("");
  };

  const submitDecision = async () => {
    if (!decision.type || !decision.item || busy) return;
    if (decision.decision === "rejected" && !decision.reason.trim()) {
      setFieldError("A rejection reason is required.");
      return;
    }

    setBusy(true);
    setFieldError("");
    setActionError("");
    try {
      const payload = {
        decision: decision.decision,
        reason: decision.reason.trim(),
      };
      if (decision.type === "result") {
        await verifyLabResult(decision.item.id, payload);
      } else {
        await verifyLabReport(decision.item.id, payload);
      }
      setSuccess(
        `${decision.type === "result" ? "Result" : "Report"} ${
          decision.decision === "approved" ? "approved" : "rejected"
        } successfully. Patient release remains a separate doctor action.`,
      );
      setDecision(emptyDecision);
      refresh();
    } catch (requestError) {
      setActionError(
        getApiError(requestError, "We could not record this verification."),
      );
    } finally {
      setBusy(false);
    }
  };

  const previewReport = async (report) => {
    if (documentBusy) return;
    const previewWindow = openPreviewWindow();
    setDocumentBusy(true);
    setActionError("");
    try {
      const result = await getLabReportDocument(report.id);
      showBlobInWindow(previewWindow, result.blob);
    } catch (requestError) {
      closePreviewWindow(previewWindow);
      setActionError(
        getApiError(requestError, "We could not open this report document."),
      );
    } finally {
      setDocumentBusy(false);
    }
  };

  const activeItems = tab === "results" ? results : reports;
  const activePagination = pagination
    ? tab === "results"
      ? {
          page: resultPage,
          pages: pagination.resultsPages,
          total: pagination.resultsTotal,
        }
      : {
          page: reportPage,
          pages: pagination.reportsPages,
          total: pagination.reportsTotal,
        }
    : null;

  return (
    <div className="staff-page">
      <LabHeader
        eyebrow="Verification workflow"
        title="Verification queue"
        subtitle="Review submitted results and uploaded reports. You cannot verify work you submitted yourself, and drafts are never eligible."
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

      <div className="lab-tabs" role="tablist" aria-label="Verification queue">
        <button
          type="button"
          role="tab"
          aria-selected={tab === "results"}
          className={tab === "results" ? "is-active" : ""}
          onClick={() => setTab("results")}
        >
          Results
          <span>{pagination?.resultsTotal ?? 0}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "reports"}
          className={tab === "reports" ? "is-active" : ""}
          onClick={() => setTab("reports")}
        >
          Reports
          <span>{pagination?.reportsTotal ?? 0}</span>
        </button>
      </div>

      {loading ? (
        <LabLoading label="Loading the verification queue..." />
      ) : error ? (
        <LabError title="We could not load verification" description={error} onRetry={retry} />
      ) : activeItems.length === 0 ? (
        <section className="staff-panel">
          <LabEmpty
            title={
              tab === "results"
                ? "No results awaiting verification"
                : "No reports awaiting verification"
            }
            description="Submitted results and uploaded reports will appear here for independent review."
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
                  <th scope="col">
                    {tab === "results" ? "Result" : "Report"}
                  </th>
                  <th scope="col">Submitted</th>
                  <th scope="col">Status</th>
                  <th scope="col">
                    <span className="lab-sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {tab === "results"
                  ? results.map((result) => (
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
                        <td>
                          {formatDateTime(result.submittedAt)}
                          <span className="lab-table__muted">
                            {result.submittedBy?.name || "Unknown"}
                          </span>
                        </td>
                        <td>
                          <ResultStatusBadge status={result.status} />
                        </td>
                        <td>
                          <div className="lab-row-actions">
                            <button
                              type="button"
                              className="staff-button staff-button--primary staff-button--small"
                              onClick={() => openDecision("result", result, "approved")}
                            >
                              <ShieldCheck size={12} aria-hidden="true" />
                              Approve
                            </button>
                            <button
                              type="button"
                              className="staff-button staff-button--danger staff-button--small"
                              onClick={() => openDecision("result", result, "rejected")}
                            >
                              <ShieldX size={12} aria-hidden="true" />
                              Reject
                            </button>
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
                    ))
                  : reports.map((report) => (
                      <tr key={report.id}>
                        <td>
                          <span className="lab-table__strong">
                            {report.order?.orderNumber || "Order unavailable"}
                          </span>
                          <span className="lab-table__muted">
                            {personName(report.order?.patient)}
                          </span>
                        </td>
                        <td>{report.testName || "Test unavailable"}</td>
                        <td>
                          <span className="lab-table__strong">
                            {report.reportTitle}
                          </span>
                          <span className="lab-table__muted">
                            {report.labName || "Laboratory"}
                          </span>
                        </td>
                        <td>
                          {formatDateTime(report.uploadedAt)}
                          <span className="lab-table__muted">
                            {report.uploadedBy?.name || "Unknown"}
                          </span>
                        </td>
                        <td>
                          <ReportVerificationBadge
                            status={report.verificationStatus}
                          />
                        </td>
                        <td>
                          <div className="lab-row-actions">
                            <button
                              type="button"
                              className="staff-button staff-button--secondary staff-button--small"
                              onClick={() => previewReport(report)}
                              disabled={documentBusy}
                            >
                              <FileText size={12} aria-hidden="true" />
                              View
                            </button>
                            <button
                              type="button"
                              className="staff-button staff-button--primary staff-button--small"
                              onClick={() => openDecision("report", report, "approved")}
                            >
                              <ShieldCheck size={12} aria-hidden="true" />
                              Approve
                            </button>
                            <button
                              type="button"
                              className="staff-button staff-button--danger staff-button--small"
                              onClick={() => openDecision("report", report, "rejected")}
                            >
                              <ShieldX size={12} aria-hidden="true" />
                              Reject
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
              </tbody>
            </table>
          </div>
          <Pagination
            pagination={activePagination}
            label={tab}
            onPageChange={(nextPage) =>
              tab === "results" ? setResultPage(nextPage) : setReportPage(nextPage)
            }
          />
        </section>
      )}

      <LabConfirmDialog
        open={Boolean(decision.item)}
        title={`${decision.decision === "approved" ? "Approve" : "Reject"} ${
          decision.type === "result" ? "laboratory result" : "laboratory report"
        }`}
        description={
          decision.decision === "approved"
            ? "Approval confirms the submitted data is correct. Releasing it to the patient remains a separate doctor action."
            : "A rejection reason is required and will be shown to the staff member who submitted the work."
        }
        confirmLabel={decision.decision === "approved" ? "Approve" : "Reject"}
        tone={decision.decision === "approved" ? "primary" : "danger"}
        busy={busy}
        onConfirm={submitDecision}
        onCancel={closeDecision}
      >
        {actionError && <InlineNotice tone="error">{actionError}</InlineNotice>}
        {decision.item && (
          <div className="lab-decision-summary">
            <strong>
              {decision.type === "result"
                ? decision.item.testName || "Laboratory result"
                : decision.item.reportTitle}
            </strong>
            <span>
              {decision.item.order?.orderNumber || "Order unavailable"} -{" "}
              {personName(decision.item.order?.patient)}
            </span>
          </div>
        )}
        <Field
          label="Reason"
          htmlFor="lab-verification-reason"
          hint={
            decision.decision === "rejected"
              ? "Required for rejection"
              : "Optional"
          }
          required={decision.decision === "rejected"}
          error={fieldError}
        >
          <textarea
            id="lab-verification-reason"
            rows={3}
            value={decision.reason}
            onChange={(event) => {
              setDecision((current) => ({
                ...current,
                reason: event.target.value,
              }));
              setFieldError("");
            }}
          />
        </Field>
      </LabConfirmDialog>
    </div>
  );
}

export default LabVerificationPage;
