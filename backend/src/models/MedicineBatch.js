import mongoose from "mongoose";

const medicineBatchSchema = new mongoose.Schema(
  {
    medicineId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Medicine",
      required: true,
      index: true,
    },
    batchNumber: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
      maxlength: 80,
    },
    receivedQuantity: {
      type: Number,
      required: true,
      min: 1,
      max: 1_000_000,
    },
    remainingQuantity: {
      type: Number,
      required: true,
      min: 0,
      max: 1_000_000,
    },
    manufacturingDate: { type: Date, default: null },
    expiryDate: { type: Date, required: true },
    receivedAt: { type: Date, required: true, default: Date.now },
    receivedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    supplierReference: { type: String, trim: true, maxlength: 160, default: "" },
    notes: { type: String, trim: true, maxlength: 500, default: "" },
  },
  { timestamps: true, versionKey: false },
);

medicineBatchSchema.index({ medicineId: 1, batchNumber: 1 }, { unique: true });
medicineBatchSchema.index({ medicineId: 1, expiryDate: 1 });
medicineBatchSchema.index({ expiryDate: 1, remainingQuantity: 1 });

const MedicineBatch = mongoose.model("MedicineBatch", medicineBatchSchema);

export default MedicineBatch;
