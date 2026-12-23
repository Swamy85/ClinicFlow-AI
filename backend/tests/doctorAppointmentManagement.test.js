import { describe, it } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import request from "supertest";

import app from "../src/app.js";
import Appointment from "../src/models/Appointment.js";
import AppointmentSlotLock from "../src/models/AppointmentSlotLock.js";
import DoctorAvailability from "../src/models/DoctorAvailability.js";
import Notification from "../src/models/Notification.js";
import Session from "../src/models/Session.js";
import { AUTH_CONFIG } from "../src/config/auth.js";
import { USER_ROLES } from "../src/constants/roles.js";

const doctorId = new mongoose.Types.ObjectId().toString();
const otherDoctorId = new mongoose.Types.ObjectId().toString();
const patientId = new mongoose.Types.ObjectId().toString();
const appointmentId = new mongoose.Types.ObjectId().toString();
const reservationKey = new mongoose.Types.ObjectId();
const doctorCookie = `${AUTH_CONFIG.cookie.name}=${"a".repeat(64)}`;

const HOUR = 60 * 60 * 1000;
const futureDate = new Date(Date.now() + 24 * HOUR);
const startedDate = new Date(Date.now() - 30 * 60 * 1000);
const recentlyStartedDate = new Date(Date.now() - 10 * 60 * 1000);
const endedDate = new Date(Date.now() - 3 * HOUR);

const makeAppointment = (overrides = {}) => ({
  _id: new mongoose.Types.ObjectId(appointmentId),
  patientId: {
    _id: new mongoose.Types.ObjectId(patientId),
    fullName: "Jordan Patient",
  },
  doctorId: new mongoose.Types.ObjectId(doctorId),
  scheduledAt: futureDate,
  durationMinutes: 30,
  type: "in_person",
  reason: "Persistent headaches",
  status: "pending",
  cancellationReason: "",
  cancelledAt: null,
  cancellationOperationId: null,
  completedAt: null,
  noShowAt: null,
  confirmedAt: null,
  createdAt: new Date("2099-01-01T00:00:00.000Z"),
  updatedAt: new Date("2099-01-01T00:00:00.000Z"),
  slotReservationKey: reservationKey,
  ...overrides,
});

const matchesFilter = (appointment, filter = {}) => {
  if (!filter) return true;

  if (filter._id !== undefined && String(filter._id) !== String(appointment._id)) {
    return false;
  }
  if (
    filter.doctorId !== undefined &&
    String(filter.doctorId) !== String(appointment.doctorId)
  ) {
    return false;
  }
  if (filter.patientId !== undefined) {
    const value = appointment.patientId?._id || appointment.patientId;
    if (String(filter.patientId) !== String(value)) return false;
  }
  if (filter.cancellationOperationId !== undefined) {
    if (
      String(filter.cancellationOperationId) !==
      String(appointment.cancellationOperationId)
    ) {
      return false;
    }
  }
  if (filter.status !== undefined) {
    if (typeof filter.status === "string") {
      if (appointment.status !== filter.status) return false;
    } else if (
      Array.isArray(filter.status.$in) &&
      !filter.status.$in.includes(appointment.status)
    ) {
      return false;
    }
  }
  if (filter.scheduledAt !== undefined) {
    const time = appointment.scheduledAt.getTime();
    const condition = filter.scheduledAt;
    if (condition instanceof Date) {
      if (time !== condition.getTime()) return false;
    } else {
      if (condition.$eq !== undefined && time !== new Date(condition.$eq).getTime()) {
        return false;
      }
      if (condition.$gt !== undefined && !(time > new Date(condition.$gt).getTime())) {
        return false;
      }
      if (condition.$gte !== undefined && !(time >= new Date(condition.$gte).getTime())) {
        return false;
      }
      if (condition.$lt !== undefined && !(time < new Date(condition.$lt).getTime())) {
        return false;
      }
      if (condition.$lte !== undefined && !(time <= new Date(condition.$lte).getTime())) {
        return false;
      }
    }
  }

  return true;
};

const makeFindQuery = (rows) => {
  const query = {
    sortValue: null,
    skipValue: 0,
    limitValue: Infinity,
    select() {
      return query;
    },
    populate() {
      return query;
    },
    sort(value) {
      query.sortValue = value;
      return query;
    },
    skip(value) {
      query.skipValue = value;
      return query;
    },
    limit(value) {
      query.limitValue = value;
      return query;
    },
    lean: async () => {
      let result = rows();
      if (query.sortValue?.scheduledAt === -1) {
        result = result
          .slice()
          .sort(
            (a, b) =>
              b.scheduledAt - a.scheduledAt ||
              String(b._id).localeCompare(String(a._id))
          );
      }
      return result
        .slice(query.skipValue, query.skipValue + query.limitValue)
        .map((appointment) => ({ ...appointment }));
    },
  };
  return query;
};

