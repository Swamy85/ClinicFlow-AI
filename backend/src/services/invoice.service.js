import Invoice, { PATIENT_VISIBLE_INVOICE_STATUSES } from "../models/Invoice.js";
import { generateDocumentDeliveryUrl } from "./labReportDocument.service.js";

const validId = (value) => typeof value === "string" && /^[a-f\d]{24}$/i.test(value);
const fail = (message, statusCode) => Object.assign(new Error(message), { statusCode });
const visibleFilter = (patientId, status) => ({
  patientId,
  status: status === "all" ? { $in: PATIENT_VISIBLE_INVOICE_STATUSES } : status,
  issuedAt: { $lte: new Date() },
});
const appointmentPopulate = {
  path: "appointmentId",
  select: "_id scheduledAt type doctorId",
  match: { patientId: undefined },
  populate: { path: "doctorId", select: "_id fullName role", match: { role: "doctor" } },
};

const serializeAppointment = (appointment) => appointment ? ({
  id: String(appointment._id),
  scheduledAt: appointment.scheduledAt ? new Date(appointment.scheduledAt).toISOString() : null,
  type: appointment.type || null,
  providerName: appointment.doctorId?.role === "doctor" ? appointment.doctorId.fullName : null,
}) : null;

const hasDocument = (document) => Boolean(
  document?.provider === "cloudinary" && document.publicId && Number.isInteger(Number(document.version)) && Number(document.version) > 0 && document.format,
);

const moneyValue = (value) => Number.isFinite(Number(value)) ? Math.round(Number(value) * 100) / 100 : 0;

const invoiceBalance = (invoice) => {
  if (Number.isFinite(Number(invoice.balance))) return Math.max(0, moneyValue(invoice.balance));
  return Math.max(0, moneyValue(moneyValue(invoice.total) - moneyValue(invoice.amountPaid) + moneyValue(invoice.refundedAmount)));
};

const serializeSummary = (invoice) => ({
  id: String(invoice._id),
  invoiceNumber: invoice.invoiceNumber,
  issuedAt: new Date(invoice.issuedAt).toISOString(),
  dueDate: invoice.dueDate ? new Date(invoice.dueDate).toISOString() : null,
  currency: invoice.currency,
  total: invoice.total,
  amountPaid: moneyValue(invoice.amountPaid),
  refundedAmount: moneyValue(invoice.refundedAmount),
  balance: invoiceBalance(invoice),
  status: invoice.status,
  appointment: serializeAppointment(invoice.appointmentId),
  documentAvailable: hasDocument(invoice.document),
});

const serializeDetails = (invoice) => ({
  ...serializeSummary(invoice),
  items: (invoice.items || []).map((item) => ({
    description: item.description,
    quantity: item.quantity,
    unitPrice: item.unitPrice,
    lineTotal: item.lineTotal,
  })),
  subtotal: invoice.subtotal,
  discount: invoice.discount?.amount !== undefined ? {
    amount: invoice.discount.amount,
    description: invoice.discount.description || null,
  } : null,
  taxes: (invoice.taxes || []).map((tax) => ({ name: tax.name, rate: tax.rate ?? null, amount: tax.amount })),
  recordedAt: invoice.createdAt ? new Date(invoice.createdAt).toISOString() : null,
});

const validatePatient = (patientId) => {
  if (!validId(patientId)) throw fail("Authenticated patient identity is invalid.", 401);
};

export const getPatientInvoices = async ({ patientId, page = 1, limit = 10, status = "all" }) => {
  validatePatient(patientId);
  const filter = visibleFilter(patientId, status);
  const populatedAppointment = { ...appointmentPopulate, match: { patientId } };
  const [invoices, total] = await Promise.all([
    Invoice.find(filter)
      .select("invoiceNumber issuedAt dueDate currency subtotal total amountPaid refundedAmount balance status appointmentId document")
      .populate(populatedAppointment)
      .sort({ issuedAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    Invoice.countDocuments(filter),
  ]);
  return {
    invoices: invoices.map(serializeSummary),
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
  };
};

export const getPatientInvoiceDetails = async ({ patientId, invoiceId }) => {
  validatePatient(patientId);
  if (!validId(invoiceId)) throw fail("Invalid invoice ID.", 400);
  const invoice = await Invoice.findOne({ _id: invoiceId, ...visibleFilter(patientId, "all") })
    .select("invoiceNumber issuedAt dueDate currency total amountPaid refundedAmount balance status items subtotal discount taxes appointmentId document createdAt")
    .populate({ ...appointmentPopulate, match: { patientId } })
    .lean();
  if (!invoice) throw fail("Invoice not found.", 404);
  return serializeDetails(invoice);
};

export const getPatientInvoiceDocument = async ({ patientId, invoiceId, download = false, storage = { generateDocumentDeliveryUrl } }) => {
  validatePatient(patientId);
  if (!validId(invoiceId)) throw fail("Invalid invoice ID.", 400);
  const invoice = await Invoice.findOne({ _id: invoiceId, ...visibleFilter(patientId, "all") })
    .select("document")
    .lean();
  if (!invoice || !hasDocument(invoice.document)) throw fail("Invoice document not found.", 404);
  const { publicId, version, format } = invoice.document;
  return { documentUrl: storage.generateDocumentDeliveryUrl({ publicId, version, format, download }) };
};
