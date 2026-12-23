import { describe, it } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import mongoose from "mongoose";

import app from "../src/app.js";
import Session from "../src/models/Session.js";
import User from "../src/models/User.js";
import DoctorAvailability from "../src/models/DoctorAvailability.js";
import Appointment from "../src/models/Appointment.js";
import AppointmentSlotLock from "../src/models/AppointmentSlotLock.js";
import { AUTH_CONFIG } from "../src/config/auth.js";
import { ACCOUNT_STATUS, USER_ROLES } from "../src/constants/roles.js";
import {
  getCurrentAvailability,
  getDoctorAvailableSlots,
} from "../src/services/doctorAvailability.service.js";
import {
  createDoctorLeave,
  updateDoctorSchedule,
} from "../src/services/doctorSchedule.service.js";
import {
  updateDoctorAvailabilitySchema,
  createDoctorLeaveSchema,
} from "../src/validators/doctorAvailability.validators.js";

const doctorId = "0123456789abcdef01234567";
const otherDoctorId = "abcdef0123456789abcdef01";
const leaveId = "1123456789abcdef01234567";
const appointmentId = "2123456789abcdef01234567";
const testDate = "2099-01-05"; // Monday in Asia/Kolkata.
const sessionCookie = `${AUTH_CONFIG.cookie.name}=${"f".repeat(64)}`;

const weeklySchedule = (overrides = {}) => [
  {
    dayOfWeek: 1,
    isAvailable: true,
    workingHours: [{ startTime: "10:00", endTime: "12:00" }],
    breaks: [],
    ...overrides,
  },
  { dayOfWeek: 2, isAvailable: false, workingHours: [], breaks: [] },
  { dayOfWeek: 3, isAvailable: false, workingHours: [], breaks: [] },
  { dayOfWeek: 4, isAvailable: false, workingHours: [], breaks: [] },
  { dayOfWeek: 5, isAvailable: false, workingHours: [], breaks: [] },
  { dayOfWeek: 6, isAvailable: false, workingHours: [], breaks: [] },
  { dayOfWeek: 0, isAvailable: false, workingHours: [], breaks: [] },
];

const baseAvailability = (overrides = {}) => ({
  _id: "3123456789abcdef01234567",
  doctorId,
  timezone: "Asia/Kolkata",
  slotDurationMinutes: 30,
  isAcceptingAppointments: true,
  weeklySchedule: weeklySchedule(),
  dateOverrides: [],
  leaves: [],
  ...overrides,
});

const withSession = async ({ role = USER_ROLES.DOCTOR, id = doctorId } = {}, callback) => {
  const originalFindOne = Session.findOne;

  Session.findOne = () => ({
    populate: async () => ({
      _id: "test-session",
      expiresAt: new Date(Date.now() + 60_000),
      userId: {
        _id: new mongoose.Types.ObjectId(id),
        fullName: "Dr Schedule Example",
        email: "schedule@example.test",
        role,
        status: ACCOUNT_STATUS.ACTIVE,
        isEmailVerified: true,
      },
    }),
  });

  try {
    await callback();
  } finally {
    Session.findOne = originalFindOne;
  }
};

const makeAppointmentQuery = (appointments = []) => {
  const query = {
    select() {
      return query;
    },
    sort() {
      return query;
    },
    lean: async () => appointments,
  };
  return query;
};

