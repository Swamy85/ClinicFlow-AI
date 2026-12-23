import mongoose from "mongoose";

import logger from "../../../config/logger.js";
import { AI_CONFIG } from "../config/ai.config.js";
import {
  cleanupOldConversations,
  resolveRetentionDays,
} from "./conversation.service.js";

const DAY_MS = 24 * 60 * 60 * 1000;
const DEFAULT_CLEANUP_INTERVAL_MS = DAY_MS;

// At most one cleanup timer exists per process. Restarts create a new process,
// and duplicate start calls reuse the existing timer.
let activeScheduler = null;

const isDatabaseConnected = () => mongoose.connection?.readyState === 1;

const resolveIntervalMs = (value) => {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0
    ? parsed
    : DEFAULT_CLEANUP_INTERVAL_MS;
};

/**
 * Run one retention pass. Database unavailability and cleanup failures are
 * contained here so a scheduled pass can never crash the Express process.
 * Only counts and error metadata are logged — never conversation contents.
 */
export const runConversationCleanup = async ({
  now,
  retentionDays,
  model,
  isDatabaseReady = isDatabaseConnected,
  cleanup = cleanupOldConversations,
  loggerInstance = logger,
} = {}) => {
  let databaseReady = false;
  try {
    databaseReady = Boolean(isDatabaseReady());
  } catch {
    databaseReady = false;
  }

  if (!databaseReady) {
    loggerInstance.debug(
      "Patient AI conversation cleanup skipped: database is unavailable"
    );
    return {
      skipped: true,
      reason: "database-unavailable",
      deletedCount: 0,
    };
  }

  const days = resolveRetentionDays(
    retentionDays === undefined ? AI_CONFIG.retentionDays : retentionDays
  );

  try {
    const result = await cleanup({ now, retentionDays: days, model });
    const deletedCount = Number(result?.deletedCount) || 0;

    loggerInstance.info(
      { deletedCount, retentionDays: days },
      "Patient AI conversation cleanup completed"
    );

    return {
      ...result,
      deletedCount,
      retentionDays: days,
    };
  } catch (error) {
    loggerInstance.warn(
      { errorName: error?.name, errorCode: error?.code },
      "Patient AI conversation cleanup failed; it will retry on the next pass"
    );

    return {
      failed: true,
      deletedCount: 0,
      retentionDays: days,
    };
  }
};

/**
 * Start the scheduled retention cleanup.
 *
 * The first pass runs immediately after the database connects, then repeats
 * once per day. `setInterval` is used deliberately to avoid adding a scheduler
 * dependency. A second call while the scheduler is active returns the existing
 * stop handle instead of creating a duplicate job.
 *
 * @returns {Function} Stops the scheduler and releases its timer.
 */
export const startConversationCleanupScheduler = ({
  intervalMs,
  retentionDays,
  model,
  isDatabaseReady,
  cleanup,
  loggerInstance = logger,
  runOnStart = true,
} = {}) => {
  if (activeScheduler) {
    loggerInstance.warn(
      "Patient AI conversation cleanup scheduler is already running"
    );
    return activeScheduler.stop;
  }

  const resolvedIntervalMs = resolveIntervalMs(intervalMs);
  const days = resolveRetentionDays(
    retentionDays === undefined ? AI_CONFIG.retentionDays : retentionDays
  );

  let runInProgress = false;

  const run = async () => {
    if (runInProgress) return;
    runInProgress = true;
    try {
      await runConversationCleanup({
        retentionDays: days,
        model,
        isDatabaseReady,
        cleanup,
        loggerInstance,
      });
    } catch (error) {
      // Defensive containment: no scheduled callback should ever surface an
      // unhandled rejection to the process.
      loggerInstance.warn(
        { errorName: error?.name, errorCode: error?.code },
        "Patient AI conversation cleanup scheduler pass failed unexpectedly"
      );
    } finally {
      runInProgress = false;
    }
  };

  const timer = setInterval(run, resolvedIntervalMs);
  timer.unref?.();

  const stop = () => {
    clearInterval(timer);
    if (activeScheduler?.timer === timer) {
      activeScheduler = null;
    }
  };

  activeScheduler = { timer, stop };

  loggerInstance.info(
    { intervalMs: resolvedIntervalMs, retentionDays: days },
    "Patient AI conversation cleanup scheduler started"
  );

  if (runOnStart) {
    void run();
  }

  return stop;
};

export const stopConversationCleanupScheduler = () => {
  if (!activeScheduler) return;
  activeScheduler.stop();
  activeScheduler = null;
};

export const isConversationCleanupSchedulerRunning = () =>
  Boolean(activeScheduler);
