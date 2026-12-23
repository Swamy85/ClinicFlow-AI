import { afterEach, describe, it, mock } from "node:test";
import assert from "node:assert/strict";

import {
  cleanupOldConversations,
  DEFAULT_RETENTION_DAYS,
  resolveRetentionDays,
} from "../src/modules/patientAI/services/conversation.service.js";
import {
  isConversationCleanupSchedulerRunning,
  runConversationCleanup,
  startConversationCleanupScheduler,
  stopConversationCleanupScheduler,
} from "../src/modules/patientAI/services/conversationRetention.service.js";

const DAY_MS = 24 * 60 * 60 * 1000;

const createFakeConversationModel = (conversations) => ({
  deleteMany: async ({ updatedAt }) => {
    const cutoff = updatedAt.$lt;
    let deletedCount = 0;

    for (let index = conversations.length - 1; index >= 0; index -= 1) {
      if (conversations[index].updatedAt.getTime() < cutoff.getTime()) {
        conversations.splice(index, 1);
        deletedCount += 1;
      }
    }

    return { deletedCount };
  },
});

const silentLogger = () => ({
  debug: () => {},
  info: () => {},
  warn: () => {},
});

afterEach(() => {
  stopConversationCleanupScheduler();
  mock.restoreAll();
});

describe("Patient AI conversation retention", () => {
  it("deletes only conversations older than the retention cutoff", async () => {
    const now = new Date("2026-06-01T00:00:00.000Z");
    const cutoff = new Date(now.getTime() - 30 * DAY_MS);
    const conversations = [
      { id: "older", updatedAt: new Date(cutoff.getTime() - 1) },
      { id: "boundary", updatedAt: new Date(cutoff.getTime()) },
      { id: "recent", updatedAt: new Date(cutoff.getTime() + 1) },
    ];
    const model = createFakeConversationModel(conversations);

    const result = await cleanupOldConversations({
      now,
      retentionDays: 30,
      model,
    });

    assert.equal(result.deletedCount, 1);
    assert.equal(result.retentionDays, 30);
    assert.equal(result.cutoff.getTime(), cutoff.getTime());
    assert.deepEqual(
      conversations.map((conversation) => conversation.id),
      ["boundary", "recent"]
    );
  });

  it("preserves recent conversations and respects a custom retention window", async () => {
    const now = new Date("2026-06-01T00:00:00.000Z");
    const conversations = [
      { id: "ten-days", updatedAt: new Date(now.getTime() - 10 * DAY_MS) },
      { id: "five-days", updatedAt: new Date(now.getTime() - 5 * DAY_MS) },
    ];
    const model = createFakeConversationModel(conversations);

    const result = await cleanupOldConversations({
      now,
      retentionDays: 7,
      model,
    });

    assert.equal(result.deletedCount, 1);
    assert.equal(result.retentionDays, 7);
    assert.deepEqual(
      conversations.map((conversation) => conversation.id),
      ["five-days"]
    );
  });

  it("falls back to 30 days for invalid retention configuration", async () => {
    const now = new Date("2026-06-01T00:00:00.000Z");

    for (const invalidValue of [undefined, null, 0, -5, 1.5, "abc", Number.NaN]) {
      const conversations = [
        { id: "old", updatedAt: new Date(now.getTime() - 31 * DAY_MS) },
      ];
      const result = await cleanupOldConversations({
        now,
        retentionDays: invalidValue,
        model: createFakeConversationModel(conversations),
      });

      if (invalidValue === undefined) {
        // Missing configuration uses the configured/default server value.
        assert.ok(result.retentionDays > 0);
      } else {
        assert.equal(result.retentionDays, DEFAULT_RETENTION_DAYS);
        assert.equal(
          result.cutoff.getTime(),
          now.getTime() - DEFAULT_RETENTION_DAYS * DAY_MS
        );
      }
    }

    assert.equal(resolveRetentionDays("abc"), DEFAULT_RETENTION_DAYS);
    assert.equal(resolveRetentionDays(0), DEFAULT_RETENTION_DAYS);
    assert.equal(resolveRetentionDays(45), 45);
  });

  it("skips cleanup safely when the database is unavailable", async () => {
    const cleanup = mock.fn(async () => ({ deletedCount: 5 }));

    const result = await runConversationCleanup({
      isDatabaseReady: () => false,
      cleanup,
      loggerInstance: silentLogger(),
    });

    assert.equal(result.skipped, true);
    assert.equal(result.reason, "database-unavailable");
    assert.equal(result.deletedCount, 0);
    assert.equal(cleanup.mock.callCount(), 0);

    const probeFailure = await runConversationCleanup({
      isDatabaseReady: () => {
        throw new Error("readiness probe failed");
      },
      cleanup,
      loggerInstance: silentLogger(),
    });

    assert.equal(probeFailure.skipped, true);
    assert.equal(cleanup.mock.callCount(), 0);
  });

  it("contains cleanup failures without throwing or logging contents", async () => {
    let capturedLog = "";
    const loggerInstance = {
      debug: () => {},
      info: () => {},
      warn: (payload, message) => {
        capturedLog = JSON.stringify({ payload, message });
      },
    };

    const result = await runConversationCleanup({
      isDatabaseReady: () => true,
      cleanup: async () => {
        throw Object.assign(new Error("sensitive conversation contents"), {
          name: "MongoNetworkError",
          code: "ECONNRESET",
        });
      },
      loggerInstance,
    });

    assert.equal(result.failed, true);
    assert.equal(result.deletedCount, 0);
    assert.ok(capturedLog.includes("MongoNetworkError"));
    assert.ok(capturedLog.includes("ECONNRESET"));
    assert.ok(!capturedLog.includes("sensitive conversation contents"));
  });

  it("prevents duplicate scheduled jobs", () => {
    const cleanup = mock.fn(async () => ({ deletedCount: 2 }));
    const options = {
      intervalMs: 60_000,
      runOnStart: false,
      cleanup,
      isDatabaseReady: () => true,
      loggerInstance: silentLogger(),
    };

    const firstStop = startConversationCleanupScheduler(options);
    const secondStop = startConversationCleanupScheduler(options);

    assert.equal(isConversationCleanupSchedulerRunning(), true);
    assert.equal(secondStop, firstStop);
    assert.equal(cleanup.mock.callCount(), 0);

    firstStop();
    assert.equal(isConversationCleanupSchedulerRunning(), false);
  });

  it("runs an immediate pass and keeps running after a failure", async () => {
    let attempts = 0;
    let markAttempted;
    const attempted = new Promise((resolve) => {
      markAttempted = resolve;
    });

    const stop = startConversationCleanupScheduler({
      intervalMs: 60_000,
      runOnStart: true,
      isDatabaseReady: () => true,
      cleanup: async () => {
        attempts += 1;
        markAttempted();
        throw new Error("temporary database outage");
      },
      loggerInstance: silentLogger(),
    });

    await attempted;
    await new Promise((resolve) => setImmediate(resolve));

    assert.equal(attempts, 1);
    assert.equal(isConversationCleanupSchedulerRunning(), true);
    stop();
  });
});