const withAvailabilityStubs = async (
  {
    availability = baseAvailability(),
    appointments = [],
    locks = [],
    updated = availability,
    onUpdate = null,
  } = {},
  callback
) => {
  const originals = {
    findOne: DoctorAvailability.findOne,
    findOneAndUpdate: DoctorAvailability.findOneAndUpdate,
    appointmentFind: Appointment.find,
    lockFind: AppointmentSlotLock.find,
    userFindById: User.findById,
  };
  const calls = {
    findOneFilters: [],
    updates: [],
  };

  DoctorAvailability.findOne = (filter) => {
    calls.findOneFilters.push(filter);
    return { lean: async () => availability };
  };

  DoctorAvailability.findOneAndUpdate = (filter, update, options) => {
    calls.updates.push({ filter, update, options });
    if (onUpdate) return onUpdate({ filter, update, options });
    return updated;
  };

  Appointment.find = () => makeAppointmentQuery(appointments);
  AppointmentSlotLock.find = () => makeAppointmentQuery(locks);

  User.findById = () => ({
    select: async () => ({
      _id: doctorId,
      role: USER_ROLES.DOCTOR,
      status: ACCOUNT_STATUS.ACTIVE,
      isEmailVerified: true,
    }),
  });

  try {
    await callback({ calls });
  } finally {
    DoctorAvailability.findOne = originals.findOne;
    DoctorAvailability.findOneAndUpdate = originals.findOneAndUpdate;
    Appointment.find = originals.appointmentFind;
    AppointmentSlotLock.find = originals.lockFind;
    User.findById = originals.userFindById;
  }
};

describe("Phase 6.3 weekly schedule and working hours", () => {
  it("returns an explicit unconfigured state instead of fabricated hours", async () => {
    await withSession({}, async () => {
      await withAvailabilityStubs({ availability: null }, async ({ calls }) => {
        const response = await request(app)
          .get("/api/v1/doctor/availability")
          .set("Cookie", sessionCookie);

        assert.equal(response.status, 200);
        assert.equal(response.body.data.availability, null);
        assert.equal(
          response.body.data.currentAvailability.isConfigured,
          false
        );
        assert.equal(response.body.data.options.leavePolicy, "self_managed");
        assert.deepEqual(calls.findOneFilters, [{ doctorId }]);
      });
    });
  });

  it("serializes the persisted seven-day schedule for the authenticated doctor", async () => {
    await withSession({}, async () => {
      await withAvailabilityStubs({}, async () => {
        const response = await request(app)
          .get("/api/v1/doctor/availability")
          .set("Cookie", sessionCookie);

        assert.equal(response.status, 200);
        assert.equal(response.body.data.availability.weeklySchedule.length, 7);
        assert.deepEqual(
          response.body.data.availability.weeklySchedule[0],
          {
            dayOfWeek: 1,
            isAvailable: true,
            workingHours: [{ startTime: "10:00", endTime: "12:00" }],
            breaks: [],
          }
        );
        assert.equal(response.body.data.availability.timezone, "Asia/Kolkata");
      });
    });
  });

  it("persists only supplied sections using the session doctor identity", async () => {
    await withSession({}, async () => {
      await withAvailabilityStubs({}, async ({ calls }) => {
        const response = await request(app)
          .put("/api/v1/doctor/availability")
          .set("Cookie", sessionCookie)
          .send({ slotDurationMinutes: 45 });

        assert.equal(response.status, 200);
        assert.deepEqual(calls.updates[0].filter, { doctorId });
        assert.deepEqual(calls.updates[0].update, {
          $set: { slotDurationMinutes: 45 },
          $setOnInsert: { doctorId },
        });
      });
    });
  });

  it("rejects partial writes that try to supply a doctor identity", async () => {
    await withSession({}, async () => {
      await withAvailabilityStubs({}, async ({ calls }) => {
        const response = await request(app)
          .put("/api/v1/doctor/availability")
          .set("Cookie", sessionCookie)
          .send({ doctorId: otherDoctorId, slotDurationMinutes: 45 });

        assert.equal(response.status, 400);
        assert.equal(calls.updates.length, 0);
      });
    });
  });

  it("rejects incomplete days, invalid times, overlaps, and breaks outside hours", () => {
    const valid = {
      timezone: "Asia/Kolkata",
      weeklySchedule: weeklySchedule({
        workingHours: [
          { startTime: "09:00", endTime: "12:00" },
          { startTime: "13:00", endTime: "17:00" },
        ],
        breaks: [
          { startTime: "10:00", endTime: "10:30" },
          { startTime: "15:00", endTime: "15:15" },
        ],
      }),
    };
    assert.equal(updateDoctorAvailabilitySchema.safeParse(valid).success, true);

    const sixDays = weeklySchedule().slice(0, 6);
    assert.equal(
      updateDoctorAvailabilitySchema.safeParse({ weeklySchedule: sixDays })
        .success,
      false
    );

    const reversed = weeklySchedule({
      workingHours: [{ startTime: "12:00", endTime: "10:00" }],
    });
    assert.equal(
      updateDoctorAvailabilitySchema.safeParse({ weeklySchedule: reversed })
        .success,
      false
    );

    const overlapping = weeklySchedule({
      workingHours: [
        { startTime: "09:00", endTime: "12:00" },
        { startTime: "11:00", endTime: "13:00" },
      ],
    });
    assert.equal(
      updateDoctorAvailabilitySchema.safeParse({ weeklySchedule: overlapping })
        .success,
      false
    );

    const outsideBreaks = weeklySchedule({
      workingHours: [{ startTime: "10:00", endTime: "12:00" }],
      breaks: [{ startTime: "09:00", endTime: "09:30" }],
    });
    assert.equal(
      updateDoctorAvailabilitySchema.safeParse({ weeklySchedule: outsideBreaks })
        .success,
      false
    );

    const overlappingBreaks = weeklySchedule({
      breaks: [
        { startTime: "10:15", endTime: "10:45" },
        { startTime: "10:30", endTime: "11:00" },
      ],
    });
    assert.equal(
      updateDoctorAvailabilitySchema.safeParse({ weeklySchedule: overlappingBreaks })
        .success,
      false
    );
  });

  it("resolves live state in the doctor timezone across a UTC date boundary", () => {
    const availability = baseAvailability();
    const eveningUtc = new Date("2026-01-04T19:00:00.000Z"); // 00:30 Monday IST.

    const live = getCurrentAvailability(availability, eveningUtc);

    assert.equal(live.localDate, "2026-01-05");
    assert.equal(live.dayOfWeek, 1);
    assert.equal(live.status, "outside_working_hours");
    assert.equal(live.timezone, "Asia/Kolkata");
  });
});