const makeFindOneQuery = (getAppointment, filter) => {
  const query = {
    select() {
      return query;
    },
    populate() {
      return query;
    },
    lean: async () => {
      const appointment = getAppointment();
      return appointment && matchesFilter(appointment, filter)
        ? { ...appointment }
        : null;
    },
  };
  return query;
};

const withStubs = async (
  {
    appointments = [makeAppointment()],
    role = USER_ROLES.DOCTOR,
    failNotification = false,
    failLockCleanup = false,
  } = {},
  callback
) => {
  const originals = {
    sessionFindOne: Session.findOne,
    availabilityFindOne: DoctorAvailability.findOne,
    appointmentFind: Appointment.find,
    appointmentFindOne: Appointment.findOne,
    appointmentFindOneAndUpdate: Appointment.findOneAndUpdate,
    appointmentCountDocuments: Appointment.countDocuments,
    lockDeleteMany: AppointmentSlotLock.deleteMany,
    notificationCreate: Notification.create,
  };
  const notifications = [];
  const lockFilters = [];

  Session.findOne = () => ({
    populate: async () => ({
      _id: "doctor-session",
      expiresAt: new Date(Date.now() + 60_000),
      userId: {
        _id: new mongoose.Types.ObjectId(
          role === USER_ROLES.DOCTOR ? doctorId : patientId
        ),
        fullName: "Doctor Example",
        email: "doctor@example.test",
        role,
        status: "active",
        isEmailVerified: true,
      },
    }),
  });

  DoctorAvailability.findOne = () => ({
    lean: async () => ({ doctorId, timezone: "Asia/Kolkata" }),
  });

  Appointment.find = (filter) =>
    makeFindQuery(() => appointments.filter((item) => matchesFilter(item, filter)));
  Appointment.findOne = (filter) =>
    makeFindOneQuery(
      () => appointments.find((item) => matchesFilter(item, filter)),
      filter
    );
  Appointment.findOneAndUpdate = async (filter, update) => {
    const appointment = appointments.find((item) => matchesFilter(item, filter));
    if (!appointment) return null;
    if (update.$set) Object.assign(appointment, update.$set);
    return { ...appointment };
  };
  Appointment.countDocuments = async (filter) =>
    appointments.filter((item) => matchesFilter(item, filter)).length;
  AppointmentSlotLock.deleteMany = async (filter) => {
    lockFilters.push(filter);
    if (failLockCleanup) throw new Error("lock store unavailable");
    return { deletedCount: 1 };
  };
  Notification.create = async (document) => {
    if (failNotification) throw new Error("notification unavailable");
    notifications.push(document);
  };

  try {
    await callback({ appointments, notifications, lockFilters });
  } finally {
    Session.findOne = originals.sessionFindOne;
    DoctorAvailability.findOne = originals.availabilityFindOne;
    Appointment.find = originals.appointmentFind;
    Appointment.findOne = originals.appointmentFindOne;
    Appointment.findOneAndUpdate = originals.appointmentFindOneAndUpdate;
    Appointment.countDocuments = originals.appointmentCountDocuments;
    AppointmentSlotLock.deleteMany = originals.lockDeleteMany;
    Notification.create = originals.notificationCreate;
  }
};

const getList = (query = {}) =>
  request(app)
    .get("/api/v1/doctor/appointments")
    .query(query)
    .set("Cookie", doctorCookie);

const getDetails = (id = appointmentId) =>
  request(app)
    .get(`/api/v1/doctor/appointments/${id}`)
    .set("Cookie", doctorCookie);

const action = (name, body = {}) =>
  request(app)
    .patch(`/api/v1/doctor/appointments/${appointmentId}/${name}`)
    .set("Cookie", doctorCookie)
    .send(body);

