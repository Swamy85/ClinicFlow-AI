import { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, Download, FileText, ReceiptText, RotateCw } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { getPatientInvoiceDetails, getPatientInvoiceDocument, getPatientInvoices } from "../../services/invoiceService";
import PatientPortalHeaderActions from "../../components/notifications/PatientPortalHeaderActions";
import { PatientPortalSidebar } from "./PatientAppointmentsPage";
import BillingNavigation from "./BillingNavigation";
import "./InvoicesPage.css";

const statusText = {
  issued: "Issued", unpaid: "Unpaid", partially_paid: "Partially paid", paid: "Paid", overdue: "Overdue", refunded: "Refunded", cancelled: "Cancelled",
};
const dateText = (value) => {
  if (!value) return "Not provided";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Not provided" : new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(date);
};
const moneyText = (value, currency) => {
  if (!Number.isFinite(value) || !/^[A-Z]{3}$/.test(currency || "")) return "Amount unavailable";
  try { return new Intl.NumberFormat(undefined, { style: "currency", currency }).format(value); }
  catch { return `${value.toFixed(2)} ${currency}`; }
};

export default function InvoicesPage() {
  const { invoiceId } = useParams();
  const [invoices, setInvoices] = useState([]);
  const [invoice, setInvoice] = useState(null);
  const [pagination, setPagination] = useState({ page: 1, limit: 10, total: 0, totalPages: 0 });
  const [status, setStatus] = useState("all");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retryKey, setRetryKey] = useState(0);
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    const load = async () => {
      setLoading(true);
      setError("");
      try {
        if (invoiceId) {
          const result = await getPatientInvoiceDetails(invoiceId, { signal: controller.signal });
          if (!result?.data?.invoice) throw new Error("Invalid invoice response");
          setInvoice(result.data.invoice);
        } else {
          const result = await getPatientInvoices({ page, limit: 10, status, signal: controller.signal });
          if (!Array.isArray(result?.data?.invoices) || !result?.data?.pagination) throw new Error("Invalid invoices response");
          setInvoices(result.data.invoices);
          setPagination(result.data.pagination);
        }
      } catch (requestError) {
        if (controller.signal.aborted) return;
        console.error(`Unable to load patient invoice${invoiceId ? " details" : "s"}`, { status: requestError.response?.status, code: requestError.code });
        setError(invoiceId ? "We couldn't load this invoice. It may be unavailable." : "We couldn't load your invoices. Please try again.");
        if (invoiceId) setInvoice(null); else setInvoices([]);
      } finally { if (!controller.signal.aborted) setLoading(false); }
    };
    load();
    return () => controller.abort();
  }, [invoiceId, page, status, retryKey]);

  const retry = () => { setError(""); setLoading(true); setRetryKey((key) => key + 1); };
  const filterStatus = (value) => { setStatus(value); setPage(1); };
  const download = async () => {
    if (!invoice) return;
    setDownloading(true);
    setDownloadError("");
    try {
      const result = await getPatientInvoiceDocument(invoice.id);
      const url = result?.data?.documentUrl;
      if (typeof url !== "string" || !url.startsWith("https://")) throw new Error("Invalid invoice download response");
      window.location.assign(url);
    } catch (requestError) {
      console.error("Unable to download patient invoice", { status: requestError.response?.status, code: requestError.code });
      setDownloadError("The invoice document could not be prepared. Please try again or contact your clinic.");
    } finally { setDownloading(false); }
  };

  return <main className="patient-dashboard">
    <PatientPortalSidebar active="Billing" />
    <section className="patient-dashboard__main">
      <header className="patient-dashboard__topbar">
        <div><span className="patient-dashboard__portal-label">PATIENT PORTAL</span><h1>Billing</h1></div>
        <PatientPortalHeaderActions />
      </header>
      <BillingNavigation />
      <div className="patient-dashboard__content invoices-page">
        <header className="invoices-page__intro"><span className="patient-dashboard__eyebrow">PATIENT BILLING</span><h2>{invoiceId ? "Invoice details" : "Invoices"}</h2><p>View and manage your healthcare invoices in one place.</p></header>

        {invoiceId && <Link className="invoices-page__back" to="/patient/billing/invoices"><ArrowLeft size={16} /> Back to Invoices</Link>}
        {!invoiceId && !loading && !error && <div className="invoices-page__toolbar"><label htmlFor="invoice-status">Filter invoices</label><select id="invoice-status" value={status} onChange={(event) => filterStatus(event.target.value)}><option value="all">All invoices</option>{Object.entries(statusText).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select><span>{pagination.total} {pagination.total === 1 ? "invoice" : "invoices"}</span></div>}

        {loading && <div className="invoices-page__state" role="status"><span className="patient-dashboard__loader" />Loading {invoiceId ? "invoice" : "invoices"}…</div>}
        {!loading && error && <div className="invoices-page__state is-error" role="alert"><p>{error}</p><button type="button" onClick={retry}><RotateCw size={15} /> Try again</button></div>}

        {!loading && !error && !invoiceId && invoices.length === 0 && <div className="invoices-page__empty"><span><ReceiptText size={24} /></span><h3>No invoices available</h3><p>There are no issued invoices available for your account yet. Contact your clinic’s billing team if you expected to see an invoice.</p></div>}
        {!loading && !error && !invoiceId && invoices.length > 0 && <div className="invoices-page__list">{invoices.map((item) => <article className="invoices-page__card" key={item.id}>
          <div className="invoices-page__card-heading"><span className="invoices-page__icon"><FileText size={20} /></span><div><span className="invoices-page__eyebrow">INVOICE</span><h3>{item.invoiceNumber}</h3></div><span className={`invoices-page__status invoices-page__status--${item.status}`}>{statusText[item.status] || "Invoice"}</span></div>
          <dl className="invoices-page__metadata"><div><dt>Issued</dt><dd>{dateText(item.issuedAt)}</dd></div><div><dt>Due date</dt><dd>{dateText(item.dueDate)}</dd></div>{item.appointment && <div><dt>Related visit</dt><dd>{dateText(item.appointment.scheduledAt)}{item.appointment.providerName ? ` · ${item.appointment.providerName}` : ""}</dd></div>}</dl>
          <div className="invoices-page__card-footer"><strong>{moneyText(item.total, item.currency)}</strong>{item.balance > 0 ? <span>Balance due {moneyText(item.balance, item.currency)}</span> : <span>No balance due</span>}<Link to={`/patient/billing/invoices/${encodeURIComponent(item.id)}`}>View details <ArrowRight size={14} /></Link></div>
        </article>)}</div>}

        {!loading && !error && !invoiceId && pagination.totalPages > 1 && <nav className="invoices-page__pagination" aria-label="Invoice pages"><button type="button" onClick={() => setPage((value) => Math.max(1, value - 1))} disabled={page <= 1}>Previous</button><span>Page {pagination.page} of {pagination.totalPages}</span><button type="button" onClick={() => setPage((value) => Math.min(pagination.totalPages, value + 1))} disabled={page >= pagination.totalPages}>Next</button></nav>}

        {!loading && !error && invoiceId && invoice && <article className="invoices-page__detail">
          <div className="invoices-page__detail-heading"><span className="invoices-page__icon"><ReceiptText size={22} /></span><div><span className="invoices-page__eyebrow">INVOICE NUMBER</span><h3>{invoice.invoiceNumber}</h3></div><span className={`invoices-page__status invoices-page__status--${invoice.status}`}>{statusText[invoice.status] || "Invoice"}</span></div>
          <dl className="invoices-page__metadata invoices-page__metadata--detail"><div><dt>Issue date</dt><dd>{dateText(invoice.issuedAt)}</dd></div><div><dt>Due date</dt><dd>{dateText(invoice.dueDate)}</dd></div>{invoice.appointment && <div><dt>Related appointment</dt><dd>{dateText(invoice.appointment.scheduledAt)}{invoice.appointment.providerName ? ` · ${invoice.appointment.providerName}` : ""}</dd></div>}</dl>
          <section className="invoices-page__items"><h4>Itemized charges</h4><div className="invoices-page__table-wrap"><table><thead><tr><th>Description</th><th>Quantity</th><th>Unit price</th><th>Line total</th></tr></thead><tbody>{invoice.items.map((item, index) => <tr key={`${item.description}-${index}`}><td>{item.description}</td><td>{item.quantity}</td><td>{moneyText(item.unitPrice, invoice.currency)}</td><td>{moneyText(item.lineTotal, invoice.currency)}</td></tr>)}</tbody></table></div></section>
          <dl className="invoices-page__totals"><div><dt>Subtotal</dt><dd>{moneyText(invoice.subtotal, invoice.currency)}</dd></div>{invoice.discount && <div><dt>Discount{invoice.discount.description ? ` · ${invoice.discount.description}` : ""}</dt><dd>−{moneyText(invoice.discount.amount, invoice.currency)}</dd></div>}{invoice.taxes.map((tax, index) => <div key={`${tax.name}-${index}`}><dt>{tax.name}{tax.rate !== null ? ` (${tax.rate}%)` : ""}</dt><dd>{moneyText(tax.amount, invoice.currency)}</dd></div>)}<div className="invoices-page__grand-total"><dt>Total</dt><dd>{moneyText(invoice.total, invoice.currency)}</dd></div><div><dt>Paid</dt><dd>{moneyText(invoice.amountPaid, invoice.currency)}</dd></div>{invoice.refundedAmount > 0 && <div><dt>Refunded</dt><dd>{moneyText(invoice.refundedAmount, invoice.currency)}</dd></div>}<div><dt>Balance due</dt><dd>{moneyText(invoice.balance, invoice.currency)}</dd></div></dl>
          {downloadError && <p className="invoices-page__download-error" role="alert">{downloadError}</p>}
          {invoice.documentAvailable && <button type="button" className="invoices-page__download" onClick={download} disabled={downloading}><Download size={16} />{downloading ? "Preparing document…" : "Download invoice"}</button>}
        </article>}
      </div>
    </section>
  </main>;
}
