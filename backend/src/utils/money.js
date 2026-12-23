// The repository stores invoice and payment amounts as decimal numbers. All
// arithmetic is rounded to two decimal places on the server so client input
// can never influence a stored total.
export const roundMoney = (value) => {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
};

export const moneyAtLeastZero = (value) => Math.max(0, roundMoney(value));

export const calculateLineTotal = (quantity, unitPrice) =>
  moneyAtLeastZero(Number(quantity) * Number(unitPrice));
