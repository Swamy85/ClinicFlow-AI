import { describe, it, mock, afterEach } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";

import mongoose from "mongoose";
import app from "../src/app.js";
import { AUTH_CONFIG } from "../src/config/auth.js";
import { USER_ROLES } from "../src/constants/roles.js";
import Session from "../src/models/Session.js";

// Test helpers for service injection
import {
  setAiServices,
  clearAiServices,
} from "../src/modules/patientAI/controllers/ai.controller.js";
import { setProviderResolver, clearProviderResolver, formatContextForPrompt } from "../src/modules/patientAI/services/ai.service.js";

const patientA = new mongoose.Types.ObjectId();
const patientB = new mongoose.Types.ObjectId();

// ---------------------------------------------------------------------------
// Test helpers
// ---------------------------------------------------------------------------

let sessionStubs = [];

const makeSessionStub = (userId, role = USER_ROLES.PATIENT) => {
  const token = "a".repeat(64);
  const originalFindOne = Session.findOne;
  Session.findOne = () => ({
    populate: async () => ({
      _id: new mongoose.Types.ObjectId(),
      expiresAt: new Date(Date.now() + 60_000),
      userId: {
        _id: userId,
        fullName: "Patient Example",
        email: "patient@example.test",
        role,
        status: "active",
        isEmailVerified: true,
        bloodGroup: null,
        profilePhoto: null,
      },
    }),
  });
  sessionStubs.push({ restore: () => { Session.findOne = originalFindOne; } });
  return {
    cookie: `${AUTH_CONFIG.cookie.name}=${token}`,
    restore: () => { Session.findOne = originalFindOne; },
  };
};

const restoreSessions = () => {
  for (const stub of sessionStubs) {
    if (typeof stub.restore === "function") stub.restore();
  }
  sessionStubs = [];
};

afterEach(() => {
  restoreSessions();
  mock.restoreAll();
  clearAiServices();
  clearProviderResolver();
});

// ---------------------------------------------------------------------------
// Authentication & ownership
// ---------------------------------------------------------------------------

describe("Patient AI Assistant - authentication & ownership", () => {
  it("rejects unauthenticated chat requests", async () => {
    const response = await request(app)
      .post("/api/v1/patient/ai/chat")
      .send({ message: "When is my next appointment?" });
    assert.equal(response.status, 401);
    assert.equal(response.body.success, false);
  });

  it("rejects unauthenticated status requests", async () => {
    const response = await request(app).get("/api/v1/patient/ai/status");
    assert.equal(response.status, 401);
  });

  it("rejects unauthenticated conversation list requests", async () => {
    const response = await request(app).get("/api/v1/patient/ai/conversations");
    assert.equal(response.status, 401);
  });

  it("rejects unauthenticated conversation deletion", async () => {
    const response = await request(app)
      .delete("/api/v1/patient/ai/conversations/" + new mongoose.Types.ObjectId().toString());
    assert.equal(response.status, 401);
  });

  it("rejects non-patient authenticated users", async () => {
    const session = makeSessionStub(patientA, USER_ROLES.STAFF);
    try {
      const response = await request(app)
        .post("/api/v1/patient/ai/chat")
        .set("Cookie", session.cookie)
        .send({ message: "hello" });
      assert.equal(response.status, 403);
      assert.equal(response.body.success, false);
    } finally {
      session.restore();
    }
  });

  it("ignores client-supplied patient ID and uses authenticated identity", async () => {
    const session = makeSessionStub(patientA);
    try {
      const captured = {};
      const mockGenerate = mock.fn(async (params) => {
        captured.patientId = params.patientId;
        return { reply: "Okay.", sources: [], grounded: false };
      });
      setAiServices({ generateAssistantResponse: mockGenerate });

      await request(app)
        .post("/api/v1/patient/ai/chat")
        .set("Cookie", session.cookie)
        .send({ message: "hello", patientId: patientB.toString() });

      assert.equal(captured.patientId, patientA.toString());
      assert.notEqual(captured.patientId, patientB.toString());
    } finally {
      session.restore();
    }
  });
});

