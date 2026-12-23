import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";

import Appointment from "../src/models/Appointment.js";
import Notification from "../src/models/Notification.js";
import {
  getAppointmentReminderConfig,
  runAppointmentReminderCycle,
} from "../src/services/appointmentReminder.service.js";
import { APPOINTMENT_STATUS } from "../src/constants/appointment.js";
import { NOTIFICATION_TYPES } from "../src/constants/notification.js";

const withModelStubs = async ({ appointments, currentMatches = true, created = new Set() }, callback) => {
  const originalFind = Appointment.find;
  const originalFindOne = Appointment.findOne;
  const originalCreate = Notification.create;
  let appointmentFilter;
  let currentFilters = [];
  const writes = [];

  Appointment.find = (filter) => {
    appointmentFilter = filter;
    return {
      select() { return this; },
      populate() { return this; },
      lean: async () => appointments,
    };
  };
  Appointment.findOne = (filter) => {
    currentFilters.push(filter);
    return { select: async () => currentMatches ? { _id: filter._id } : null };
  };
  Notification.create = async (value) => {
    if (created.has(value.dedupeKey)) {
      const error = new Error("duplicate event");
      error.code = 11000;
      throw error;
    }
    created.add(value.dedupeKey);
    writes.push(value);
  };

  try {
    await callback({ writes, getAppointmentFilter: () => appointmentFilter, getCurrentFilters: () => currentFilters });
  } finally {
    Appointment.find = originalFind;
    Appointment.findOne = originalFindOne;
    Notification.create = originalCreate;
  }
};

test("reminder defaults and intervals can be configured without a timezone assumption", () => {
  assert.deepEqual(getAppointmentReminderConfig({}), {
    intervalsMinutes: [1440, 60],
    pollIntervalMs: 60_000,
  });
  assert.deepEqual(getAppointmentReminderConfig({
    APPOINTMENT_REMINDER_INTERVALS_MINUTES: "120,30,120,invalid",
    APPOINTMENT_REMINDER_POLL_INTERVAL_MS: "30000",
  }), {
    intervalsMinutes: [120, 30],
    pollIntervalMs: 30_000,
  });
});

test("confirmed upcoming appointment gets distinct 24-hour and 1-hour reminders exactly once", async () => {
  const now = new Date("2026-12-03T10:00:00.000Z");
  const appointment = {
    _id: new mongoose.Types.ObjectId(),
    patientId: new mongoose.Types.ObjectId(),
    doctorId: { fullName: "Taylor Green" },
    scheduledAt: new Date("2026-12-04T10:00:00.000Z"),
  };
  const createdKeys = new Set();
  await withModelStubs({ appointments: [appointment], created: createdKeys }, async ({ writes, getAppointmentFilter, getCurrentFilters }) => {
    const dayBefore = await runAppointmentReminderCycle({ now });
    const repeatedDayBefore = await runAppointmentReminderCycle({ now });
    const hourBefore = await runAppointmentReminderCycle({ now: new Date("2026-12-04T09:00:00.000Z") });
    const repeatedHourBefore = await runAppointmentReminderCycle({ now: new Date("2026-12-04T09:00:00.000Z") });

    assert.deepEqual(dayBefore, { scanned: 1, created: 1 });
    assert.deepEqual(repeatedDayBefore, { scanned: 1, created: 0 });
    assert.deepEqual(hourBefore, { scanned: 1, created: 1 });
    assert.deepEqual(repeatedHourBefore, { scanned: 1, created: 0 });
    assert.equal(writes.length, 2);
    assert.deepEqual(writes.map((entry) => entry.reminderIntervalMinutes), [1440, 60]);
    assert.equal(writes[0].type, NOTIFICATION_TYPES.APPOINTMENT_REMINDER);
    assert.equal(writes[0].recipientId, appointment.patientId);
    assert.equal(writes[0].appointmentId, appointment._id);
    assert.equal(writes[0].appointmentScheduledAt, appointment.scheduledAt);
    assert.match(writes[0].message, /Dr\. Taylor Green/);
    assert.equal(writes[0].dedupeKey.includes(appointment.scheduledAt.toISOString()), true);
    assert.equal(getAppointmentFilter().status, APPOINTMENT_STATUS.CONFIRMED);
    assert.equal(getAppointmentFilter().scheduledAt.$gt.toISOString(), "2026-12-04T09:00:00.000Z");
    assert.equal(getCurrentFilters().length, 4);
    assert.ok(getCurrentFilters().every((filter) => filter.scheduledAt.$eq === appointment.scheduledAt));
  });
});

test("missed long reminder is not sent alongside the next shorter interval", async () => {
  const now = new Date("2026-12-03T09:30:00.000Z");
  const appointment = {
    _id: new mongoose.Types.ObjectId(),
    patientId: new mongoose.Types.ObjectId(),
    doctorId: null,
    scheduledAt: new Date("2026-12-03T10:00:00.000Z"),
  };
  await withModelStubs({ appointments: [appointment] }, async ({ writes }) => {
    const result = await runAppointmentReminderCycle({ now });
    assert.equal(result.created, 1);
    assert.equal(writes[0].reminderIntervalMinutes, 60);
  });
});

test("concurrent scheduler instances rely on the unique event identity", async () => {
  const now = new Date("2026-12-03T09:30:00.000Z");
  const appointment = {
    _id: new mongoose.Types.ObjectId(),
    patientId: new mongoose.Types.ObjectId(),
    doctorId: null,
    scheduledAt: new Date("2026-12-03T10:00:00.000Z"),
  };
  await withModelStubs({ appointments: [appointment] }, async ({ writes }) => {
    const results = await Promise.all([
      runAppointmentReminderCycle({ now, intervalsMinutes: [60] }),
      runAppointmentReminderCycle({ now, intervalsMinutes: [60] }),
    ]);
    assert.deepEqual(results.map(({ created }) => created).sort(), [0, 1]);
    assert.equal(writes.length, 1);
  });
});

test("stale or cancelled appointments are rechecked before a reminder is written", async () => {
  const now = new Date("2026-12-03T10:00:00.000Z");
  const appointment = {
    _id: new mongoose.Types.ObjectId(),
    patientId: new mongoose.Types.ObjectId(),
    doctorId: null,
    scheduledAt: new Date("2026-12-03T10:30:00.000Z"),
  };
  await withModelStubs({ appointments: [appointment], currentMatches: false }, async ({ writes, getAppointmentFilter }) => {
    const result = await runAppointmentReminderCycle({ now });
    assert.equal(getAppointmentFilter().status, APPOINTMENT_STATUS.CONFIRMED);
    assert.equal(result.created, 0);
    assert.deepEqual(writes, []);
  });
});

test("UTC instant comparisons are independent of display timezone and daylight-saving boundaries", async () => {
  const now = new Date("2026-11-01T04:15:00.000Z");
  const appointment = {
    _id: new mongoose.Types.ObjectId(),
    patientId: new mongoose.Types.ObjectId(),
    doctorId: null,
    scheduledAt: new Date("2026-11-02T04:15:00.000Z"),
  };
  await withModelStubs({ appointments: [appointment] }, async ({ writes }) => {
    await runAppointmentReminderCycle({ now });
    assert.equal(writes[0].reminderIntervalMinutes, 1440);
    assert.equal(new Date(writes[0].appointmentScheduledAt).getTime() - now.getTime(), 24 * 60 * 60 * 1000);
  });
});