describe("Phase 6.3 break times", () => {
  it("excludes every slot that overlaps a break", async () => {
    await withAvailabilityStubs(
      {
        availability: baseAvailability({
          weeklySchedule: weeklySchedule({
            breaks: [{ startTime: "10:30", endTime: "11:00" }],
          }),
        }),
      },
      async () => {
        const result = await getDoctorAvailableSlots({
          doctorId,
          date: testDate,
        });

        assert.deepEqual(
          result.slots.map((slot) => slot.localStart),
          [
            "2099-01-05 10:00",
            "2099-01-05 11:00",
            "2099-01-05 11:15",
            "2099-01-05 11:30",
          ]
        );
      }
    );
  });

  it("still returns slots after multiple non-overlapping breaks", async () => {
    await withAvailabilityStubs(
      {
        availability: baseAvailability({
          weeklySchedule: weeklySchedule({
            workingHours: [
              { startTime: "09:00", endTime: "12:00" },
              { startTime: "13:00", endTime: "17:00" },
            ],
            breaks: [
              { startTime: "10:00", endTime: "10:30" },
              { startTime: "15:00", endTime: "15:30" },
            ],
          }),
        }),
      },
      async () => {
        const result = await getDoctorAvailableSlots({
          doctorId,
          date: testDate,
        });

        assert.equal(
          result.slots.some((slot) => slot.localStart === "2099-01-05 10:00"),
          false
        );
        assert.equal(
          result.slots.some((slot) => slot.localStart === "2099-01-05 15:00"),
          false
        );
        assert.equal(
          result.slots.some((slot) => slot.localStart === "2099-01-05 11:00"),
          true
        );
      }
    );
  });
});

