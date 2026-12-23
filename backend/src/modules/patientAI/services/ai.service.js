import { resolveProvider as _resolveProvider } from "../providers/providerFactory.js";
import { getSystemPrompt } from "../prompts/system.prompt.js";
import { retrievePatientContext } from "./patientData.service.js";

let _providerResolver = _resolveProvider;
let _contextRetriever = retrievePatientContext;

/**
 * For testing only: override the provider resolver.
 * @param {Function} fn
 */
export const setProviderResolver = (fn) => {
  _providerResolver = fn;
};

export const clearProviderResolver = () => {
  _providerResolver = _resolveProvider;
};

/**
 * For testing only: override the patient-context retriever so synthetic
 * fixtures can be injected without a database. Production always uses the
 * real, authorized data-retrieval service unless a test opts in.
 * @param {Function} fn
 */
export const setContextRetriever = (fn) => {
  _contextRetriever = fn;
};

export const clearContextRetriever = () => {
  _contextRetriever = retrievePatientContext;
};

const MAX_CONTEXT_MESSAGES = 10;

const isValidPatientId = (value) =>
  typeof value === "string" && /^[a-f\d]{24}$/i.test(value);

const validatePatientId = (patientId) => {
  if (!isValidPatientId(patientId)) {
    const error = new Error("Authenticated patient identity is invalid.");
    error.statusCode = 401;
    throw error;
  }
};

const formatDoctorName = (name) => {
  if (!name) return "a doctor";
  return /^dr\.?\s/i.test(name) ? name : `Dr. ${name}`;
};

const formatMedicationLine = (medication) => {
  const parts = [
    medication.name,
    medication.strength,
    medication.dosage ? `${medication.dosage}` : null,
    medication.route ? `by ${medication.route}` : null,
    medication.frequency,
    medication.duration ? `for ${medication.duration}` : null,
  ].filter(Boolean);

  return (
    `    - ${parts.join(", ")}` +
    (medication.instructions ? `; instructions: ${medication.instructions}` : "")
  );
};

