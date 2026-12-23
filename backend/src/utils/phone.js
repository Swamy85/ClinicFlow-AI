export const normalizePhoneDigits = (value) => {
  if (typeof value !== "string") return "";
  return value.replace(/\D/g, "");
};

export const isValidPhoneNumber = (value) => {
  if (typeof value !== "string") return false;
  if (!/^\+?[0-9().\-\s]+$/.test(value.trim())) return false;

  const digits = normalizePhoneDigits(value);
  return digits.length >= 7 && digits.length <= 15;
};