describe("Phase 6.3 date-specific overrides", () => {
  it("uses override hours instead of weekly hours and blocks explicitly unavailable dates", async () => {
    await withAvailabilityStubs(
      {
        availability: baseAvailability({
          dateOverrides: [
            {
              date: testDate,
              isAvailable: true,
              workingHours: [{ startTime: "09:00", endTime: "10:00" }],
              breaks: [],
              reason: "Special clinic",
            },
          ],
        }),
      },
      async () => {
        const result = await getDoctorAvailableSlots({
          doctorId,
          date: testDate,
        });
        assert.deepEqual(
          result.slots.map((slot) => slot.localStart),
          [
            "2099-01-05 09:00",
            "2099-01-05 09:15",
            "2099-01-05 09:30",
          ]
        );
      }
    );

    await withAvailabilityStubs(
      {
        availability: baseAvailability({
          dateOverrides: [
            {
              date: testDate,
              isAvailable: false,
              workingHours: [],
              breaks: [],
            },
          ],
        }),
      },
      async () => {
        const result = await getDoctorAvailableSlots({
          doctorId,
          date: testDate,
        });
        assert.deepEqual(result.slots, []);
      }
    );
  });

  it("rejects duplicate overrides for the same date", () => {
    const duplicate = {
      dateOverrides: [
        {
          date: testDate,
          isAvailable: false,
          workingHours: [],
          breaks: [],
        },
        {
          date: testDate,
          isAvailable: true,
          workingHours: [{ startTime: "09:00", endTime: "10:00" }],
          breaks: [],
        },
      ],
    };

    assert.equal(
      updateDoctorAvailabilitySchema.safeParse(duplicate).success,
      false
    );
  });

  it("rejects an override change that would invalidate a booked appointment", async () => {
    const booked = {
      _id: appointmentId,
      scheduledAt: new Date("2099-01-05T04:30:00.000Z"), // 10:00 IST.
      durationMinutes: 30,
      status: "confirmed",
    };

    await withAvailabilityStubs(
      { appointments: [booked] },
      async ({ calls }) => {
        await assert.rejects(
          () =>
            updateDoctorSchedule(doctorId, {
              dateOverrides: [
                {
                  date: testDate,
                  isAvailable: false,
                  workingHours: [],
                  breaks: [],
                },
              ],
            }),
          (error) => {
            assert.equal(error.statusCode, 409);
            assert.equal(error.conflicts.length, 1);
            assert.equal(error.conflicts[0].id, appointmentId);
            assert.equal(error.conflicts[0].localDate, testDate);
            return true;
          }
        );

        assert.equal(calls.updates.length, 0);
      }
    );
  });
});