export const formatContextForPrompt = (context) => {
  const sections = [];
  const timezone =
    context.timezone || context.appointments?.timezone || "Asia/Kolkata";

  sections.push(
    `CLINIC TIMEZONE: ${timezone}. All appointment and payment times below are local clinic times.`
  );

  if (context.appointments?.upcoming?.length) {
    sections.push(
      "UPCOMING APPOINTMENTS:\n" +
        context.appointments.upcoming
          .map(
            (a) =>
              `- ${a.scheduledAt} with ${formatDoctorName(a.doctorName)}` +
              ` (${a.status || "unknown status"}, ${a.type || "appointment type not specified"}` +
              `${a.durationMinutes ? `, ${a.durationMinutes} minutes` : ""})`
          )
          .join("\n")
    );
  } else {
    sections.push("UPCOMING APPOINTMENTS: None scheduled.");
  }

  const upcomingIds = new Set(
    (context.appointments?.upcoming || []).map((appointment) => appointment.id)
  );
  const recentAppointments = (context.appointments?.recent || []).filter(
    (appointment) => !upcomingIds.has(appointment.id)
  );

  if (recentAppointments.length) {
    sections.push(
      "RECENT APPOINTMENTS (most recent first):\n" +
        recentAppointments
          .map(
            (a) =>
              `- ${a.scheduledAt} with ${formatDoctorName(a.doctorName)}` +
              ` (${a.status || "unknown status"}, ${a.type || "appointment type not specified"})` +
              (a.cancellationReason ? `, reason: ${a.cancellationReason}` : "")
          )
          .join("\n")
    );
  }

  if (context.medicalHistory?.length) {
    sections.push(
      "MEDICAL HISTORY:\n" +
        context.medicalHistory
          .map(
            (h) =>
              `- ${h.title} (${h.category || "uncategorized"})` +
              (h.occurredAt ? `, occurred ${h.occurredAt}` : "")
          )
          .join("\n")
    );
  } else {
    sections.push("MEDICAL HISTORY: No records found.");
  }

  if (context.allergies?.length) {
    sections.push(
      "ALLERGIES:\n" +
        context.allergies
          .map(
            (a) =>
              `- ${a.name} (${a.severity || "severity not recorded"}, ` +
              `status: ${a.status || "not recorded"})` +
              (a.reaction ? `, reaction: ${a.reaction}` : "")
          )
          .join("\n")
    );
  } else {
    sections.push("ALLERGIES: No records found.");
  }

  if (context.conditions?.length) {
    sections.push(
      "EXISTING CONDITIONS:\n" +
        context.conditions
          .map(
            (c) =>
              `- ${c.name} (${c.status || "status not recorded"}, ` +
              `severity: ${c.severity || "not recorded"})` +
              (c.diagnosedAt ? `, diagnosed ${c.diagnosedAt}` : "")
          )
          .join("\n")
    );
  } else {
    sections.push("EXISTING CONDITIONS: No records found.");
  }

  if (context.clinicalNotes?.length) {
    sections.push(
      "RELEASED CLINICAL NOTES:\n" +
        context.clinicalNotes
          .map(
            (n) =>
              `- ${n.title}` +
              (n.author ? ` by ${formatDoctorName(n.author)}` : "") +
              (n.releasedAt ? `, released ${n.releasedAt}` : "") +
              `\n  Content: ${n.content || "Content unavailable."}`
          )
          .join("\n")
    );
  } else {
    sections.push("RELEASED CLINICAL NOTES: None released.");
  }

  if (context.labReports?.length) {
    sections.push(
      "LAB REPORTS:\n" +
        context.labReports
          .map(
            (r) =>
              `- ${r.title}` +
              (r.testName ? ` (${r.testName})` : "") +
              (r.reportDate ? `, dated ${r.reportDate}` : "") +
              `, status: ${r.status || "not specified"}` +
              (r.hasDocument
                ? ", report document available in the portal (the assistant cannot read report document contents)"
                : ", no report document attached")
          )
          .join("\n")
    );
  } else {
    sections.push("LAB REPORTS: No available reports.");
  }

  if (context.diagnosticReports?.length) {
    sections.push(
      "DIAGNOSTIC REPORTS:\n" +
        context.diagnosticReports
          .map(
            (r) =>
              `- ${r.title}` +
              (r.procedureName ? ` (${r.procedureName})` : "") +
              (r.reportDate ? `, dated ${r.reportDate}` : "") +
              `, status: ${r.status || "not specified"}` +
              (r.hasDocument
                ? ", report document available in the portal (the assistant cannot read report document contents)"
                : ", no report document attached")
          )
          .join("\n")
    );
  } else {
    sections.push("DIAGNOSTIC REPORTS: No available reports.");
  }

  if (context.prescriptions?.length) {
    sections.push(
      "PRESCRIPTIONS:\n" +
        context.prescriptions
          .map((p) => {
            const medications = p.medications?.length
              ? p.medications.map(formatMedicationLine).join("\n")
              : p.detailsAvailable
                ? "    - No medication entries are recorded."
                : "    - Medication details are unavailable for this prescription.";

            return (
              `- Prescription ${p.prescriptionNumber || "unknown number"}` +
              ` (${p.status || "status not recorded"}, issued ${p.issueDate || "date not recorded"}` +
              `${p.doctorName ? `, prescribed by ${formatDoctorName(p.doctorName)}` : ""})` +
              (p.instructions ? `\n  Prescription instructions: ${p.instructions}` : "") +
              `\n  Medications:\n${medications}`
            );
          })
          .join("\n")
    );
  } else {
    sections.push("PRESCRIPTIONS: No released prescriptions.");
  }

  if (context.invoices?.length) {
    sections.push(
      "INVOICES:\n" +
        context.invoices
          .map(
            (i) =>
              `- ${i.invoiceNumber || "unknown"}` +
              ` (${i.status || "status not recorded"}, total ${i.currency || ""} ${i.total || "0"}, balance ${i.balance || "0"})`
          )
          .join("\n")
    );
  } else {
    sections.push("INVOICES: No invoices found.");
  }

  if (context.payments?.length) {
    sections.push(
      "PAYMENTS:\n" +
        context.payments
          .map(
            (p) =>
              `- ${p.currency || ""} ${p.amount || "0"} on ${p.transactionDate || "date not recorded"} (${p.status || "status not recorded"})`
          )
          .join("\n")
    );
  } else {
    sections.push("PAYMENTS: No payment history.");
  }

  return sections.join("\n\n");
};