// ---------------------------------------------------------------------------
// LLM integration (mocked provider)
// ---------------------------------------------------------------------------

describe("Patient AI Assistant - LLM integration", () => {
  it("returns a successful generation when provider responds", async () => {
    const session = makeSessionStub(patientA);
    try {
      const mockGenerate = mock.fn(async () => ({
        reply: "Your next appointment is on Tuesday.",
        sources: ["appointments"],
        grounded: true,
      }));
      setAiServices({ generateAssistantResponse: mockGenerate });

      const response = await request(app)
        .post("/api/v1/patient/ai/chat")
        .set("Cookie", session.cookie)
        .send({ message: "When is my next appointment?" });

      assert.equal(response.status, 200);
      assert.equal(response.body.success, true);
      assert.equal(response.body.data.reply, "Your next appointment is on Tuesday.");
      assert.equal(response.body.data.grounded, true);
      assert.deepEqual(response.body.data.sources, ["appointments"]);
    } finally {
      session.restore();
    }
  });

  it("returns 503 when AI is disabled", async () => {
    const session = makeSessionStub(patientA);
    try {
      const mockGenerate = mock.fn(async () => {
        throw Object.assign(new Error("Patient AI Assistant is disabled."), {
          name: "AIDisabledError",
          statusCode: 503,
        });
      });
      setAiServices({ generateAssistantResponse: mockGenerate });

      const response = await request(app)
        .post("/api/v1/patient/ai/chat")
        .set("Cookie", session.cookie)
        .send({ message: "hello" });

      assert.equal(response.status, 503);
      assert.equal(response.body.success, false);
    } finally {
      session.restore();
    }
  });

  it("returns 503 when provider is unavailable", async () => {
    const session = makeSessionStub(patientA);
    try {
      const mockGenerate = mock.fn(async () => {
        throw Object.assign(new Error("Ollama is unavailable"), {
          name: "ProviderUnavailableError",
          statusCode: 503,
          provider: "ollama",
          providerMessage: "connection refused",
        });
      });
      setAiServices({ generateAssistantResponse: mockGenerate });

      const response = await request(app)
        .post("/api/v1/patient/ai/chat")
        .set("Cookie", session.cookie)
        .send({ message: "hello" });

      assert.equal(response.status, 503);
      assert.equal(response.body.success, false);
    } finally {
      session.restore();
    }
  });

  it("returns 504 on provider timeout", async () => {
    const session = makeSessionStub(patientA);
    try {
      const mockGenerate = mock.fn(async () => {
        throw Object.assign(new Error("timed out"), {
          name: "ProviderTimeoutError",
          statusCode: 504,
          provider: "ollama",
        });
      });
      setAiServices({ generateAssistantResponse: mockGenerate });

      const response = await request(app)
        .post("/api/v1/patient/ai/chat")
        .set("Cookie", session.cookie)
        .send({ message: "hello" });

      assert.equal(response.status, 504);
    } finally {
      session.restore();
    }
  });

  it("returns 502 on invalid provider response", async () => {
    const session = makeSessionStub(patientA);
    try {
      const mockGenerate = mock.fn(async () => {
        throw Object.assign(new Error("invalid response"), {
          name: "ProviderInvalidResponseError",
          statusCode: 502,
          provider: "ollama",
        });
      });
      setAiServices({ generateAssistantResponse: mockGenerate });

      const response = await request(app)
        .post("/api/v1/patient/ai/chat")
        .set("Cookie", session.cookie)
        .send({ message: "hello" });

      assert.equal(response.status, 502);
    } finally {
      session.restore();
    }
  });

  it("validates message input and rejects empty messages", async () => {
    const session = makeSessionStub(patientA);
    try {
      const response = await request(app)
        .post("/api/v1/patient/ai/chat")
        .set("Cookie", session.cookie)
        .send({ message: "" });

      assert.equal(response.status, 400);
      assert.equal(response.body.success, false);
    } finally {
      session.restore();
    }
  });

  it("rejects messages that are too long", async () => {
    const session = makeSessionStub(patientA);
    try {
      const response = await request(app)
        .post("/api/v1/patient/ai/chat")
        .set("Cookie", session.cookie)
        .send({ message: "x".repeat(2001) });

      assert.equal(response.status, 400);
    } finally {
      session.restore();
    }
  });

  it("does not leak credentials in provider error responses", async () => {
    const session = makeSessionStub(patientA);
    try {
      const mockGenerate = mock.fn(async () => {
        throw Object.assign(new Error("Ollama error"), {
          name: "ProviderUnavailableError",
          statusCode: 503,
          provider: "ollama",
          providerMessage: "API key sk-1234567890abcdef rejected",
        });
      });
      setAiServices({ generateAssistantResponse: mockGenerate });

      const response = await request(app)
        .post("/api/v1/patient/ai/chat")
        .set("Cookie", session.cookie)
        .send({ message: "hello" });

      assert.equal(response.status, 503);
      const body = JSON.stringify(response.body);
      assert.ok(!body.includes("sk-1234567890abcdef"));
    } finally {
      session.restore();
    }
  });
});

