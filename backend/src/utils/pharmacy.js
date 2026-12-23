export const normalizePharmacyText = (value) =>
  typeof value === "string"
    ? value.trim().replace(/\s+/g, " ").toLowerCase()
    : "";

export const normalizeBatchNumber = (value) =>
  typeof value === "string" ? value.trim().toUpperCase() : "";

// Prescription quantity is clinician-authored free text. Only a leading whole
// number is treated as a dispensable quantity; ambiguous text is never guessed.
export const parsePrescribedQuantity = (value) => {
  if (typeof value === "number" && Number.isInteger(value) && value > 0) {
    return value;
  }
  if (typeof value !== "string") return null;
  const match = value.trim().match(/^(\d+)(?:\s|$)/);
  if (!match) return null;
  const parsed = Number(match[1]);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
};

export const isSameStrength = (left, right) => {
  const normalizedLeft = normalizePharmacyText(left);
  const normalizedRight = normalizePharmacyText(right);
  if (!normalizedLeft || !normalizedRight) return true;
  return normalizedLeft === normalizedRight;
};

export const medicineMatchesPrescription = (medicine, medication) => {
  if (!medicine || !medication) return false;
  const prescribedNames = new Set(
    [medication.medicationName, medication.genericName, medication.brandName]
      .map(normalizePharmacyText)
      .filter(Boolean),
  );
  const catalogNames = [
    medicine.normalizedName,
    medicine.normalizedGenericName,
    medicine.normalizedBrandName,
  ].filter(Boolean);
  const nameMatches = catalogNames.some((name) => prescribedNames.has(name));
  if (!nameMatches) return false;
  return isSameStrength(medicine.strength, medication.strength);
};

export const batchStatusFor = (batch, { now = new Date(), warningDays = 30 } = {}) => {
  const expiry = batch?.expiryDate ? new Date(batch.expiryDate) : null;
  const remaining = Number(batch?.remainingQuantity) || 0;
  if (expiry && expiry.getTime() <= now.getTime()) return "expired";
  if (remaining <= 0) return "depleted";
  const warningTime = now.getTime() + warningDays * 24 * 60 * 60 * 1_000;
  if (expiry && expiry.getTime() <= warningTime) return "near_expiry";
  return "active";
};
