import mongoose from "mongoose";

import { STOCK_TRANSACTION_TYPES } from "../constants/pharmacy.js";

// Append-only stock movement ledger. Corrections are new transactions rather
// than edits to an existing row.
const stockTransactionSchema = new mongoose.Schema(
  {
    medicineId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Medicine",
      required: true,
      index: true,
    },
    batchId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "MedicineBatch",
      required: true,
      index: true,
    },
    type: {
      type: String,
      enum: STOCK_TRANSACTION_TYPES,
      required: true,
      index: true,
    },
    quantity: { type: Number, required: true, min: 1, max: 1_000_000 },
    reason: { type: String, required: true, trim: true, maxlength: 300 },
    actorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    referenceType: {
      type: String,
      enum: ["dispensing", "batch", "adjustment", "other"],
      default: "other",
    },
    referenceId: {
      type: mongoose.Schema.Types.ObjectId,
      default: null,
      index: true,
    },
    batchBalanceAfter: { type: Number, required: true, min: 0 },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    versionKey: false,
  },
);

stockTransactionSchema.index({ medicineId: 1, createdAt: -1, _id: -1 });
stockTransactionSchema.index({ batchId: 1, createdAt: -1, _id: -1 });

const StockTransaction = mongoose.model(
  "StockTransaction",
  stockTransactionSchema,
);

export default StockTransaction;
