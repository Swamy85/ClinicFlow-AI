import { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, Clock3, CreditCard, RotateCw } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { getPatientPaymentDetails, getPatientPayments } from "../../services/paymentService";
import PatientPortalHeaderActions from "../../components/notifications/PatientPortalHeaderActions";
import { PatientPortalSidebar } from "./PatientAppointmentsPage";
import BillingNavigation from "./BillingNavigation";
import "./PaymentHistoryPage.css";

const statuses = {
  successful: "Successful", pending: "Pending", processing: "Processing", failed: "Failed", cancelled: "Cancelled", refunded: "Refunded", partially_refunded: "Partially refunded",
};
const dateText = (value) => {
  if (!value) return "Not recorded";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Not recorded" : new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(date);
};
const moneyText = (value, currency) => {
  if (!Number.isFinite(value) || !/^[A-Z]{3}$/.test(currency || "")) return "Amount unavailable";
  try { return new Intl.NumberFormat(undefined, { style: "currency", currency }).format(value); }
  catch { return `${value.toFixed(2)} ${currency}`; }
};

export default function PaymentHistoryPage() {
  const { paymentId } = useParams();
  const [payments, setPayments] = useState([]);
  const [payment, setPayment] = useState(null);
  const [pagination, setPagination] = useState({ page: 1, limit: 10, total: 0, totalPages: 0 });
  const [status, setStatus] = useState("all");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const load = async () => {
      setLoading(true);
      setError("");
      try {
        if (paymentId) {
          const result = await getPatientPaymentDetails(paymentId, { signal: controller.signal });
          if (!result?.data?.payment) throw new Error("Invalid payment response");
          setPayment(result.data.payment);
        } else {
          const result = await getPatientPayments({ page, limit: 10, status, signal: controller.signal });
          if (!Array.isArray(result?.data?.payments) || !result?.data?.pagination) throw new Error("Invalid payment history response");
          setPayments(result.data.payments);
          setPagination(result.data.pagination);
        }
      } catch (requestError) {
        if (controller.signal.aborted) return;
        console.error(`Unable to load patient payment${paymentId ? " details" : " history"}`, { status: requestError.response?.status, code: requestError.code });
        setError(paymentId ? "We couldn't load this transaction. It may be unavailable." : "We couldn't load your payment history. Please try again.");
        if (paymentId) setPayment(null); else setPayments([]);
      } finally { if (!controller.signal.aborted) setLoading(false); }
    };
    load();
    return () => controller.abort();
  }, [paymentId, page, status, retryKey]);

  const retry = () => { setError(""); setLoading(true); setRetryKey((key) => key + 1); };
  const changeStatus = (value) => { setStatus(value); setPage(1); };

  return <main className="patient-dashboard">
    <PatientPortalSidebar active="Billing" />
    <section className="patient-dashboard__main">
      <header className="patient-dashboard__topbar">
        <div><span className="patient-dashboard__portal-label">PATIENT PORTAL</span><h1>Billing</h1></div>
        <PatientPortalHeaderActions />
      </header>
      <BillingNavigation />
      <div className="patient-dashboard__content payment-history-page">
        <header className="payment-history-page__intro"><span className="patient-dashboard__eyebrow">PATIENT BILLING</span><h2>{paymentId ? "Transaction details" : "Payment History"}</h2><p>View your healthcare payment transactions and their latest recorded status.</p></header>
        {paymentId && <Link className="payment-history-page__back" to="/patient/billing/payments"><ArrowLeft size={16} /> Back to Payment History</Link>}

        {!paymentId && !loading && !error && <div className="payment-history-page__toolbar"><label htmlFor="payment-status">Filter transactions</label><select id="payment-status" value={status} onChange={(event) => changeStatus(event.target.value)}><option value="all">All transactions</option>{Object.entries(statuses).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select><span>{pagination.total} {pagination.total === 1 ? "transaction" : "transactions"}</span></div>}
        {loading && <div className="payment-history-page__state" role="status"><span className="patient-dashboard__loader" />Loading {paymentId ? "transaction" : "payment history"}…</div>}
        {!loading && error && <div className="payment-history-page__state is-error" role="alert"><p>{error}</p><button type="button" onClick={retry}><RotateCw size={15} /> Try again</button></div>}

        {!loading && !error && !paymentId && payments.length === 0 && <div className="payment-history-page__empty"><span><Clock3 size={24} /></span><h3>No payment transactions available</h3><p>No payment records have been recorded for your account. Invoices and appointments are not payment records; transactions will appear here only after they are confirmed and recorded by the clinic.</p></div>}
        {!loading && !error && !paymentId && payments.length > 0 && <div className="payment-history-page__list">{payments.map((item) => <article className="payment-history-page__card" key={item.id}>
          <div className="payment-history-page__card-heading"><span className="payment-history-page__icon"><CreditCard size={20} /></span><div><span className="payment-history-page__eyebrow">TRANSACTION REFERENCE</span><h3>{item.transactionReference}</h3></div><span className={`payment-history-page__status payment-history-page__status--${item.status}`}>{statuses[item.status] || item.status}</span></div>
          <dl className="payment-history-page__metadata"><div><dt>Transaction date</dt><dd>{dateText(item.transactionDate)}</dd></div><div><dt>Payment method</dt><dd>{item.paymentMethod || "Not recorded"}</dd></div>{item.invoice && <div><dt>Invoice</dt><dd><Link to={`/patient/billing/invoices/${encodeURIComponent(item.invoice.id)}`}>{item.invoice.invoiceNumber}</Link></dd></div>}{item.appointment && <div><dt>Related appointment</dt><dd>{dateText(item.appointment.scheduledAt)}{item.appointment.providerName ? ` · ${item.appointment.providerName}` : ""}</dd></div>}</dl>
          <div className="payment-history-page__card-footer"><strong>{moneyText(item.amount, item.currency)}</strong><Link to={`/patient/billing/payments/${encodeURIComponent(item.id)}`}>View details <ArrowRight size={14} /></Link></div>
        </article>)}</div>}
        {!loading && !error && !paymentId && pagination.totalPages > 1 && <nav className="payment-history-page__pagination" aria-label="Payment history pages"><button type="button" onClick={() => setPage((value) => Math.max(1, value - 1))} disabled={page <= 1}>Previous</button><span>Page {pagination.page} of {pagination.totalPages}</span><button type="button" onClick={() => setPage((value) => Math.min(pagination.totalPages, value + 1))} disabled={page >= pagination.totalPages}>Next</button></nav>}

        {!loading && !error && paymentId && payment && <article className="payment-history-page__detail">
          <div className="payment-history-page__card-heading"><span className="payment-history-page__icon"><CreditCard size={21} /></span><div><span className="payment-history-page__eyebrow">TRANSACTION REFERENCE</span><h3>{payment.transactionReference}</h3></div><span className={`payment-history-page__status payment-history-page__status--${payment.status}`}>{statuses[payment.status] || payment.status}</span></div>
          <dl className="payment-history-page__detail-grid"><div><dt>Transaction date</dt><dd>{dateText(payment.transactionDate)}</dd></div><div><dt>Payment date</dt><dd>{dateText(payment.paidAt)}</dd></div><div><dt>Amount</dt><dd>{moneyText(payment.amount, payment.currency)}</dd></div><div><dt>Payment method</dt><dd>{payment.paymentMethod || "Not recorded"}</dd></div><div><dt>Payment provider</dt><dd>{payment.paymentProvider || "Not recorded"}</dd></div>{payment.invoice && <div><dt>Invoice</dt><dd><Link to={`/patient/billing/invoices/${encodeURIComponent(payment.invoice.id)}`}>{payment.invoice.invoiceNumber}</Link><small>{payment.invoice.status}</small></dd></div>}{payment.appointment && <div><dt>Appointment reference</dt><dd>{dateText(payment.appointment.scheduledAt)}{payment.appointment.providerName ? ` · ${payment.appointment.providerName}` : ""}<small>{payment.appointment.type || "Appointment"} · {payment.appointment.id.slice(0, 8)}</small></dd></div>}</dl>
          {payment.refund && <section className="payment-history-page__callout"><h4>Refund information</h4>{payment.refund.status && <p><strong>Status:</strong> {statuses[payment.refund.status]}</p>}{payment.refund.amount !== null && <p><strong>Refund amount:</strong> {moneyText(payment.refund.amount, payment.currency)}</p>}{payment.refund.refundedAt && <p><strong>Refund date:</strong> {dateText(payment.refund.refundedAt)}</p>}{payment.refund.originalTransactionReference && <p><strong>Original transaction:</strong> {payment.refund.originalTransactionReference}</p>}</section>}
          {payment.failureMessage && <section className="payment-history-page__callout payment-history-page__callout--failure"><h4>Payment was not completed</h4><p>{payment.failureMessage}</p></section>}
        </article>}
      </div>
    </section>
  </main>;
}
