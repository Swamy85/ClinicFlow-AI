import mongoose from "mongoose";

import { BILLING_CURRENCY } from "../constants/billing.js";

// Laboratory test pricing is intentionally a small, separate configuration
// collection because the repository did not previously contain laboratory
// prices. Billing staff may read this configuration but may never invent a
// price in an invoice request.
const labTestPriceSchema = new mongoose.Schema({
  testCode: { type: String, trim: true, uppercase: true, maxlength: 60, default: null },
  testName: { type: String, required: true, trim: true, maxlength: 200 },
  normalizedName: { type: String, required: true, trim: true, maxlength: 200, index: true },
  amount: { type: Number, required: true, min: 0 },
  currency: {
    type: String,
    required: true,
    uppercase: true,
    trim: true,
    match: /^[A-Z]{3}$/,
    default: BILLING_CURRENCY,
  },
  active: { type: Boolean, default: true, index: true },
  effectiveFrom: { type: Date, default: Date.now },
}, { timestamps: true, versionKey: false });

labTestPriceSchema.index(
  { testCode: 1 },
  { unique: true, partialFilterExpression: { testCode: { $type: "string" } } },
);
labTestPriceSchema.index({ normalizedName: 1, active: 1 });

export default mongoose.model("LabTestPrice", labTestPriceSchema);
