import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";

import Appointment from "../src/models/Appointment.js";
import { getPatientRecentActivity } from "../src/services/appointment.service.js";

test("recent activity returns only patient booking events with minimal fields", async () => {
  const originalFind = Appointment.find;
  const patientId = "64b000000000000000000001";
  const appointmentId = new mongoose.Types.ObjectId();
  const occurredAt = new Date("2026-11-30T10:00:00.000Z");
  const scheduledAt = new Date("2026-12-10T10:00:00.000Z");
  const queryOptions = {};
  const record = {
    _id: appointmentId,
    createdAt: occurredAt,
    scheduledAt,
    doctorId: { fullName: "Dr. Example", email: "private@example.test" },
    reason: "private clinical detail",
    status: "confirmed",
    updatedAt: new Date("2026-12-01T10:00:00.000Z"),
  };
  const query = {
    select(fields) { queryOptions.select = fields; return this; },
    populate(options) { queryOptions.populate = options; return this; },
    sort(options) { queryOptions.sort = options; return this; },
    limit(value) { queryOptions.limit = value; return this; },
    lean() { return Promise.resolve([record]); },
  };

  Appointment.find = (filter) => {
    queryOptions.filter = filter;
    return query;
  };

  try {
    const activities = await getPatientRecentActivity(patientId);

    assert.equal(queryOptions.filter.patientId.toString(), patientId);
    assert.deepEqual(queryOptions.filter.createdAt, {
      $exists: true,
      $ne: null,
    });
    assert.equal(queryOptions.sort.createdAt, -1);
    assert.equal(queryOptions.sort._id, -1);
    assert.equal(queryOptions.limit, 8);
    assert.equal(queryOptions.populate.select, "fullName");
    assert.deepEqual(activities, [
      {
        id: `appointment-booked-${appointmentId.toString()}`,
        type: "appointment_booked",
        title: "Appointment booked",
        occurredAt,
        appointment: {
          id: appointmentId.toString(),
          scheduledAt,
          doctor: { name: "Dr. Example" },
        },
      },
    ]);
    assert.equal(JSON.stringify(activities).includes("private clinical detail"), false);
    assert.equal(JSON.stringify(activities).includes("private@example.test"), false);
    assert.equal(activities[0].occurredAt, occurredAt);
    assert.notEqual(activities[0].occurredAt, record.updatedAt);
  } finally {
    Appointment.find = originalFind;
  }
});

test("recent activity returns an empty list when no booking records exist", async () => {
  const originalFind = Appointment.find;
  const query = {
    select() { return this; },
    populate() { return this; },
    sort() { return this; },
    limit() { return this; },
    lean() { return Promise.resolve([]); },
  };
  Appointment.find = () => query;

  try {
    assert.deepEqual(
      await getPatientRecentActivity("64b000000000000000000001"),
      []
    );
  } finally {
    Appointment.find = originalFind;
  }
});
