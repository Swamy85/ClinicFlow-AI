import mongoose from "mongoose";

import {
  MEDICINE_CATEGORIES,
  MEDICINE_DOSAGE_FORMS,
  MEDICINE_STATUS,
  MEDICINE_STATUSES,
  MEDICINE_UNITS,
} from "../constants/pharmacy.js";
import { normalizePharmacyText } from "../utils/pharmacy.js";

const medicineSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 160 },
    normalizedName: { type: String, required: true, trim: true, maxlength: 160 },
    genericName: { type: String, trim: true, maxlength: 160, default: "" },
    normalizedGenericName: {
      type: String,
      trim: true,
      maxlength: 160,
      default: "",
    },
    brandName: { type: String, trim: true, maxlength: 160, default: "" },
    normalizedBrandName: {
      type: String,
      trim: true,
      maxlength: 160,
      default: "",
    },
    sku: { type: String, trim: true, uppercase: true, maxlength: 60, default: null },
    category: {
      type: String,
      enum: MEDICINE_CATEGORIES,
      required: true,
      default: "other",
    },
    dosageForm: {
      type: String,
      enum: MEDICINE_DOSAGE_FORMS,
      required: true,
      default: "other",
    },
    strength: { type: String, trim: true, maxlength: 80, default: "" },
    normalizedStrength: {
      type: String,
      trim: true,
      maxlength: 80,
      default: "",
    },
    unit: {
      type: String,
      enum: MEDICINE_UNITS,
      required: true,
      default: "unit",
    },
    manufacturer: { type: String, trim: true, maxlength: 160, default: "" },
    reorderLevel: {
      type: Number,
      required: true,
      min: 0,
      max: 1_000_000,
      default: 10,
    },
    status: {
      type: String,
      enum: MEDICINE_STATUSES,
      default: MEDICINE_STATUS.ACTIVE,
      index: true,
    },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true, versionKey: false },
);

medicineSchema.pre("validate", function applyNormalizedMedicineValues() {
  this.normalizedName = normalizePharmacyText(this.name);
  this.normalizedGenericName = normalizePharmacyText(this.genericName);
  this.normalizedBrandName = normalizePharmacyText(this.brandName);
  this.normalizedStrength = normalizePharmacyText(this.strength);
  if (!this.sku) this.sku = null;
});

medicineSchema.index(
  { normalizedName: 1, normalizedStrength: 1 },
  { unique: true },
);
medicineSchema.index(
  { sku: 1 },
  { unique: true, partialFilterExpression: { sku: { $type: "string" } } },
);
medicineSchema.index({ normalizedGenericName: 1, status: 1 });
medicineSchema.index({ normalizedBrandName: 1, status: 1 });

const Medicine = mongoose.model("Medicine", medicineSchema);

export default Medicine;