describe("Phase 6.3 leave management", () => {
  it("validates date ranges and rejects past or overlapping leave", async () => {
    await withSession({}, async () => {
      await withAvailabilityStubs(
        {
          availability: baseAvailability({
            leaves: [
              {
                _id: leaveId,
                startDate: "2099-01-05",
                endDate: "2099-01-07",
                status: "active",
              },
            ],
          }),
        },
        async ({ calls }) => {
          const invalidRange = await request(app)
            .post("/api/v1/doctor/availability/leaves")
            .set("Cookie", sessionCookie)
            .send({ startDate: "2099-02-05", endDate: "2099-02-01" });
          assert.equal(invalidRange.status, 400);

          const past = await request(app)
            .post("/api/v1/doctor/availability/leaves")
            .set("Cookie", sessionCookie)
            .send({ startDate: "2020-01-01", endDate: "2020-01-02" });
          assert.equal(past.status, 400);

          const overlap = await request(app)
            .post("/api/v1/doctor/availability/leaves")
            .set("Cookie", sessionCookie)
            .send({ startDate: "2099-01-06", endDate: "2099-01-08" });
          assert.equal(overlap.status, 409);

          assert.equal(calls.updates.length, 0);
        }
      );
    });
  });

  it("creates self-managed leave scoped to the authenticated doctor", async () => {
    const updated = baseAvailability({
      leaves: [
        {
          _id: leaveId,
          startDate: "2099-02-01",
          endDate: "2099-02-03",
          reason: "Conference",
          status: "active",
        },
      ],
    });

    await withSession({}, async () => {
      await withAvailabilityStubs({ updated }, async ({ calls }) => {
        const response = await request(app)
          .post("/api/v1/doctor/availability/leaves")
          .set("Cookie", sessionCookie)
          .send({
            startDate: "2099-02-01",
            endDate: "2099-02-03",
            reason: "Conference",
          });

        assert.equal(response.status, 201);
        assert.deepEqual(calls.updates[0].filter, { doctorId });
        assert.equal(calls.updates[0].update.$push.leaves.status, "active");
        assert.equal(
          response.body.data.availability.leaves[0].reason,
          "Conference"
        );
      });
    });
  });

  it("rejects leave that overlaps booked appointments and exposes the conflicts", async () => {
    await withSession({}, async () => {
      await withAvailabilityStubs(
        {
          appointments: [
            {
              _id: appointmentId,
              scheduledAt: new Date("2099-02-02T04:30:00.000Z"),
              durationMinutes: 30,
              status: "confirmed",
            },
          ],
        },
        async ({ calls }) => {
          const response = await request(app)
            .post("/api/v1/doctor/availability/leaves")
            .set("Cookie", sessionCookie)
            .send({ startDate: "2099-02-01", endDate: "2099-02-03" });

          assert.equal(response.status, 409);
          assert.equal(response.body.conflicts.length, 1);
          assert.equal(response.body.conflicts[0].id, appointmentId);
          assert.equal(calls.updates.length, 0);
        }
      );
    });
  });

  it("blocks slot generation during active leave but not cancelled leave", async () => {
    await withAvailabilityStubs(
      {
        availability: baseAvailability({
          leaves: [
            {
              _id: leaveId,
              startDate: "2099-01-05",
              endDate: "2099-01-05",
              reason: "Sick leave",
              status: "active",
            },
          ],
        }),
      },
      async () => {
        const result = await getDoctorAvailableSlots({
          doctorId,
          date: testDate,
        });
        assert.deepEqual(result.slots, []);
        assert.equal(result.isOnLeave, true);
        assert.equal(result.leave.id, leaveId);
      }
    );

    await withAvailabilityStubs(
      {
        availability: baseAvailability({
          leaves: [
            {
              _id: leaveId,
              startDate: "2099-01-05",
              endDate: "2099-01-05",
              status: "cancelled",
            },
          ],
        }),
      },
      async () => {
        const result = await getDoctorAvailableSlots({
          doctorId,
          date: testDate,
        });
        assert.equal(result.slots.length > 0, true);
        assert.equal(result.isOnLeave, undefined);
      }
    );
  });

  it("reports on_leave live status with leave details", () => {
    const live = getCurrentAvailability(
      baseAvailability({
        leaves: [
          {
            _id: leaveId,
            startDate: "2099-01-05",
            endDate: "2099-01-05",
            reason: "Sick leave",
            status: "active",
          },
        ],
      }),
      new Date("2099-01-05T04:30:00.000Z")
    );

    assert.equal(live.status, "on_leave");
    assert.equal(live.statusLabel, "On leave");
    assert.equal(live.isOnLeave, true);
    assert.equal(live.isWithinWorkingHours, false);
    assert.equal(live.leave.id, leaveId);
    assert.equal(live.isAcceptingAppointments, true);
  });

  it("edits and cancels active leave while protecting completed or cancelled records", async () => {
    const activeLeave = {
      _id: leaveId,
      startDate: "2099-02-01",
      endDate: "2099-02-02",
      reason: "Old reason",
      status: "active",
    };

    await withSession({}, async () => {
      const updated = baseAvailability({
        leaves: [{ ...activeLeave, endDate: "2099-02-04" }],
      });
      await withAvailabilityStubs(
        { availability: baseAvailability({ leaves: [activeLeave] }), updated },
        async () => {
          const response = await request(app)
            .patch(`/api/v1/doctor/availability/leaves/${leaveId}`)
            .set("Cookie", sessionCookie)
            .send({ endDate: "2099-02-04" });

          assert.equal(response.status, 200);
          assert.equal(
            response.body.data.availability.leaves[0].endDate,
            "2099-02-04"
          );
        }
      );

      await withAvailabilityStubs(
        {
          availability: baseAvailability({
            leaves: [{ ...activeLeave, status: "cancelled" }],
          }),
        },
        async () => {
          const response = await request(app)
            .patch(`/api/v1/doctor/availability/leaves/${leaveId}`)
            .set("Cookie", sessionCookie)
            .send({ endDate: "2099-02-04" });
          assert.equal(response.status, 409);
        }
      );

      const cancelled = baseAvailability({
        leaves: [
          {
            ...activeLeave,
            status: "cancelled",
            cancelledAt: new Date(),
          },
        ],
      });
      await withAvailabilityStubs(
        { availability: baseAvailability({ leaves: [activeLeave] }), updated: cancelled },
        async () => {
          const response = await request(app)
            .patch(`/api/v1/doctor/availability/leaves/${leaveId}/cancel`)
            .set("Cookie", sessionCookie);
          assert.equal(response.status, 200);
          assert.equal(
            response.body.data.availability.leaves[0].status,
            "cancelled"
          );
        }
      );

      await withAvailabilityStubs(
        {
          availability: baseAvailability({
            leaves: [
              {
                _id: leaveId,
                startDate: "2020-01-01",
                endDate: "2020-01-02",
                status: "active",
              },
            ],
          }),
        },
        async () => {
          const response = await request(app)
            .patch(`/api/v1/doctor/availability/leaves/${leaveId}/cancel`)
            .set("Cookie", sessionCookie);
          assert.equal(response.status, 409);
        }
      );
    });
  });

  it("treats leave records as full-day leave and validates the schema", () => {
    assert.equal(
      createDoctorLeaveSchema.safeParse({
        startDate: "2099-04-01",
        endDate: "2099-04-01",
      }).success,
      true
    );
    assert.equal(
      createDoctorLeaveSchema.safeParse({
        startDate: "2099-02-30",
        endDate: "2099-03-01",
      }).success,
      false
    );
    assert.equal(
      createDoctorLeaveSchema.safeParse({
        startDate: "2099-04-02",
        endDate: "2099-04-01",
      }).success,
      false
    );
  });
});