describe("doctor appointment management", () => {
  describe("list", () => {
    it("returns only the authenticated doctor's appointments with minimal patient data", async () => {
      const ownPending = makeAppointment({ status: "pending" });
      const ownConfirmed = makeAppointment({
        status: "confirmed",
        scheduledAt: new Date(futureDate.getTime() + HOUR),
      });
      const foreign = makeAppointment({
        status: "confirmed",
        doctorId: new mongoose.Types.ObjectId(otherDoctorId),
      });

      await withStubs({ appointments: [ownPending, ownConfirmed, foreign] }, async () => {
        const response = await getList({ status: "pending" });
        assert.equal(response.status, 200);
        assert.equal(response.body.data.appointments.length, 1);
        assert.equal(response.body.data.appointments[0].patientName, "Jordan Patient");
        assert.equal(response.body.data.appointments[0].status, "pending");
        assert.equal(response.body.data.timezone, "Asia/Kolkata");
        assert.equal("patientId" in response.body.data.appointments[0], false);
        assert.equal("email" in response.body.data.appointments[0], false);
        assert.equal("slotReservationKey" in response.body.data.appointments[0], false);
      });
    });

    it("supports doctor-local date filtering, pagination, and newest-first sorting", async () => {
      const dayOne = makeAppointment({
        scheduledAt: new Date("2099-01-05T04:30:00.000Z"),
      });
      const dayOneLater = makeAppointment({
        _id: new mongoose.Types.ObjectId(),
        scheduledAt: new Date("2099-01-05T08:30:00.000Z"),
      });
      const dayTwo = makeAppointment({
        _id: new mongoose.Types.ObjectId(),
        scheduledAt: new Date("2099-01-06T04:30:00.000Z"),
      });

      await withStubs({ appointments: [dayOne, dayOneLater, dayTwo] }, async () => {
        const filtered = await getList({ date: "2099-01-05", limit: 10 });
        assert.equal(filtered.status, 200);
        assert.equal(filtered.body.data.appointments.length, 2);
        assert.deepEqual(
          filtered.body.data.appointments.map((item) => item.scheduledAt),
          [
            "2099-01-05T08:30:00.000Z",
            "2099-01-05T04:30:00.000Z",
          ]
        );

        const paged = await getList({ page: 2, limit: 2 });
        assert.equal(paged.status, 200);
        assert.equal(paged.body.data.appointments.length, 1);
        assert.equal(paged.body.data.pagination.total, 3);
        assert.equal(paged.body.data.pagination.totalPages, 2);
      });
    });

    it("returns an empty page and rejects invalid filters", async () => {
      await withStubs({ appointments: [] }, async () => {
        const response = await getList();
        assert.equal(response.status, 200);
        assert.deepEqual(response.body.data.appointments, []);
        assert.equal(response.body.data.pagination.total, 0);
      });

      await withStubs({}, async () => {
        assert.equal((await getList({ status: "unknown" })).status, 400);
        assert.equal((await getList({ date: "not-a-date" })).status, 400);
        assert.equal((await getList({ doctorId: otherDoctorId })).status, 400);
      });
    });

    it("requires a doctor session", async () => {
      assert.equal(
        (await request(app).get("/api/v1/doctor/appointments")).status,
        401
      );
      await withStubs({ role: USER_ROLES.PATIENT }, async () => {
        assert.equal((await getList()).status, 403);
      });
    });
  });

  describe("details", () => {
    it("returns a doctor-owned appointment without sensitive patient or reservation data", async () => {
      const appointment = makeAppointment({
        status: "cancelled",
        cancellationReason: "Doctor unavailable",
        cancelledAt: new Date("2099-01-02T00:00:00.000Z"),
      });

      await withStubs({ appointments: [appointment] }, async () => {
        const response = await getDetails();
        assert.equal(response.status, 200);
        assert.equal(response.body.data.appointment.id, appointmentId);
        assert.equal(response.body.data.appointment.patientName, "Jordan Patient");
        assert.equal(response.body.data.appointment.reason, "Persistent headaches");
        assert.equal(response.body.data.appointment.cancellationReason, "Doctor unavailable");
        assert.equal(response.body.data.timezone, "Asia/Kolkata");
        assert.equal("patientId" in response.body.data.appointment, false);
        assert.equal("email" in response.body.data.appointment, false);
        assert.equal("slotReservationKey" in response.body.data.appointment, false);
      });
    });

    it("safely handles invalid, missing, and other-doctor appointments", async () => {
      await withStubs({}, async () => {
        assert.equal((await getDetails("bad-id")).status, 400);
        assert.equal((await getDetails(new mongoose.Types.ObjectId().toString())).status, 404);
      });

      await withStubs(
        {
          appointments: [
            makeAppointment({
              doctorId: new mongoose.Types.ObjectId(otherDoctorId),
            }),
          ],
        },
        async () => {
          assert.equal((await getDetails()).status, 404);
        }
      );
    });
  });

  describe("confirmation", () => {
    it("confirms a pending upcoming appointment, sets confirmedAt, and notifies once", async () => {
      await withStubs({}, async ({ appointments, notifications, lockFilters }) => {
        const response = await action("confirm");
        assert.equal(response.status, 200);
        assert.equal(response.body.data.appointment.status, "confirmed");
        assert.ok(appointments[0].confirmedAt instanceof Date);
        assert.equal(notifications.length, 1);
        assert.equal(notifications[0].type, "appointment_confirmed");
        assert.equal(lockFilters.length, 0);
      });
    });

    it("is idempotent for repeated and concurrent confirmation requests", async () => {
      await withStubs({}, async ({ appointments, notifications }) => {
        const first = await action("confirm");
        const repeated = await action("confirm");
        assert.equal(first.status, 200);
        assert.equal(repeated.status, 200);
        assert.equal(appointments[0].status, "confirmed");
        assert.equal(notifications.length, 1);
      });

      await withStubs({}, async ({ appointments, notifications }) => {
        const results = await Promise.all([action("confirm"), action("confirm")]);
        assert.deepEqual(results.map(({ status }) => status), [200, 200]);
        assert.equal(appointments[0].status, "confirmed");
        assert.equal(notifications.length, 1);
      });
    });

    it("rejects cancelled, completed, no-show, and past appointments", async () => {
      for (const status of ["cancelled", "completed", "no_show"]) {
        await withStubs(
          { appointments: [makeAppointment({ status })] },
          async ({ notifications }) => {
            assert.equal((await action("confirm")).status, 409);
            assert.equal(notifications.length, 0);
          }
        );
      }

      await withStubs(
        { appointments: [makeAppointment({ scheduledAt: endedDate })] },
        async ({ notifications }) => {
          assert.equal((await action("confirm")).status, 409);
          assert.equal(notifications.length, 0);
        }
      );
    });

    it("rejects another doctor's appointment and arbitrary payload fields", async () => {
      await withStubs(
        {
          appointments: [
            makeAppointment({
              doctorId: new mongoose.Types.ObjectId(otherDoctorId),
            }),
          ],
        },
        async () => {
          assert.equal((await action("confirm")).status, 404);
        }
      );

      await withStubs({}, async () => {
        assert.equal((await action("confirm", { status: "completed" })).status, 400);
      });
    });
  });

  describe("cancellation", () => {
    it("cancels a future appointment, keeps the record, releases locks, and notifies the patient", async () => {
      await withStubs({}, async ({ appointments, notifications, lockFilters }) => {
        const response = await action("cancel", {
          cancellationReason: "Emergency closure",
        });
        assert.equal(response.status, 200);
        assert.equal(response.body.data.appointment.status, "cancelled");
        assert.equal(appointments[0].cancellationReason, "Emergency closure");
        assert.ok(appointments[0].cancelledAt instanceof Date);
        assert.equal(appointments.length, 1);
        assert.equal(notifications.length, 1);
        assert.equal(notifications[0].type, "appointment_cancelled");
        assert.equal(lockFilters.length, 1);
        assert.equal(
          String(lockFilters[0].reservationKey),
          reservationKey.toString()
        );
      });
    });

    it("rejects ineligible statuses and past appointments", async () => {
      for (const status of ["cancelled", "completed", "no_show"]) {
        await withStubs(
          { appointments: [makeAppointment({ status })] },
          async ({ notifications }) => {
            assert.equal((await action("cancel")).status, 409);
            assert.equal(notifications.length, 0);
          }
        );
      }

      await withStubs(
        { appointments: [makeAppointment({ scheduledAt: endedDate })] },
        async ({ notifications }) => {
          assert.equal((await action("cancel")).status, 409);
          assert.equal(notifications.length, 0);
        }
      );
    });

    it("validates the reason and rejects duplicate or foreign cancellation", async () => {
      await withStubs({}, async ({ notifications }) => {
        assert.equal(
          (await action("cancel", { cancellationReason: "x".repeat(301) })).status,
          400
        );
        assert.equal(
          (await action("cancel", { status: "confirmed" })).status,
          400
        );
        assert.equal((await action("cancel")).status, 200);
        assert.equal((await action("cancel")).status, 409);
        assert.equal(notifications.length, 1);
      });

      await withStubs(
        {
          appointments: [
            makeAppointment({
              doctorId: new mongoose.Types.ObjectId(otherDoctorId),
            }),
          ],
        },
        async () => {
          assert.equal((await action("cancel")).status, 404);
        }
      );
    });

    it("treats lock cleanup and notification failures as best effort", async () => {
      await withStubs(
        { failLockCleanup: true, failNotification: true },
        async ({ appointments }) => {
          const response = await action("cancel");
          assert.equal(response.status, 200);
          assert.equal(appointments[0].status, "cancelled");
        }
      );
    });
  });

  describe("completion", () => {
    it("completes a started appointment and stores an explicit completedAt", async () => {
      await withStubs(
        { appointments: [makeAppointment({ status: "confirmed", scheduledAt: startedDate })] },
        async ({ appointments, notifications }) => {
          const response = await action("complete");
          assert.equal(response.status, 200);
          assert.equal(response.body.data.appointment.status, "completed");
          assert.ok(appointments[0].completedAt instanceof Date);
          assert.notEqual(
            appointments[0].completedAt.getTime(),
            appointments[0].updatedAt.getTime()
          );
          assert.equal(notifications.length, 1);
          assert.equal(notifications[0].type, "appointment_completed");
        }
      );
    });

    it("rejects future, cancelled, and no-show appointments", async () => {
      await withStubs({}, async ({ notifications }) => {
        assert.equal((await action("complete")).status, 409);
        assert.equal(notifications.length, 0);
      });

      for (const status of ["cancelled", "no_show"]) {
        await withStubs(
          {
            appointments: [
              makeAppointment({ status, scheduledAt: startedDate }),
            ],
          },
          async ({ notifications }) => {
            assert.equal((await action("complete")).status, 409);
            assert.equal(notifications.length, 0);
          }
        );
      }
    });

    it("is idempotent and concurrency-safe for repeated completion", async () => {
      await withStubs(
        { appointments: [makeAppointment({ scheduledAt: startedDate })] },
        async ({ appointments, notifications }) => {
          const first = await action("complete");
          const firstTimestamp = appointments[0].completedAt.getTime();
          const repeated = await action("complete");
          assert.equal(first.status, 200);
          assert.equal(repeated.status, 200);
          assert.equal(appointments[0].completedAt.getTime(), firstTimestamp);
          assert.equal(notifications.length, 1);
        }
      );

      await withStubs(
        { appointments: [makeAppointment({ scheduledAt: startedDate })] },
        async ({ appointments, notifications }) => {
          const results = await Promise.all([action("complete"), action("complete")]);
          assert.deepEqual(results.map(({ status }) => status), [200, 200]);
          assert.equal(appointments[0].status, "completed");
          assert.equal(notifications.length, 1);
        }
      );
    });
  });

  describe("no-show", () => {
    it("marks a fully ended appointment as a no-show with a timestamp and notification", async () => {
      await withStubs(
        { appointments: [makeAppointment({ scheduledAt: endedDate })] },
        async ({ appointments, notifications }) => {
          const response = await action("no-show");
          assert.equal(response.status, 200);
          assert.equal(response.body.data.appointment.status, "no_show");
          assert.equal(response.body.data.timezone, "Asia/Kolkata");
          assert.ok(appointments[0].noShowAt instanceof Date);
          assert.equal(notifications.length, 1);
          assert.equal(notifications[0].type, "appointment_no_show");
        }
      );
    });

    it("rejects future appointments and appointments that have not ended", async () => {
      await withStubs({}, async ({ notifications }) => {
        assert.equal((await action("no-show")).status, 409);
        assert.equal(notifications.length, 0);
      });

      await withStubs(
        {
          appointments: [
            makeAppointment({ scheduledAt: recentlyStartedDate, durationMinutes: 30 }),
          ],
        },
        async ({ notifications }) => {
          assert.equal((await action("no-show")).status, 409);
          assert.equal(notifications.length, 0);
        }
      );
    });

    it("rejects cancelled and completed appointments", async () => {
      for (const status of ["cancelled", "completed"]) {
        await withStubs(
          {
            appointments: [
              makeAppointment({ status, scheduledAt: endedDate }),
            ],
          },
          async ({ notifications }) => {
            assert.equal((await action("no-show")).status, 409);
            assert.equal(notifications.length, 0);
          }
        );
      }
    });

    it("is idempotent and concurrency-safe for repeated no-show requests", async () => {
      await withStubs(
        { appointments: [makeAppointment({ scheduledAt: endedDate })] },
        async ({ appointments, notifications }) => {
          const first = await action("no-show");
          const timestamp = appointments[0].noShowAt.getTime();
          const repeated = await action("no-show");
          assert.equal(first.status, 200);
          assert.equal(repeated.status, 200);
          assert.equal(appointments[0].noShowAt.getTime(), timestamp);
          assert.equal(notifications.length, 1);
        }
      );

      await withStubs(
        { appointments: [makeAppointment({ scheduledAt: endedDate })] },
        async ({ appointments, notifications }) => {
          const results = await Promise.all([action("no-show"), action("no-show")]);
          assert.deepEqual(results.map(({ status }) => status), [200, 200]);
          assert.equal(appointments[0].status, "no_show");
          assert.equal(notifications.length, 1);
        }
      );
    });
  });
});
