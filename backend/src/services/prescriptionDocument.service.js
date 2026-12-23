/**
 * Dependency-free, print-friendly prescription PDF builder.
 * All text comes from the prescription record and its authorized patient,
 * doctor, and appointment summaries; private consultation notes are excluded.
 */

const PAGE_WIDTH = 595;
const PAGE_HEIGHT = 842;
const MARGIN = 44;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2;
const CONTENT_BOTTOM = 790;
const BODY_COLOR = [0.12, 0.20, 0.27];
const MUTED_COLOR = [0.38, 0.46, 0.51];
const BRAND_COLOR = [0.02, 0.31, 0.25];
const ACCENT_COLOR = [0.02, 0.55, 0.43];
const PALE_COLOR = [0.92, 0.97, 0.95];
const BORDER_COLOR = [0.84, 0.89, 0.88];

const sanitize = (value) => String(value ?? "")
  .replace(/[\u2018\u2019]/g, "'")
  .replace(/[\u201C\u201D]/g, '"')
  .replace(/[\u2013\u2014]/g, "-")
  .replace(/\u00B0/g, " deg")
  .replace(/\u00B2/g, "2")
  .replace(/\u2026/g, "...")
  .replace(/[^\x20-\x7E]/g, "?")
  .replace(/\s+/g, " ")
  .trim();

const escapePdfText = (value) => String(value ?? "")
  .replace(/\\/g, "\\\\")
  .replace(/\(/g, "\\(")
  .replace(/\)/g, "\\)")
  .replace(/[\r\n]+/g, " ");

const wrap = (text, maximum = 88) => {
  const value = sanitize(text);
  if (!value) return [];
  const words = value.split(" ");
  const lines = [];
  let current = "";
  for (const word of words) {
    if (word.length > maximum) {
      if (current) lines.push(current);
      current = "";
      for (let index = 0; index < word.length; index += maximum) lines.push(word.slice(index, index + maximum));
    } else if (!current) current = word;
    else if (`${current} ${word}`.length <= maximum) current += ` ${word}`;
    else { lines.push(current); current = word; }
  }
  if (current) lines.push(current);
  return lines;
};

const asDate = (value) => {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};

const formatDate = (value) => {
  const date = asDate(value);
  return date ? new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "short", day: "2-digit", year: "numeric" }).format(date) : "Not recorded";
};

const formatDateTime = (value) => {
  const date = asDate(value);
  return date ? `${new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "short", day: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: true }).format(date)} UTC` : "Not recorded";
};

const fmt = (number) => Number(number.toFixed(3)).toString();
const color = (rgb, operator = "rg") => `${rgb.map(fmt).join(" ")} ${operator}`;
const text = (value, x, baseline, { size = 9, bold = false, fill = BODY_COLOR } = {}) =>
  `BT /${bold ? "F2" : "F1"} ${fmt(size)} Tf ${color(fill)} 1 0 0 1 ${fmt(x)} ${fmt(PAGE_HEIGHT - baseline)} Tm (${escapePdfText(sanitize(value))}) Tj ET`;
const rect = (x, top, width, height, fill, stroke = null) => {
  const y = PAGE_HEIGHT - top - height;
  const commands = [];
  if (fill) commands.push(color(fill), `${fmt(x)} ${fmt(y)} ${fmt(width)} ${fmt(height)} re f`);
  if (stroke) commands.push(color(stroke, "RG"), "0.7 w", `${fmt(x)} ${fmt(y)} ${fmt(width)} ${fmt(height)} re S`);
  return commands.join("\n");
};
const line = (x1, top1, x2, top2, stroke = BORDER_COLOR, width = 0.7) =>
  `${color(stroke, "RG")} ${fmt(width)} w ${fmt(x1)} ${fmt(PAGE_HEIGHT - top1)} m ${fmt(x2)} ${fmt(PAGE_HEIGHT - top2)} l S`;