describe("Phase 6.3 appointment duration and acceptance toggle", () => {
  it("generates future slots with the configured duration", async () => {
    await withAvailabilityStubs(
      { availability: baseAvailability({ slotDurationMinutes: 60 }) },
      async () => {
        const result = await getDoctorAvailableSlots({
          doctorId,
          date: testDate,
        });
        assert.equal(result.durationMinutes, 60);
        assert.deepEqual(
          result.slots.map((slot) => slot.localStart),
          [
            "2099-01-05 10:00",
            "2099-01-05 10:15",
            "2099-01-05 10:30",
            "2099-01-05 10:45",
            "2099-01-05 11:00",
          ]
        );
      }
    );

    await withAvailabilityStubs(
      { availability: baseAvailability({ slotDurationMinutes: 15 }) },
      async () => {
        const result = await getDoctorAvailableSlots({
          doctorId,
          date: testDate,
        });
        assert.equal(result.durationMinutes, 15);
        assert.equal(result.slots.length, 8);
      }
    );
  });

  it("enforces duration limits and rejects invalid values", () => {
    assert.equal(
      updateDoctorAvailabilitySchema.safeParse({ slotDurationMinutes: 15 })
        .success,
      true
    );
    assert.equal(
      updateDoctorAvailabilitySchema.safeParse({ slotDurationMinutes: 120 })
        .success,
      true
    );
    for (const value of [14, 0, 121, 30.5, "30"]) {
      assert.equal(
        updateDoctorAvailabilitySchema.safeParse({ slotDurationMinutes: value })
          .success,
        false
      );
    }
  });

  it("never rewrites existing appointment durations during a schedule update", async () => {
    const booked = {
      _id: appointmentId,
      scheduledAt: new Date("2099-01-05T04:30:00.000Z"),
      durationMinutes: 45,
      status: "confirmed",
    };

    await withAvailabilityStubs(
      {
        availability: baseAvailability({
          weeklySchedule: weeklySchedule({
            workingHours: [{ startTime: "10:00", endTime: "12:00" }],
          }),
        }),
        appointments: [booked],
        updated: baseAvailability({ slotDurationMinutes: 60 }),
      },
      async () => {
        const result = await updateDoctorSchedule(doctorId, {
          slotDurationMinutes: 60,
        });

        assert.equal(result.slotDurationMinutes, 60);
        assert.equal(booked.durationMinutes, 45);
      }
    );
  });

  it("persists the acceptance toggle without invoking any appointment cancellation", async () => {
    const updated = baseAvailability({ isAcceptingAppointments: false });

    await withSession({}, async () => {
      await withAvailabilityStubs({ updated }, async ({ calls }) => {
        const response = await request(app)
          .patch("/api/v1/doctor/availability/status")
          .set("Cookie", sessionCookie)
          .send({ isAcceptingAppointments: false });

        assert.equal(response.status, 200);
        assert.deepEqual(calls.updates[0].filter, { doctorId });
        assert.deepEqual(calls.updates[0].update, {
          $set: { isAcceptingAppointments: false },
          $setOnInsert: { doctorId },
        });
        assert.equal(
          response.body.data.availability.isAcceptingAppointments,
          false
        );
      });
    });
  });

  it("blocks new slots when acceptance is disabled while preserving stored availability", async () => {
    await withAvailabilityStubs(
      { availability: baseAvailability({ isAcceptingAppointments: false }) },
      async () => {
        const result = await getDoctorAvailableSlots({
          doctorId,
          date: testDate,
        });
        assert.deepEqual(result.slots, []);
        assert.equal(result.timezone, "Asia/Kolkata");
      }
    );
  });
});