/**
 * Generate an AI assistant response grounded in the authenticated patient's
 * authorized data.
 *
 * @param {string} patientId - Authenticated patient ObjectId string
 * @param {string} userMessage - The patient's message (untrusted input)
 * @param {Array<{role, content}>} recentMessages - Recent conversation messages
 * @param {object} options - Provider options
 * @returns {Promise<{reply: string, sources: string[], grounded: boolean}>}
 */
export const generateAssistantResponse = async ({
  patientId,
  userMessage,
  recentMessages = [],
  options = {},
}) => {
  validatePatientId(patientId);

  if (!userMessage || typeof userMessage !== "string") {
    const error = new Error("Message is required.");
    error.statusCode = 400;
    throw error;
  }

  const provider = _providerResolver();

  // Decide whether this query should be grounded in patient data.
  const groundingKeywords = [
    "appointment",
    "appointments",
    "prescription",
    "prescriptions",
    "prescribed",
    "medication",
    "medications",
    "medicine",
    "medicines",
    "drug",
    "drugs",
    "report",
    "reports",
    "result",
    "results",
    "lab",
    "laboratory",
    "diagnostic",
    "x-ray",
    "mri",
    "ct scan",
    "ultrasound",
    "ecg",
    "invoice",
    "invoices",
    "bill",
    "billing",
    "payment",
    "payments",
    "balance",
    "allergy",
    "allergies",
    "allergic",
    "reaction",
    "condition",
    "conditions",
    "medical history",
    "clinical note",
    "clinical notes",
    "doctor",
    "doctors",
    "visit",
    "visits",
    "visited",
    "last appointment",
    "last visit",
    "past appointment",
    "past appointments",
    "previous appointment",
    "previous appointments",
    "my next",
    "my upcoming",
    "my last",
    "my past",
    "my previous",
    "my record",
    "my records",
    "outstanding",
    "unpaid",
    "dosage",
    "frequency",
    "instructions",
  ];

  const lowerMessage = userMessage.toLowerCase();
  const wantsPatientData = groundingKeywords.some((keyword) =>
    lowerMessage.includes(keyword)
  );

  let context = null;
  let grounded = false;
  let sources = [];

  if (wantsPatientData) {
    try {
      context = await _contextRetriever(patientId);
      grounded = true;
      sources = [
        "appointments",
        "medical history",
        "allergies",
        "conditions",
        "clinical notes",
        "lab reports",
        "diagnostic reports",
        "prescriptions",
        "invoices",
        "payments",
      ];
    } catch (error) {
      context = null;
      grounded = false;
      sources = [];
    }
  }

  // Build the conversation for the provider: system prompt first, then recent
  // patient/assistant messages, then the current user message.
  const systemPrompt = getSystemPrompt();
  const contextBlock = context
    ? `\n\nPATIENT-SPECIFIC RECORD CONTEXT (retrieved from the patient's authorized records):\n${formatContextForPrompt(context)}\n\nGround your answer in the context above. Clearly distinguish actual recorded information from general explanations. State when information is unavailable.\n`
    : "";

  const messages = [
    { role: "system", content: systemPrompt + contextBlock },
    ...recentMessages
      .slice(-MAX_CONTEXT_MESSAGES)
      .map((m) => ({ role: m.role, content: m.content })),
    { role: "user", content: userMessage },
  ];

  let reply;
  try {
    reply = await provider.generate(messages, options);
  } catch (error) {
    throw error;
  }

  return {
    reply: reply.trim() || "I'm sorry, I couldn't generate a response. Please try again.",
    sources: grounded ? sources : [],
    grounded,
  };
};

export { MAX_CONTEXT_MESSAGES };
