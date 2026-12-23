import mongoose from "mongoose";

import {
  INVENTORY_ALERT_STATUS,
  INVENTORY_ALERT_TYPE,
} from "../constants/pharmacy.js";

// Persisted alert state so low-stock and expiry notifications are created once
// per unresolved condition and can be explicitly resolved on replenishment.
const inventoryAlertSchema = new mongoose.Schema(
  {
    type: {
      type: String,
      enum: Object.values(INVENTORY_ALERT_TYPE),
      required: true,
      index: true,
    },
    medicineId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Medicine",
      required: true,
      index: true,
    },
    batchId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "MedicineBatch",
      default: null,
    },
    status: {
      type: String,
      enum: Object.values(INVENTORY_ALERT_STATUS),
      required: true,
      default: INVENTORY_ALERT_STATUS.OPEN,
      index: true,
    },
    dedupeKey: { type: String, required: true, trim: true, maxlength: 200 },
    threshold: { type: Number, min: 0, default: null },
    availableQuantity: { type: Number, min: 0, default: null },
    message: { type: String, required: true, trim: true, maxlength: 300 },
    openedAt: { type: Date, required: true, default: Date.now },
    resolvedAt: { type: Date, default: null },
    resolvedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    resolutionReason: { type: String, trim: true, maxlength: 300, default: "" },
  },
  { timestamps: true, versionKey: false },
);

inventoryAlertSchema.index(
  { dedupeKey: 1 },
  {
    unique: true,
    partialFilterExpression: { status: INVENTORY_ALERT_STATUS.OPEN },
  },
);
inventoryAlertSchema.index({ type: 1, status: 1, createdAt: -1 });

const InventoryAlert = mongoose.model("InventoryAlert", inventoryAlertSchema);

export default InventoryAlert;
