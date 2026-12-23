export const FINANCE_RANGE_OPTIONS = Object.freeze([
  { value: "7", label: "Last 7 days" },
  { value: "30", label: "Last 30 days" },
  { value: "90", label: "Last 90 days" },
  { value: "custom", label: "Custom date range" },
]);

export const INVOICE_SOURCE_LABELS = Object.freeze({
  consultation: "Consultation",
  lab_test: "Laboratory test",
  manual: "Manual charge",
  adjustment: "Adjustment",
});

export const financeRangeLabel = (range) => {
  if (!range?.from || !range?.to) return "the selected period";
  return `${range.from} to ${range.to}`;
};

export const rangeQueryFromState = (state = {}) => {
  if (state.value === "custom") {
    if (!state.from || !state.to) return null;
    return { from: state.from, to: state.to };
  }

  return { days: Number(state.value) || 30 };
};