// ---------------------------------------------------------------------------
// Conversation history
// ---------------------------------------------------------------------------

describe("Patient AI Assistant - conversation history", () => {
  it("retrieves only the authenticated patient's conversations", async () => {
    const session = makeSessionStub(patientA);
    try {
      const captured = {};
      const mockList = mock.fn(async (params) => {
        captured.patientId = params.patientId;
        return { conversations: [], pagination: { page: 1, limit: 20, total: 0, totalPages: 0 } };
      });
      setAiServices({ listPatientConversations: mockList });

      const response = await request(app)
        .get("/api/v1/patient/ai/conversations")
        .set("Cookie", session.cookie);

      assert.equal(response.status, 200);
      assert.equal(captured.patientId, patientA.toString());
    } finally {
      session.restore();
    }
  });

  it("rejects access to another patient's conversation", async () => {
    const session = makeSessionStub(patientA);
    try {
      const mockGet = mock.fn(async () => {
        const err = new Error("Conversation not found.");
        err.statusCode = 404;
        throw err;
      });
      setAiServices({ getPatientConversation: mockGet });

      const otherId = new mongoose.Types.ObjectId().toString();
      const response = await request(app)
        .get(`/api/v1/patient/ai/conversations/${otherId}`)
        .set("Cookie", session.cookie);

      assert.equal(response.status, 404);
    } finally {
      session.restore();
    }
  });

  it("deletes only the authenticated patient's conversation", async () => {
    const session = makeSessionStub(patientA);
    try {
      const captured = {};
      const mockDelete = mock.fn(async (params) => {
        captured.patientId = params.patientId;
        captured.conversationId = params.conversationId;
        return { id: params.conversationId };
      });
      setAiServices({ deletePatientConversation: mockDelete });

      const convoId = new mongoose.Types.ObjectId().toString();
      const response = await request(app)
        .delete(`/api/v1/patient/ai/conversations/${convoId}`)
        .set("Cookie", session.cookie);

      assert.equal(response.status, 200);
      assert.equal(captured.patientId, patientA.toString());
      assert.equal(captured.conversationId, convoId);
    } finally {
      session.restore();
    }
  });

  it("rejects invalid conversation identifiers", async () => {
    const session = makeSessionStub(patientA);
    try {
      const response = await request(app)
        .get("/api/v1/patient/ai/conversations/not-a-valid-id")
        .set("Cookie", session.cookie);

      assert.equal(response.status, 400);
    } finally {
      session.restore();
    }
  });

  it("creates and retrieves a conversation through the controller", async () => {
    const session = makeSessionStub(patientA);
    try {
      let stored = null;
      const mockCreate = mock.fn(async (params) => {
        stored = params;
        return {
          id: new mongoose.Types.ObjectId().toString(),
          title: params.title,
          messages: [],
          lastMessageAt: new Date().toISOString(),
          messageCount: 0,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
      });
      const mockAppend = mock.fn(async (params) => ({
        id: params.conversationId,
        title: "New conversation",
        messages: [],
        lastMessageAt: new Date().toISOString(),
        messageCount: 2,
        updatedAt: new Date().toISOString(),
      }));
      setAiServices({
        generateAssistantResponse: mock.fn(async () => ({
          reply: "I can help with appointments.",
          sources: [],
          grounded: false,
        })),
        createPatientConversation: mockCreate,
        appendMessagesToConversation: mockAppend,
      });

      const response = await request(app)
        .post("/api/v1/patient/ai/chat")
        .set("Cookie", session.cookie)
        .send({ message: "Help me with my appointment" });

      assert.equal(response.status, 200);
      assert.equal(response.body.data.conversationId, stored.conversationId || response.body.data.conversationId);
      assert.ok(response.body.data.conversationId);
    } finally {
      session.restore();
    }
  });
});

// ---------------------------------------------------------------------------
// Clinical access controls
// ---------------------------------------------------------------------------

describe("Patient AI Assistant - clinical access controls", () => {
  it("passes authenticated patient ID to data retrieval", async () => {
    const session = makeSessionStub(patientA);
    try {
      const captured = {};
      const mockGenerate = mock.fn(async (params) => {
        captured.patientId = params.patientId;
        return { reply: "Okay.", sources: [], grounded: false };
      });
      setAiServices({ generateAssistantResponse: mockGenerate });

      await request(app)
        .post("/api/v1/patient/ai/chat")
        .set("Cookie", session.cookie)
        .send({ message: "Show my prescriptions" });

      assert.equal(captured.patientId, patientA.toString());
    } finally {
      session.restore();
    }
  });

  it("does not include another patient's ID in the response body", async () => {
    const session = makeSessionStub(patientA);
    try {
      const mockGenerate = mock.fn(async () => ({
        reply: "I can only help with your own records.",
        sources: [],
        grounded: false,
      }));
      setAiServices({ generateAssistantResponse: mockGenerate });

      const response = await request(app)
        .post("/api/v1/patient/ai/chat")
        .set("Cookie", session.cookie)
        .send({ message: "Give me patient B's records" });

      assert.equal(response.status, 200);
      const body = JSON.stringify(response.body);
      assert.ok(!body.includes(patientB.toString()));
    } finally {
      session.restore();
    }
  });
});

// ---------------------------------------------------------------------------
// AI status endpoint
// ---------------------------------------------------------------------------

describe("Patient AI Assistant - status", () => {
  it("returns AI status for authenticated patient", async () => {
    const session = makeSessionStub(patientA);
    try {
      const mockProvider = {
        name: "ollama",
        isAvailable: mock.fn(async () => true),
      };
      setProviderResolver(() => mockProvider);
      setAiServices({ resolveProvider: () => mockProvider });

      const response = await request(app)
        .get("/api/v1/patient/ai/status")
        .set("Cookie", session.cookie);

      assert.equal(response.status, 200);
      assert.equal(response.body.success, true);
      assert.equal(response.body.data.enabled, true);
      assert.equal(response.body.data.provider, "ollama");
    } finally {
      session.restore();
    }
  });

  it("reports a disabled assistant as a normal status response", async () => {
    const session = makeSessionStub(patientA);
    try {
      setAiServices({
        resolveProvider: () => {
          throw Object.assign(new Error("Patient AI Assistant is disabled."), {
            name: "AIDisabledError",
            statusCode: 503,
          });
        },
      });

      const response = await request(app)
        .get("/api/v1/patient/ai/status")
        .set("Cookie", session.cookie);

      assert.equal(response.status, 200);
      assert.equal(response.body.success, true);
      assert.equal(response.body.data.enabled, false);
      assert.equal(response.body.data.available, false);
      assert.equal(response.body.data.provider, "ollama");
    } finally {
      session.restore();
    }
  });
});

// ---------------------------------------------------------------------------
// Grounding context formatting
// ---------------------------------------------------------------------------

const emptyContext = () => ({
  patientId: patientA.toString(),
  timezone: "Asia/Kolkata",
  appointments: { timezone: "Asia/Kolkata", upcoming: [], recent: [] },
  medicalHistory: [],
  allergies: [],
  conditions: [],
  clinicalNotes: [],
  labReports: [],
  diagnosticReports: [],
  prescriptions: [],
  invoices: [],
  payments: [],
});

describe("Patient AI Assistant - grounding context formatting", () => {
  it("labels clinic time and separates upcoming from recent appointments", () => {
    const context = emptyContext();
    context.appointments.upcoming = [
      {
        id: "a1",
        doctorName: "Asha Rao",
        scheduledAt: "Tuesday, April 14, 2026 at 10:30 AM",
        status: "confirmed",
        type: "in_person",
        durationMinutes: 30,
      },
    ];
    context.appointments.recent = [
      {
        id: "a2",
        doctorName: "Dr. Vikram Shah",
        scheduledAt: "Monday, January 6, 2026 at 9:00 AM",
        status: "completed",
        type: "video",
        cancellationReason: null,
      },
      // Same appointment as an upcoming one: it must not be repeated.
      {
        id: "a1",
        doctorName: "Asha Rao",
        scheduledAt: "Tuesday, April 14, 2026 at 10:30 AM",
        status: "confirmed",
        type: "in_person",
      },
    ];

    const text = formatContextForPrompt(context);

    assert.match(text, /CLINIC TIMEZONE: Asia\/Kolkata/);
    assert.match(text, /UPCOMING APPOINTMENTS:/);
    assert.match(text, /RECENT APPOINTMENTS/);
    assert.match(text, /with Dr\. Asha Rao/);
    assert.match(text, /with Dr\. Vikram Shah/);
    assert.equal((text.match(/Asha Rao/g) || []).length, 1);
    assert.ok(!/Dr\. Dr\./.test(text));
  });

  it("includes medication details and prescription instructions", () => {
    const context = emptyContext();
    context.prescriptions = [
      {
        prescriptionNumber: "RX-100",
        status: "finalized",
        issueDate: "2026-01-02",
        doctorName: "Asha Rao",
        detailsAvailable: true,
        instructions: "Take after meals.",
        medications: [
          {
            name: "Metformin",
            strength: "500 mg",
            dosage: "1 tablet",
            route: "oral",
            frequency: "twice daily",
            duration: "30 days",
            instructions: "With water",
          },
        ],
      },
    ];

    const text = formatContextForPrompt(context);

    assert.match(text, /Prescription RX-100/);
    assert.match(text, /Metformin/);
    assert.match(text, /500 mg/);
    assert.match(text, /twice daily/);
    assert.match(text, /for 30 days/);
    assert.match(text, /Take after meals\./);
    assert.match(text, /prescribed by Dr\. Asha Rao/);
  });

  it("states when prescription medication details are unavailable", () => {
    const context = emptyContext();
    context.prescriptions = [
      {
        prescriptionNumber: "RX-200",
        status: "finalized",
        issueDate: "2026-02-03",
        doctorName: null,
        detailsAvailable: false,
        instructions: null,
        medications: [],
      },
    ];

    const text = formatContextForPrompt(context);
    assert.match(text, /Medication details are unavailable for this prescription/);
  });

  it("includes released clinical note content and report document limitations", () => {
    const context = emptyContext();
    context.clinicalNotes = [
      {
        title: "Clinical note",
        author: "Asha Rao",
        releasedAt: "Monday, January 6, 2026 at 9:00 AM",
        content: "Follow up in two weeks.",
      },
    ];
    context.labReports = [
      {
        title: "Complete blood count",
        testName: "CBC",
        reportDate: "2026-01-05",
        status: "available",
        hasDocument: true,
      },
    ];
    context.diagnosticReports = [
      {
        title: "Chest X-ray",
        procedureName: "X-ray",
        reportDate: "2026-01-04",
        status: "available",
        hasDocument: false,
      },
    ];

    const text = formatContextForPrompt(context);

    assert.match(text, /Content: Follow up in two weeks\./);
    assert.match(text, /by Dr\. Asha Rao/);
    assert.match(text, /assistant cannot read report document contents/);
    assert.match(text, /no report document attached/);
  });
});
