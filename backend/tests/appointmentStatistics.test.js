import test from "node:test";
import assert from "node:assert/strict";

import Appointment from "../src/models/Appointment.js";
import { APPOINTMENT_STATUS } from "../src/constants/appointment.js";
import {
  getPatientAppointmentStatistics,
} from "../src/services/appointment.service.js";

test("patient appointment statistics aggregate only the requested patient's records", async () => {
  const originalAggregate = Appointment.aggregate;
  const patientId = "64b000000000000000000001";
  let pipeline;

  Appointment.aggregate = async (receivedPipeline) => {
    pipeline = receivedPipeline;
    return [{ upcoming: 2, completed: 4, cancelled: 1, total: 9 }];
  };

  try {
    const statistics = await getPatientAppointmentStatistics(patientId);
    const match = pipeline[0].$match;
    const group = pipeline[1].$group;

    assert.equal(match.patientId.toString(), patientId);
    assert.deepEqual(statistics, {
      upcoming: 2,
      completed: 4,
      cancelled: 1,
      total: 9,
    });

    const upcomingExpression = group.upcoming.$sum.$cond[0];
    assert.ok(upcomingExpression.$and[0].$gte[1] instanceof Date);
    assert.equal(upcomingExpression.$and[0].$gte[0], "$scheduledAt");
    assert.deepEqual(upcomingExpression.$and[1].$in, [
      "$status",
      [APPOINTMENT_STATUS.PENDING, APPOINTMENT_STATUS.CONFIRMED],
    ]);
    assert.deepEqual(group.completed.$sum.$cond[0], {
      $eq: ["$status", APPOINTMENT_STATUS.COMPLETED],
    });
    assert.deepEqual(group.cancelled.$sum.$cond[0], {
      $eq: ["$status", APPOINTMENT_STATUS.CANCELLED],
    });
  } finally {
    Appointment.aggregate = originalAggregate;
  }
});

test("patient appointment statistics return zeroes when no records match", async () => {
  const originalAggregate = Appointment.aggregate;
  Appointment.aggregate = async () => [];

  try {
    assert.deepEqual(
      await getPatientAppointmentStatistics("64b000000000000000000001"),
      { upcoming: 0, completed: 0, cancelled: 0, total: 0 }
    );
  } finally {
    Appointment.aggregate = originalAggregate;
  }
});