describe("Phase 6.3 schedule security and ownership", () => {
  it("requires doctor authentication and doctor role for every schedule route", async () => {
    const unauthenticated = await request(app).get(
      "/api/v1/doctor/availability"
    );
    assert.equal(unauthenticated.status, 401);

    for (const role of [USER_ROLES.PATIENT, USER_ROLES.ADMIN]) {
      await withSession({ role }, async () => {
        const response = await request(app)
          .get("/api/v1/doctor/availability")
          .set("Cookie", sessionCookie);
        assert.equal(response.status, 403);
      });
    }
  });

  it("scopes reads and writes to the session doctor even with a forged query value", async () => {
    await withSession({}, async () => {
      await withAvailabilityStubs({}, async ({ calls }) => {
        const read = await request(app)
          .get(`/api/v1/doctor/availability?doctorId=${otherDoctorId}`)
          .set("Cookie", sessionCookie);
        assert.equal(read.status, 200);
        assert.deepEqual(calls.findOneFilters, [{ doctorId }]);

        const write = await request(app)
          .put(`/api/v1/doctor/availability?doctorId=${otherDoctorId}`)
          .set("Cookie", sessionCookie)
          .send({ slotDurationMinutes: 45 });
        assert.equal(write.status, 200);
        assert.deepEqual(calls.updates[0].filter, { doctorId });
      });
    });
  });

  it("returns 409 without mutating the schedule when bookings conflict", async () => {
    await withSession({}, async () => {
      await withAvailabilityStubs(
        {
          appointments: [
            {
              _id: appointmentId,
              scheduledAt: new Date("2099-01-05T04:30:00.000Z"),
              durationMinutes: 30,
              status: "pending",
            },
          ],
        },
        async ({ calls }) => {
          const nextWeek = weeklySchedule().map((day) => ({
            ...day,
            isAvailable: false,
            workingHours: [],
          }));

          const response = await request(app)
            .put("/api/v1/doctor/availability")
            .set("Cookie", sessionCookie)
            .send({ weeklySchedule: nextWeek });

          assert.equal(response.status, 409);
          assert.equal(response.body.conflicts[0].id, appointmentId);
          assert.equal(calls.updates.length, 0);
        }
      );
    });
  });
});