const createPage = (pageNumber) => {
  const commands = [];
  if (pageNumber === 1) {
    commands.push(rect(0, 0, PAGE_WIDTH, 12, BRAND_COLOR));
    // A simple vector clinic mark keeps the PDF self-contained and sharp in print.
    commands.push(rect(MARGIN, 34, 38, 38, BRAND_COLOR));
    commands.push(rect(MARGIN + 16, 41, 6, 24, [1, 1, 1]));
    commands.push(rect(MARGIN + 7, 50, 24, 6, [1, 1, 1]));
    commands.push(text("ClinicFlow AI", MARGIN + 49, 51, { size: 17, bold: true, fill: BRAND_COLOR }));
    commands.push(text("CLINICAL CARE  |  PRESCRIPTION RECORD", MARGIN + 50, 67, { size: 7.2, bold: true, fill: MUTED_COLOR }));
    commands.push(text("PRESCRIPTION", PAGE_WIDTH - MARGIN - 107, 47, { size: 8, bold: true, fill: ACCENT_COLOR }));
    commands.push(line(MARGIN, 86, PAGE_WIDTH - MARGIN, 86, BORDER_COLOR, 1));
  } else {
    commands.push(rect(0, 0, PAGE_WIDTH, 7, BRAND_COLOR));
    commands.push(text("ClinicFlow AI  /  PRESCRIPTION", MARGIN, 37, { size: 9, bold: true, fill: BRAND_COLOR }));
    commands.push(line(MARGIN, 49, PAGE_WIDTH - MARGIN, 49, BORDER_COLOR, 0.8));
  }
  commands.push(line(MARGIN, 806, PAGE_WIDTH - MARGIN, 806, BORDER_COLOR, 0.8));
  commands.push(text("CONFIDENTIAL HEALTH INFORMATION  |  Keep this document for your records", MARGIN, 823, { size: 7, fill: MUTED_COLOR }));
  commands.push(text(`PAGE ${pageNumber}`, PAGE_WIDTH - MARGIN - 43, 823, { size: 7, bold: true, fill: MUTED_COLOR }));
  return { commands, y: pageNumber === 1 ? 104 : 65 };
};

const buildPdf = (pages) => {
  const objects = [];
  objects[1] = "<< /Type /Catalog /Pages 2 0 R >>";
  objects[3] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>";
  objects[4] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>";
  const kids = [];
  let nextObject = 5;
  for (const page of pages) {
    const content = page.commands.join("\n");
    const contentObject = nextObject++;
    const pageObject = nextObject++;
    objects[contentObject] = `<< /Length ${Buffer.byteLength(content, "latin1")} >>\nstream\n${content}\nendstream`;
    objects[pageObject] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_WIDTH} ${PAGE_HEIGHT}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentObject} 0 R >>`;
    kids.push(`${pageObject} 0 R`);
  }
  objects[2] = `<< /Type /Pages /Kids [${kids.join(" ")}] /Count ${kids.length} >>`;
  let pdf = "%PDF-1.4\n%\xE2\xE3\xCF\xD3\n";
  const offsets = [];
  for (let index = 1; index < objects.length; index += 1) {
    offsets[index] = Buffer.byteLength(pdf, "latin1");
    pdf += `${index} 0 obj\n${objects[index]}\nendobj\n`;
  }
  const xrefOffset = Buffer.byteLength(pdf, "latin1");
  pdf += `xref\n0 ${objects.length}\n0000000000 65535 f \n`;
  for (let index = 1; index < objects.length; index += 1) pdf += `${String(offsets[index]).padStart(10, "0")} 00000 n \n`;
  pdf += `trailer\n<< /Size ${objects.length} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
  return pdf;
};

