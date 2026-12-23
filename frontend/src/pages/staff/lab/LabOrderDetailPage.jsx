import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useParams, useOutletContext } from "react-router-dom";
import {
  ArrowLeft,
  CheckCircle2,
  ClipboardList,
  FileText,
  FlaskConical,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Send,
  ShieldCheck,
  Upload,
} from "lucide-react";

import {
  collectLabSample,
  completeLabProcessing,
  createLabResult,
  getLabOrder,
  getLabReportDocument,
  startLabProcessing,
  submitLabResult,
  updateLabResult,
  updateLabSampleStatus,
  uploadLabReport,
} from "../../../services/labService";
import {
  Field,
  InlineNotice,
  LabConfirmDialog,
  LabEmpty,
  LabError,
  LabHeader,
  LabLoading,
  OrderStatusBadge,
  PriorityBadge,
  ReportReleaseBadge,
  ReportVerificationBadge,
  ResultStatusBadge,
  SampleStatusBadge,
} from "./LabComponents";
import {
  doctorName,
  formatDateTime,
  getApiError,
  latestSampleForTest,
  localInputToIso,
  personName,
  toDateTimeLocal,
  currentResultForTest,
} from "./labUtils";
import {
  closePreviewWindow,
  openPreviewWindow,
  showBlobInWindow,
} from "../../../services/documentBlob";
import "../StaffPages.css";
import "./LabPages.css";

const SAMPLE_TYPES = [
  "blood",
  "urine",
  "stool",
  "sputum",
  "swab",
  "tissue",
  "csf",
  "other",
];

const RESULT_TYPES = [
  { value: "numeric", label: "Numeric" },
  { value: "text", label: "Text" },
  { value: "qualitative", label: "Qualitative" },
];

const emptySampleForm = {
  sampleType: "blood",
  collectedAt: "",
  notes: "",
};

const emptyStatusForm = { status: "received", reason: "" };

const emptyResultForm = {
  resultType: "numeric",
  value: "",
  unit: "",
  referenceRange: "",
  observations: "",
};

const emptyReportForm = {
  reportTitle: "",
  labName: "",
  reportDate: "",
  file: null,
};

function resultPayloadFrom(form) {
  return {
    resultType: form.resultType,
    value: form.value.trim(),
    unit: form.unit.trim(),
    referenceRange: form.referenceRange.trim(),
    observations: form.observations.trim(),
  };
}

function validateResultForm(form) {
  const errors = {};
  if (!form.value.trim()) errors.value = "Enter the result value.";
  if (form.resultType === "numeric" && !Number.isFinite(Number(form.value))) {
    errors.value = "Numeric results must contain a valid number.";
  }
  return errors;
}

