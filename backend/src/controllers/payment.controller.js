import { paymentIdParamsSchema, patientPaymentsQuerySchema, paymentStatusSummaryQuerySchema } from "../validators/payment.validators.js";
import { getPatientPaymentDetails, getPatientPayments, getPatientPaymentStatusSummary } from "../services/payment.service.js";

const errors = (error) => error.issues.map((issue) => ({ field: issue.path.join("."), message: issue.message }));

export const getMyPayments = async (req, res) => {
  const parsed = patientPaymentsQuerySchema.safeParse(req.query);
  if (!parsed.success) return res.status(400).json({ success: false, message: "Invalid payments query.", errors: errors(parsed.error) });
  const result = await getPatientPayments({ patientId: req.user.id, ...parsed.data });
  return res.status(200).json({ success: true, message: "Payment history retrieved successfully.", data: result });
};

export const getMyPaymentDetails = async (req, res) => {
  const parsed = paymentIdParamsSchema.safeParse(req.params);
  if (!parsed.success) return res.status(400).json({ success: false, message: "Invalid payment ID.", errors: errors(parsed.error) });
  const payment = await getPatientPaymentDetails({ patientId: req.user.id, ...parsed.data });
  return res.status(200).json({ success: true, message: "Payment transaction retrieved successfully.", data: { payment } });
};

export const getMyPaymentStatusSummary = async (req, res) => {
  const parsed = paymentStatusSummaryQuerySchema.safeParse(req.query);
  if (!parsed.success) return res.status(400).json({ success: false, message: "Invalid payment status summary query.", errors: errors(parsed.error) });
  const summary = await getPatientPaymentStatusSummary({ patientId: req.user.id });
  return res.status(200).json({ success: true, message: "Payment status summary retrieved successfully.", data: { summary } });
};