export const buildPrescriptionPdf = ({ prescription, doctor, patient, appointment }) => {
  const pages = [];
  let page = createPage(1);
  pages.push(page);

  const nextPage = () => {
    page = createPage(pages.length + 1);
    pages.push(page);
  };
  const ensureSpace = (height) => {
    if (page.y + height > CONTENT_BOTTOM) nextPage();
  };
  const addText = (value, options = {}) => {
    const { size = 9, bold = false, fill = BODY_COLOR, indent = 0, gap = 15 } = options;
    const lines = wrap(value, options.maxChars || 90);
    if (!lines.length) return;
    ensureSpace(lines.length * gap + 3);
    for (const item of lines) {
      page.commands.push(text(item, MARGIN + indent, page.y + size, { size, bold, fill }));
      page.y += gap;
    }
  };
  const section = (heading) => {
    ensureSpace(30);
    page.commands.push(rect(MARGIN, page.y, 4, 17, ACCENT_COLOR));
    page.commands.push(text(heading.toUpperCase(), MARGIN + 12, page.y + 12, { size: 9, bold: true, fill: BRAND_COLOR }));
    page.y += 20;
  };
  const field = (label, value, x, top, width) => {
    page.commands.push(text(label, x, top + 8, { size: 6.7, bold: true, fill: MUTED_COLOR }));
    const lines = wrap(value || "Not recorded", Math.max(12, Math.floor(width / 5.1)));
    lines.slice(0, 3).forEach((item, index) => page.commands.push(text(item, x, top + 23 + index * 12, { size: 8.8, fill: BODY_COLOR })));
  };
  const infoCard = (fields, height = 69) => {
    ensureSpace(height + 5);
    page.commands.push(rect(MARGIN, page.y, CONTENT_WIDTH, height, [1, 1, 1], BORDER_COLOR));
    const columns = fields.length;
    const cellWidth = (CONTENT_WIDTH - 24) / columns;
    fields.forEach(([label, value], index) => field(label, value, MARGIN + 12 + index * cellWidth, page.y + 7, cellWidth - 12));
    page.y += height + 9;
  };

  // Prescription title and key identifiers.
  page.commands.push(text("Prescription", MARGIN, page.y + 23, { size: 22, bold: true, fill: BRAND_COLOR }));
  page.commands.push(text(prescription.finalizedAt ? "FINALIZED" : "DRAFT", PAGE_WIDTH - MARGIN - 69, page.y + 18, { size: 7.3, bold: true, fill: prescription.finalizedAt ? ACCENT_COLOR : MUTED_COLOR }));
  page.y += 34;
  const rxTop = page.y;
  page.commands.push(rect(MARGIN, rxTop, CONTENT_WIDTH, 47, PALE_COLOR));
  field("Prescription number", prescription.prescriptionNumber || "Not recorded", MARGIN + 12, rxTop + 4, 200);
  field("Issue date", formatDate(prescription.issueDate), MARGIN + 228, rxTop + 4, 135);
  field("Valid until", formatDate(prescription.validUntil), MARGIN + 370, rxTop + 4, 125);
  page.y += 58;

  section("Patient");
  infoCard([
    ["Patient name", patient?.name || "Patient"],
    ["Date of birth", patient?.dateOfBirth ? formatDate(patient.dateOfBirth) : "Not recorded"],
    ["Blood group", patient?.bloodGroup || "Not recorded"],
  ], 40);

  section("Prescriber");
  infoCard([
    ["Clinician", doctor?.name || "Clinician"],
    ["Designation", doctor?.designation || "Not recorded"],
    ["Department", doctor?.department || "Not recorded"],
  ], 40);
  if (Array.isArray(doctor?.qualifications) && doctor.qualifications.length) {
    addText(`Qualifications: ${doctor.qualifications.map((item) => item.degree).filter(Boolean).join(", ")}`, { size: 8, fill: MUTED_COLOR, gap: 13 });
  }

  if (appointment) {
    section("Appointment");
    infoCard([
      ["Scheduled", formatDateTime(appointment.scheduledAt)],
      ["Visit type", appointment.type ? String(appointment.type).replaceAll("_", " ") : "Not recorded"],
      ["Reference", appointment.id || "Not recorded"],
    ], 40);
  }

  section("Medications");
  const medications = Array.isArray(prescription.medications) ? prescription.medications : [];
  if (!medications.length) {
    addText("No medication details are recorded.", { size: 9, fill: MUTED_COLOR });
  }
  medications.forEach((medication, index) => {
    const details = [
      medication.genericName ? ["Generic name", medication.genericName] : null,
      medication.brandName ? ["Brand name", medication.brandName] : null,
      medication.dosage ? ["Dosage", `${medication.dosage}${medication.dosageUnit ? ` ${medication.dosageUnit}` : ""}`] : null,
      medication.route ? ["Route", medication.route] : null,
      medication.frequency ? ["Frequency", medication.frequency] : null,
      medication.duration ? ["Duration", medication.duration] : null,
      medication.quantity ? ["Quantity", medication.quantity] : null,
      medication.refills !== undefined && medication.refills !== null ? ["Refills", medication.refills] : null,
    ].filter(Boolean);
    const halfRows = Math.ceil(details.length / 2);
    const noteLines = medication.instructions ? wrap(`Instructions: ${medication.instructions}`, 91) : [];
    const cardHeight = 40 + halfRows * 22 + (noteLines.length ? 12 + noteLines.length * 12 : 0);
    ensureSpace(cardHeight + 9);
    const top = page.y;
    page.commands.push(rect(MARGIN, top, CONTENT_WIDTH, cardHeight, [1, 1, 1], BORDER_COLOR));
    page.commands.push(rect(MARGIN, top, 4, cardHeight, ACCENT_COLOR));
    const medName = `${index + 1}. ${medication.medicationName || "Medication"}${medication.strength ? `  |  ${medication.strength}` : ""}`;
    page.commands.push(text(medName, MARGIN + 14, top + 20, { size: 10, bold: true, fill: BRAND_COLOR }));
    details.forEach(([label, value], itemIndex) => {
      const row = Math.floor(itemIndex / 2);
      const column = itemIndex % 2;
      const x = MARGIN + 14 + column * (CONTENT_WIDTH / 2);
      const y = top + 36 + row * 22;
      page.commands.push(text(`${label}:`, x, y, { size: 7.4, bold: true, fill: MUTED_COLOR }));
      page.commands.push(text(String(value), x + 62, y, { size: 8, fill: BODY_COLOR }));
    });
    if (noteLines.length) {
      const noteTop = top + 37 + halfRows * 22;
      noteLines.forEach((item, lineIndex) => page.commands.push(text(item, MARGIN + 14, noteTop + lineIndex * 12, { size: 7.7, fill: BODY_COLOR })));
    }
    page.y += cardHeight + 9;
  });

  if (prescription.instructions) {
    const lines = wrap(prescription.instructions, 91);
    const height = Math.max(39, 20 + lines.length * 13);
    ensureSpace(height + 36);
    section("General instructions");
    page.commands.push(rect(MARGIN, page.y, CONTENT_WIDTH, height, PALE_COLOR));
    lines.forEach((item, index) => page.commands.push(text(item, MARGIN + 12, page.y + 19 + index * 13, { size: 8.5, fill: BODY_COLOR })));
    page.y += height + 9;
  }

  if (prescription.notes) {
    const lines = wrap(prescription.notes, 91);
    const height = Math.max(39, 20 + lines.length * 13);
    ensureSpace(height + 36);
    section("Additional notes");
    page.commands.push(rect(MARGIN, page.y, CONTENT_WIDTH, height, [0.98, 0.98, 0.96]));
    lines.forEach((item, index) => page.commands.push(text(item, MARGIN + 12, page.y + 19 + index * 13, { size: 8.5, fill: BODY_COLOR })));
    page.y += height + 9;
  }

  ensureSpace(35);
  page.commands.push(text(`Generated ${formatDateTime(new Date())}`, MARGIN, page.y + 8, { size: 7.2, fill: MUTED_COLOR }));
  page.y += 13;
  page.commands.push(text("This document reflects the prescription recorded by the prescribing clinician.", MARGIN, page.y + 8, { size: 7.2, fill: MUTED_COLOR }));

  return Buffer.from(buildPdf(pages), "latin1");
};

export const prescriptionDocumentInternal = { sanitize, wrap, escapePdfText };