function LabOrderDetailPage() {
  const { orderId } = useParams();
  const { permissions = [] } = useOutletContext();
  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retryKey, setRetryKey] = useState(0);
  const [notice, setNotice] = useState(null);
  const [actionError, setActionError] = useState("");
  const [busy, setBusy] = useState(false);
  const [documentBusy, setDocumentBusy] = useState(false);

  const [sampleDialog, setSampleDialog] = useState(null);
  const [sampleForm, setSampleForm] = useState(emptySampleForm);
  const [sampleErrors, setSampleErrors] = useState({});

  const [statusDialog, setStatusDialog] = useState(null);
  const [statusForm, setStatusForm] = useState(emptyStatusForm);
  const [statusErrors, setStatusErrors] = useState({});

  const [processingDialog, setProcessingDialog] = useState(null);
  const [processingNotes, setProcessingNotes] = useState("");

  const [resultDialog, setResultDialog] = useState(null);
  const [resultForm, setResultForm] = useState(emptyResultForm);
  const [resultErrors, setResultErrors] = useState({});

  const [reportDialog, setReportDialog] = useState(null);
  const [reportForm, setReportForm] = useState(emptyReportForm);
  const [reportErrors, setReportErrors] = useState({});

  const [pendingConfirm, setPendingConfirm] = useState(null);

  const canUpdateSamples = permissions.includes("lab:sample:update");
  const canRecordResults = permissions.includes("lab:result:record");

  const loadOrder = useCallback(async () => {
    const data = await getLabOrder(orderId);
    setOrder(data);
  }, [orderId]);

  useEffect(() => {
    let isCurrent = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoading(true);
    setError("");

    loadOrder()
      .catch((requestError) => {
        if (isCurrent) {
          setError(
            getApiError(requestError, "We could not load this laboratory order."),
          );
        }
      })
      .finally(() => {
        if (isCurrent) setLoading(false);
      });

    return () => {
      isCurrent = false;
    };
  }, [loadOrder, retryKey]);

  const retry = () => {
    setLoading(true);
    setRetryKey((value) => value + 1);
  };

  const refresh = async () => {
    try {
      await loadOrder();
    } catch (requestError) {
      setActionError(
        getApiError(requestError, "The order was updated but could not be reloaded."),
      );
    }
  };

  const showSuccess = (message) => {
    setNotice({ tone: "success", message });
    setActionError("");
  };

  const runAction = async (action, successMessage) => {
    setBusy(true);
    setActionError("");
    try {
      await action();
      showSuccess(successMessage);
      await refresh();
      return true;
    } catch (requestError) {
      setActionError(
        getApiError(requestError, "We could not complete this action."),
      );
      return false;
    } finally {
      setBusy(false);
    }
  };

  const openSampleDialog = (test) => {
    setSampleDialog({ test });
    setSampleForm({
      sampleType: test.requestedSampleType || "blood",
      collectedAt: toDateTimeLocal(),
      notes: "",
    });
    setSampleErrors({});
    setActionError("");
  };

  const saveSample = async () => {
    if (!sampleDialog || busy) return;
    if (!sampleForm.sampleType) {
      setSampleErrors({ sampleType: "Choose a sample type." });
      return;
    }
    const success = await runAction(
      () =>
        collectLabSample(order.id, {
          testId: sampleDialog.test.id,
          sampleType: sampleForm.sampleType,
          collectedAt: localInputToIso(sampleForm.collectedAt),
          notes: sampleForm.notes.trim() || undefined,
        }),
      "Sample collected successfully.",
    );
    if (success) setSampleDialog(null);
  };

  const openStatusDialog = (sample, nextStatus = "received") => {
    setStatusDialog({ sample });
    setStatusForm({ status: nextStatus, reason: "" });
    setStatusErrors({});
    setActionError("");
  };

  const saveStatus = async () => {
    if (!statusDialog || busy) return;
    const requiresReason = ["rejected", "recollection_required"].includes(
      statusForm.status,
    );
    if (requiresReason && !statusForm.reason.trim()) {
      setStatusErrors({ reason: "A reason is required for this status." });
      return;
    }
    const success = await runAction(
      () =>
        updateLabSampleStatus(statusDialog.sample.id, {
          status: statusForm.status,
          reason: statusForm.reason.trim() || undefined,
        }),
      "Sample status updated.",
    );
    if (success) setStatusDialog(null);
  };

  const requestStartProcessing = (sample) => {
    setActionError("");
    setPendingConfirm({
      title: "Start test processing",
      description:
        "Start processing this sample now? The sample status will change to processing.",
      confirmLabel: "Start processing",
      successMessage: "Test processing started.",
      action: () => startLabProcessing(sample.id),
    });
  };

  const runPendingConfirm = async () => {
    if (!pendingConfirm || busy) return;
    const pending = pendingConfirm;
    const success = await runAction(pending.action, pending.successMessage);
    if (success) setPendingConfirm(null);
  };

  const openProcessingDialog = (sample) => {
    setProcessingDialog({ sample });
    setProcessingNotes("");
    setActionError("");
  };

  const saveProcessing = async () => {
    if (!processingDialog || busy) return;
    const success = await runAction(
      () =>
        completeLabProcessing(processingDialog.sample.id, {
          notes: processingNotes.trim() || undefined,
        }),
      "Processing completed. Result entry is now available.",
    );
    if (success) setProcessingDialog(null);
  };

  const openResultDialog = (test, existingResult = null) => {
    setResultDialog({ test, result: existingResult });
    setResultForm(
      existingResult
        ? {
            resultType: existingResult.resultType,
            value: existingResult.value || "",
            unit: existingResult.unit || "",
            referenceRange: existingResult.referenceRange || "",
            observations: existingResult.observations || "",
          }
        : emptyResultForm,
    );
    setResultErrors({});
    setActionError("");
  };

  const saveResult = async () => {
    if (!resultDialog || busy) return;
    const errors = validateResultForm(resultForm);
    setResultErrors(errors);
    if (Object.keys(errors).length > 0) return;

    const payload = resultPayloadFrom(resultForm);
    const success = await runAction(
      () =>
        resultDialog.result
          ? updateLabResult(resultDialog.result.id, payload)
          : createLabResult(order.id, resultDialog.test.id, payload),
      resultDialog.result
        ? "Draft result updated."
        : "Draft result saved. Submit it when you are ready for verification.",
    );
    if (success) setResultDialog(null);
  };

  const requestSubmitResult = (result) => {
    setActionError("");
    setPendingConfirm({
      title: "Submit result for verification",
      description:
        "Submit this result for independent verification? It can no longer be edited after submission.",
      confirmLabel: "Submit result",
      successMessage: "Result submitted for independent verification.",
      action: () => submitLabResult(result.id),
    });
  };

  const openReportDialog = (test) => {
    const latestResult = currentResultForTest(test);
    setReportDialog({
      test,
      resultId:
        latestResult && latestResult.status !== "approved"
          ? latestResult.id
          : undefined,
    });
    setReportForm({
      reportTitle: `${test.testName} report`,
      labName: "",
      reportDate: toDateTimeLocal(),
      file: null,
    });
    setReportErrors({});
    setActionError("");
  };

  const saveReport = async () => {
    if (!reportDialog || busy) return;
    const errors = {};
    if (!reportForm.file) errors.file = "Choose a PDF, PNG or JPEG file.";
    if (!reportForm.reportTitle.trim()) {
      errors.reportTitle = "Report title is required.";
    }
    if (reportForm.file && reportForm.file.size > 25 * 1024 * 1024) {
      errors.file = "Laboratory reports must be 25 MB or smaller.";
    }
    setReportErrors(errors);
    if (Object.keys(errors).length > 0) return;

    const success = await runAction(
      () =>
        uploadLabReport(order.id, {
          file: reportForm.file,
          testId: reportDialog.test.id,
          reportTitle: reportForm.reportTitle.trim(),
          labName: reportForm.labName.trim() || undefined,
          reportDate: localInputToIso(reportForm.reportDate),
          resultId: reportDialog.resultId,
        }),
      "Report uploaded and queued for independent verification.",
    );
    if (success) setReportDialog(null);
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

  const openSampleCount = useMemo(
    () =>
      (order?.tests || []).reduce(
        (total, test) =>
          total +
          (test.sampleHistory || []).filter((sample) => sample.isCurrent).length,
        0,
      ),
    [order],
  );

  if (loading) {
    return (
      <div className="staff-page">
        <LabLoading label="Loading the laboratory order..." />
      </div>
    );
  }

  if (error || !order) {
    return (
      <div className="staff-page">
        <LabError
          title="We could not load this order"
          description={error}
          onRetry={retry}
        />
      </div>
    );
  }

  return (
    <div className="staff-page">
      <LabHeader
        eyebrow="Laboratory order"
        title={order.orderNumber}
        subtitle={`${personName(order.patient)} - ordered by ${doctorName(
          order.doctor,
        )} on ${formatDateTime(order.orderedAt)}`}
      >
        <Link className="staff-button staff-button--secondary" to="/staff/lab/orders">
          <ArrowLeft size={14} aria-hidden="true" />
          All orders
        </Link>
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

      {notice && <InlineNotice tone={notice.tone}>{notice.message}</InlineNotice>}
      {actionError && <InlineNotice tone="error">{actionError}</InlineNotice>}

      <div className="staff-grid staff-grid--halves">
        <section className="staff-panel">
          <div className="staff-panel__header">
            <div>
              <h3 className="staff-panel__title">Order details</h3>
              <p className="staff-panel__subtitle">
                Patient identity is derived from the doctor's appointment.
              </p>
            </div>
            <OrderStatusBadge status={order.status} />
          </div>
          <dl className="lab-detail-grid">
            <div>
              <dt>Patient</dt>
              <dd>{personName(order.patient)}</dd>
            </div>
            <div>
              <dt>Phone</dt>
              <dd>{order.patient?.phone || "Not recorded"}</dd>
            </div>
            <div>
              <dt>Priority</dt>
              <dd>
                <PriorityBadge priority={order.priority} />
              </dd>
            </div>
            <div>
              <dt>Ordering doctor</dt>
              <dd>{doctorName(order.doctor)}</dd>
            </div>
            <div>
              <dt>Appointment</dt>
              <dd>
                {order.appointment?.scheduledAt
                  ? formatDateTime(order.appointment.scheduledAt)
                  : "Not linked"}
              </dd>
            </div>
            <div>
              <dt>Current samples</dt>
              <dd>{openSampleCount}</dd>
            </div>
          </dl>
          <div className="lab-instructions">
            <strong>Clinical instructions</strong>
            <p>{order.clinicalInstructions || "No clinical instructions supplied."}</p>
          </div>
        </section>

        <section className="staff-panel">
          <div className="staff-panel__header">
            <div>
              <h3 className="staff-panel__title">Verification status</h3>
              <p className="staff-panel__subtitle">
                Verification is separate from patient release.
              </p>
            </div>
          </div>
          <div className="lab-verification-summary">
            <div>
              <strong>{order.verification?.submittedCount ?? 0}</strong>
              <span>Awaiting verification</span>
            </div>
            <div>
              <strong>{order.verification?.approvedCount ?? 0}</strong>
              <span>Approved results</span>
            </div>
            <div>
              <strong>{order.verification?.rejectedCount ?? 0}</strong>
              <span>Rejected results</span>
            </div>
          </div>
          {order.permissions?.canVerify && (
            <Link className="staff-button staff-button--primary" to="/staff/lab/verification">
              <ShieldCheck size={14} aria-hidden="true" />
              Open verification queue
            </Link>
          )}
          <p className="lab-help-text">
            Approved results stay internal until the ordering doctor releases
            them to the patient portal.
          </p>
        </section>
      </div>

      <section className="staff-panel">
        <div className="staff-panel__header">
          <div>
            <h3 className="staff-panel__title">Ordered tests</h3>
            <p className="staff-panel__subtitle">
              {order.tests?.length || 0} test
              {order.tests?.length === 1 ? "" : "s"} on this order. Sample,
              processing, result and report history is preserved per test.
            </p>
          </div>
        </div>

        {order.tests?.length ? (
          <div className="lab-test-list">
            {order.tests.map((test) => {
              const sample = latestSampleForTest(test);
              const result = currentResultForTest(test);
              const reports = test.reports || [];
              const canCollect =
                canUpdateSamples &&
                (!sample ||
                  ["rejected", "recollection_required"].includes(sample.status));
              const canStartProcessing =
                canUpdateSamples &&
                sample &&
                ["collected", "received"].includes(sample.status);
              const canCompleteProcessing =
                canUpdateSamples && sample?.status === "processing";
              const canEnterResult =
                canRecordResults &&
                sample?.status === "processed" &&
                (!result || result.status === "draft");
              const canSubmit =
                canRecordResults && result?.status === "draft";

              return (
                <article className="lab-test-card" key={test.id}>
                  <header className="lab-test-card__header">
                    <div>
                      <h4>{test.testName}</h4>
                      <p>
                        {test.testCode ? `${test.testCode} - ` : ""}
                        Requested sample:{" "}
                        {test.requestedSampleType || "not specified"}
                      </p>
                    </div>
                    <div className="lab-test-card__badges">
                      {sample && <SampleStatusBadge status={sample.status} />}
                      {result && <ResultStatusBadge status={result.status} />}
                    </div>
                  </header>

                  {test.instructions && (
                    <p className="lab-test-card__instructions">
                      {test.instructions}
                    </p>
                  )}

                  <div className="lab-test-card__grid">
                    <div className="lab-test-section">
                      <div className="lab-test-section__title">
                        <ClipboardList size={15} aria-hidden="true" />
                        <strong>Sample collection</strong>
                      </div>
                      {sample ? (
                        <div className="lab-mini-detail">
                          <span>
                            {sample.sampleIdentifier} -{" "}
                            {sample.sampleType} (attempt {sample.attempt})
                          </span>
                          <span>
                            Collected {formatDateTime(sample.collectedAt)}
                            {sample.collectedBy?.name
                              ? ` by ${sample.collectedBy.name}`
                              : ""}
                          </span>
                          {sample.rejectionReason && (
                            <span className="lab-mini-detail__alert">
                              Rejection reason: {sample.rejectionReason}
                            </span>
                          )}
                          {sample.recollectionReason && (
                            <span className="lab-mini-detail__alert">
                              Recollection reason: {sample.recollectionReason}
                            </span>
                          )}
                          {sample.statusHistory?.length > 0 && (
                            <details className="lab-history">
                              <summary>Status history</summary>
                              <ol>
                                {sample.statusHistory.map((entry) => (
                                  <li key={`${entry.status}-${entry.changedAt}`}>
                                    <strong>
                                      {entry.status.replaceAll("_", " ")}
                                    </strong>
                                    <span>
                                      {formatDateTime(entry.changedAt)}
                                      {entry.changedBy?.name
                                        ? ` by ${entry.changedBy.name}`
                                        : ""}
                                    </span>
                                    {entry.reason && <p>{entry.reason}</p>}
                                  </li>
                                ))}
                              </ol>
                            </details>
                          )}
                        </div>
                      ) : (
                        <p className="lab-help-text">No sample collected yet.</p>
                      )}

                      <div className="lab-action-row">
                        {canCollect && (
                          <button
                            type="button"
                            className="staff-button staff-button--primary staff-button--small"
                            onClick={() => openSampleDialog(test)}
                          >
                            <Plus size={12} aria-hidden="true" />
                            {sample ? "Collect recollection" : "Collect sample"}
                          </button>
                        )}
                        {sample?.status === "collected" && canUpdateSamples && (
                          <button
                            type="button"
                            className="staff-button staff-button--secondary staff-button--small"
                            onClick={() => openStatusDialog(sample, "received")}
                          >
                            Mark received
                          </button>
                        )}
                        {canStartProcessing && (
                          <button
                            type="button"
                            className="staff-button staff-button--secondary staff-button--small"
                            onClick={() => requestStartProcessing(sample)}
                          >
                            <Play size={12} aria-hidden="true" />
                            Start processing
                          </button>
                        )}
                        {canCompleteProcessing && (
                          <button
                            type="button"
                            className="staff-button staff-button--primary staff-button--small"
                            onClick={() => openProcessingDialog(sample)}
                          >
                            <CheckCircle2 size={12} aria-hidden="true" />
                            Complete processing
                          </button>
                        )}
                        {sample &&
                          ["collected", "received"].includes(sample.status) &&
                          canUpdateSamples && (
                            <>
                              <button
                                type="button"
                                className="staff-button staff-button--danger staff-button--small"
                                onClick={() => openStatusDialog(sample, "rejected")}
                              >
                                Reject sample
                              </button>
                              <button
                                type="button"
                                className="staff-button staff-button--ghost staff-button--small"
                                onClick={() =>
                                  openStatusDialog(sample, "recollection_required")
                                }
                              >
                                Request recollection
                              </button>
                            </>
                          )}
                      </div>
                    </div>

                    <div className="lab-test-section">
                      <div className="lab-test-section__title">
                        <FlaskConical size={15} aria-hidden="true" />
                        <strong>Processing</strong>
                      </div>
                      {test.processing ? (
                        <div className="lab-mini-detail">
                          <span>
                            Status: {test.processing.status.replaceAll("_", " ")}
                          </span>
                          <span>
                            Started {formatDateTime(test.processing.startedAt)}
                          </span>
                          {test.processing.completedAt && (
                            <span>
                              Completed{" "}
                              {formatDateTime(test.processing.completedAt)}
                            </span>
                          )}
                          {test.processing.notes && (
                            <p>{test.processing.notes}</p>
                          )}
                        </div>
                      ) : (
                        <p className="lab-help-text">
                          Processing has not started. A collected or received
                          sample is required.
                        </p>
                      )}
                    </div>

                    <div className="lab-test-section">
                      <div className="lab-test-section__title">
                        <Pencil size={15} aria-hidden="true" />
                        <strong>Result</strong>
                      </div>
                      {result ? (
                        <div className="lab-mini-detail">
                          <span className="lab-result-value">
                            {result.value}
                            {result.unit ? ` ${result.unit}` : ""}
                          </span>
                          <span>
                            Version {result.version}
                            {result.referenceRange
                              ? ` - Ref: ${result.referenceRange}`
                              : ""}
                          </span>
                          <span>
                            Entered by {result.enteredBy?.name || "unknown"}
                          </span>
                          {result.rejectionReason && (
                            <span className="lab-mini-detail__alert">
                              Verification rejection: {result.rejectionReason}
                            </span>
                          )}
                          {result.verificationHistory?.length > 0 && (
                            <details className="lab-history">
                              <summary>Verification history</summary>
                              <ol>
                                {result.verificationHistory.map((entry) => (
                                  <li
                                    key={`${entry.decision}-${entry.verifiedAt}`}
                                  >
                                    <strong>{entry.decision}</strong>
                                    <span>
                                      {formatDateTime(entry.verifiedAt)}
                                      {entry.verifiedBy?.name
                                        ? ` by ${entry.verifiedBy.name}`
                                        : ""}
                                    </span>
                                    {entry.reason && <p>{entry.reason}</p>}
                                  </li>
                                ))}
                              </ol>
                            </details>
                          )}
                        </div>
                      ) : (
                        <p className="lab-help-text">
                          No result recorded. Complete processing first.
                        </p>
                      )}

                      <div className="lab-action-row">
                        {canEnterResult && (
                          <button
                            type="button"
                            className="staff-button staff-button--primary staff-button--small"
                            onClick={() => openResultDialog(test, result || null)}
                          >
                            <Pencil size={12} aria-hidden="true" />
                            {result ? "Edit draft" : "Enter result"}
                          </button>
                        )}
                        {canSubmit && (
                          <button
                            type="button"
                            className="staff-button staff-button--secondary staff-button--small"
                            onClick={() => requestSubmitResult(result)}
                          >
                            <Send size={12} aria-hidden="true" />
                            Submit for verification
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="lab-test-section">
                      <div className="lab-test-section__title">
                        <FileText size={15} aria-hidden="true" />
                        <strong>Reports</strong>
                      </div>
                      {reports.length ? (
                        <ul className="lab-report-list">
                          {reports.map((report) => (
                            <li key={report.id}>
                              <div>
                                <strong>{report.reportTitle}</strong>
                                <span>
                                  {report.labName || "Laboratory"} -{" "}
                                  {formatDateTime(report.reportDate)}
                                </span>
                                <div className="lab-report-list__badges">
                                  <ReportVerificationBadge
                                    status={report.verificationStatus}
                                  />
                                  <ReportReleaseBadge status={report.status} />
                                </div>
                              </div>
                              {report.hasDocument && (
                                <button
                                  type="button"
                                  className="staff-button staff-button--secondary staff-button--small"
                                  onClick={() => previewReport(report)}
                                  disabled={documentBusy}
                                >
                                  <FileText size={12} aria-hidden="true" />
                                  View
                                </button>
                              )}
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="lab-help-text">No reports uploaded yet.</p>
                      )}
                      {canRecordResults && (
                        <button
                          type="button"
                          className="staff-button staff-button--secondary staff-button--small"
                          onClick={() => openReportDialog(test)}
                        >
                          <Upload size={12} aria-hidden="true" />
                          Upload report
                        </button>
                      )}
                    </div>
                  </div>

                  {test.resultHistory?.length > 1 && (
                    <details className="lab-history lab-history--wide">
                      <summary>
                        All result versions ({test.resultHistory.length})
                      </summary>
                      <ol>
                        {test.resultHistory.map((version) => (
                          <li key={version.id}>
                            <strong>
                              v{version.version} - {version.status}
                            </strong>
                            <span>
                              {version.value}
                              {version.unit ? ` ${version.unit}` : ""} -{" "}
                              {formatDateTime(version.createdAt)}
                            </span>
                            {version.supersededAt && (
                              <p>
                                Superseded {formatDateTime(version.supersededAt)}
                              </p>
                            )}
                          </li>
                        ))}
                      </ol>
                    </details>
                  )}
                </article>
              );
            })}
          </div>
        ) : (
          <LabEmpty
            title="No tests on this order"
            description="The ordering doctor did not include any laboratory tests."
          />
        )}
      </section>

      <LabConfirmDialog
        open={Boolean(sampleDialog)}
        title={sampleDialog?.test ? `Collect sample: ${sampleDialog.test.testName}` : "Collect sample"}
        description="The collection time cannot be in the future. If a previous sample exists, this creates a linked recollection attempt."
        confirmLabel="Collect sample"
        busy={busy}
        onConfirm={saveSample}
        onCancel={() => !busy && setSampleDialog(null)}
      >
        <div className="lab-form-grid">
          <Field
            label="Sample type"
            htmlFor="lab-sample-type"
            required
            error={sampleErrors.sampleType}
          >
            <select
              id="lab-sample-type"
              value={sampleForm.sampleType}
              onChange={(event) =>
                setSampleForm((current) => ({
                  ...current,
                  sampleType: event.target.value,
                }))
              }
            >
              {SAMPLE_TYPES.map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </select>
          </Field>

          <Field
            label="Collected at"
            htmlFor="lab-sample-collected-at"
            hint="Local time"
          >
            <input
              id="lab-sample-collected-at"
              type="datetime-local"
              value={sampleForm.collectedAt}
              max={toDateTimeLocal()}
              onChange={(event) =>
                setSampleForm((current) => ({
                  ...current,
                  collectedAt: event.target.value,
                }))
              }
            />
          </Field>
        </div>

        <Field label="Collection notes" htmlFor="lab-sample-notes">
          <textarea
            id="lab-sample-notes"
            rows={2}
            value={sampleForm.notes}
            onChange={(event) =>
              setSampleForm((current) => ({
                ...current,
                notes: event.target.value,
              }))
            }
          />
        </Field>
      </LabConfirmDialog>

      <LabConfirmDialog
        open={Boolean(statusDialog)}
        title="Update sample status"
        description="Status changes are recorded in the sample history. Rejections and recollection requests require a reason."
        confirmLabel="Update status"
        busy={busy}
        onConfirm={saveStatus}
        onCancel={() => !busy && setStatusDialog(null)}
      >
        <Field label="New status" htmlFor="lab-status" required>
          <select
            id="lab-status"
            value={statusForm.status}
            onChange={(event) =>
              setStatusForm((current) => ({
                ...current,
                status: event.target.value,
              }))
            }
          >
            <option value="received">Received</option>
            <option value="rejected">Rejected</option>
            <option value="recollection_required">Recollection required</option>
          </select>
        </Field>
        <Field
          label="Reason"
          htmlFor="lab-status-reason"
          required={["rejected", "recollection_required"].includes(
            statusForm.status,
          )}
          error={statusErrors.reason}
        >
          <textarea
            id="lab-status-reason"
            rows={3}
            value={statusForm.reason}
            onChange={(event) => {
              setStatusForm((current) => ({
                ...current,
                reason: event.target.value,
              }));
              setStatusErrors({});
            }}
          />
        </Field>
      </LabConfirmDialog>

      <LabConfirmDialog
        open={Boolean(processingDialog)}
        title="Complete test processing"
        description="Completion unlocks result entry for this test. Processing history is preserved."
        confirmLabel="Complete processing"
        busy={busy}
        onConfirm={saveProcessing}
        onCancel={() => !busy && setProcessingDialog(null)}
      >
        <Field label="Processing notes" htmlFor="lab-processing-notes">
          <textarea
            id="lab-processing-notes"
            rows={3}
            value={processingNotes}
            onChange={(event) => setProcessingNotes(event.target.value)}
          />
        </Field>
      </LabConfirmDialog>

      <LabConfirmDialog
        open={Boolean(resultDialog)}
        title={
          resultDialog?.result ? "Edit result draft" : "Enter laboratory result"
        }
        description={
          resultDialog?.result
            ? "Only the technician who created this draft can edit and submit it."
            : "Results can only be entered after the sample has completed processing."
        }
        confirmLabel="Save draft"
        busy={busy}
        onConfirm={saveResult}
        onCancel={() => !busy && setResultDialog(null)}
      >
        <div className="lab-form-grid">
          <Field label="Result type" htmlFor="lab-order-result-type" required>
            <select
              id="lab-order-result-type"
              value={resultForm.resultType}
              onChange={(event) =>
                setResultForm((current) => ({
                  ...current,
                  resultType: event.target.value,
                }))
              }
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
            htmlFor="lab-order-result-value"
            required
            error={resultErrors.value}
          >
            <input
              id="lab-order-result-value"
              type="text"
              value={resultForm.value}
              onChange={(event) => {
                setResultForm((current) => ({
                  ...current,
                  value: event.target.value,
                }));
                setResultErrors({});
              }}
            />
          </Field>
          <Field label="Unit" htmlFor="lab-order-result-unit">
            <input
              id="lab-order-result-unit"
              type="text"
              value={resultForm.unit}
              onChange={(event) =>
                setResultForm((current) => ({
                  ...current,
                  unit: event.target.value,
                }))
              }
            />
          </Field>
          <Field label="Reference range" htmlFor="lab-order-result-range">
            <input
              id="lab-order-result-range"
              type="text"
              value={resultForm.referenceRange}
              onChange={(event) =>
                setResultForm((current) => ({
                  ...current,
                  referenceRange: event.target.value,
                }))
              }
            />
          </Field>
        </div>
        <Field label="Observations" htmlFor="lab-order-result-observations">
          <textarea
            id="lab-order-result-observations"
            rows={3}
            value={resultForm.observations}
            onChange={(event) =>
              setResultForm((current) => ({
                ...current,
                observations: event.target.value,
              }))
            }
          />
        </Field>
      </LabConfirmDialog>

      <LabConfirmDialog
        open={Boolean(reportDialog)}
        title={
          reportDialog?.test
            ? `Upload report: ${reportDialog.test.testName}`
            : "Upload report"
        }
        description="Accepted formats: PDF, PNG and JPEG up to 25 MB. Uploaded reports are private and require independent verification before doctor release."
        confirmLabel="Upload report"
        busy={busy}
        onConfirm={saveReport}
        onCancel={() => !busy && setReportDialog(null)}
      >
        <div className="lab-form-grid">
          <Field
            label="Report title"
            htmlFor="lab-report-title"
            required
            error={reportErrors.reportTitle}
          >
            <input
              id="lab-report-title"
              type="text"
              value={reportForm.reportTitle}
              onChange={(event) => {
                setReportForm((current) => ({
                  ...current,
                  reportTitle: event.target.value,
                }));
                setReportErrors({});
              }}
            />
          </Field>
          <Field label="Laboratory name" htmlFor="lab-report-lab">
            <input
              id="lab-report-lab"
              type="text"
              value={reportForm.labName}
              onChange={(event) =>
                setReportForm((current) => ({
                  ...current,
                  labName: event.target.value,
                }))
              }
            />
          </Field>
          <Field label="Report date" htmlFor="lab-report-date" hint="Local time">
            <input
              id="lab-report-date"
              type="datetime-local"
              value={reportForm.reportDate}
              max={toDateTimeLocal()}
              onChange={(event) =>
                setReportForm((current) => ({
                  ...current,
                  reportDate: event.target.value,
                }))
              }
            />
          </Field>
          <Field
            label="Report file"
            htmlFor="lab-report-file"
            required
            error={reportErrors.file}
          >
            <input
              id="lab-report-file"
              type="file"
              accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg"
              onChange={(event) => {
                const file = event.target.files?.[0] || null;
                setReportForm((current) => ({ ...current, file }));
                setReportErrors({});
              }}
            />
          </Field>
        </div>
        <p className="lab-help-text">
          The original file is stored privately. Staff preview and patient
          release use authenticated access only.
        </p>
      </LabConfirmDialog>

      <LabConfirmDialog
        open={Boolean(pendingConfirm)}
        title={pendingConfirm?.title || "Confirm action"}
        description={pendingConfirm?.description}
        confirmLabel={pendingConfirm?.confirmLabel || "Confirm"}
        busy={busy}
        onConfirm={runPendingConfirm}
        onCancel={() => !busy && setPendingConfirm(null)}
      >
        {actionError && <InlineNotice tone="error">{actionError}</InlineNotice>}
      </LabConfirmDialog>
    </div>
  );
}

export default LabOrderDetailPage;
