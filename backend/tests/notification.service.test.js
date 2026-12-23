import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";

import Notification from "../src/models/Notification.js";
import {
  createAppointmentBookedNotification,
  createAppointmentRescheduledNotification,
  getPatientNotifications,
  markAllPatientNotificationsAsRead,
  markPatientNotificationAsRead,
} from "../src/services/notification.service.js";
import { NOTIFICATION_TYPES } from "../src/constants/notification.js";

test("appointment notification creation is event-specific and deduplicated", async () => {
  const originalCreate = Notification.create;
  const patientId = new mongoose.Types.ObjectId();
  const appointmentId = new mongoose.Types.ObjectId();
  let document;
  Notification.create = async (value) => { document = value; };

  try {
    await createAppointmentBookedNotification({ patientId, appointmentId });
    assert.equal(document.recipientId, patientId);
    assert.equal(document.type, NOTIFICATION_TYPES.APPOINTMENT_BOOKED);
    assert.equal(document.title, "Appointment booked");
    assert.equal(document.message, "Your appointment request has been received.");
    assert.equal(
      document.dedupeKey,
      `appointment-booked:${appointmentId.toString()}`
    );
    assert.equal("reason" in document, false);
    Notification.create = async () => {
      const duplicateError = new Error("duplicate notification");
      duplicateError.code = 11000;
      throw duplicateError;
    };
    await createAppointmentBookedNotification({ patientId, appointmentId });
  } finally {
    Notification.create = originalCreate;
  }
});

test("reschedule notifications are event-specific and best effort", async () => {
  const originalCreate = Notification.create;
  const patientId = new mongoose.Types.ObjectId();
  const appointmentId = new mongoose.Types.ObjectId();
  const operationId = new mongoose.Types.ObjectId();
  let document;
  Notification.create = async (value) => { document = value; };

  try {
    await createAppointmentRescheduledNotification({ patientId, appointmentId, operationId });
    assert.equal(document.recipientId, patientId);
    assert.equal(document.type, NOTIFICATION_TYPES.APPOINTMENT_RESCHEDULED);
    assert.equal(document.title, "Appointment rescheduled");
    assert.match(document.dedupeKey, new RegExp(`${appointmentId}:${operationId}`));
    assert.equal("reason" in document, false);

    Notification.create = async () => {
      const duplicateError = new Error("duplicate event");
      duplicateError.code = 11000;
      throw duplicateError;
    };
    await createAppointmentRescheduledNotification({ patientId, appointmentId, operationId });
  } finally {
    Notification.create = originalCreate;
  }
});

test("notification retrieval scopes to patient, sorts newest first, and returns unread count", async () => {
  const originalFind = Notification.find;
  const originalCountDocuments = Notification.countDocuments;
  const patientId = "64b000000000000000000001";
  const notificationId = new mongoose.Types.ObjectId();
  const record = {
    _id: notificationId,
    type: "appointment_booked",
    title: "Appointment booked",
    message: "Your appointment request has been received.",
    createdAt: new Date("2026-12-01T10:00:00.000Z"),
    readAt: null,
    recipientId: new mongoose.Types.ObjectId(),
    internalDetails: "must not be returned",
  };
  const options = {};
  const query = {
    select(fields) { options.fields = fields; return this; },
    sort(value) { options.sort = value; return this; },
    limit(value) { options.limit = value; return this; },
    lean() { return Promise.resolve([record]); },
  };

  Notification.find = (filter) => { options.filter = filter; return query; };
  Notification.countDocuments = async (filter) => {
    options.countFilter = filter;
    return 1;
  };

  try {
    const result = await getPatientNotifications({ patientId, limit: 20 });
    assert.equal(options.filter.recipientId.toString(), patientId);
    assert.deepEqual(options.sort, { createdAt: -1, _id: -1 });
    assert.equal(options.limit, 20);
    assert.equal(options.countFilter.recipientId.toString(), patientId);
    assert.equal(result.unreadCount, 1);
    assert.deepEqual(result.notifications[0], {
      id: notificationId.toString(),
      type: "appointment_booked",
      title: "Appointment booked",
      message: "Your appointment request has been received.",
      createdAt: record.createdAt,
      readAt: null,
    });
    assert.equal(JSON.stringify(result).includes("must not be returned"), false);
    assert.equal(JSON.stringify(result).includes("recipientId"), false);
  } finally {
    Notification.find = originalFind;
    Notification.countDocuments = originalCountDocuments;
  }
});

test("appointment notifications serialize a protected appointment destination", async () => {
  const originalFind = Notification.find;
  const originalCountDocuments = Notification.countDocuments;
  const notificationId = new mongoose.Types.ObjectId();
  const appointmentId = new mongoose.Types.ObjectId();
  const record = {
    _id: notificationId,
    type: NOTIFICATION_TYPES.APPOINTMENT_REMINDER,
    title: "Appointment reminder",
    message: "Your upcoming appointment is approaching.",
    createdAt: new Date("2026-12-03T10:00:00.000Z"),
    readAt: null,
    appointmentId,
    appointmentScheduledAt: new Date("2026-12-04T10:00:00.000Z"),
    reminderIntervalMinutes: 1440,
    arbitraryUrl: "https://example.invalid",
  };
  Notification.find = () => ({
    select() { return this; },
    sort() { return this; },
    limit() { return this; },
    lean: async () => [record],
  });
  Notification.countDocuments = async () => 1;

  try {
    const result = await getPatientNotifications({ patientId: "64b000000000000000000001", limit: 20 });
    assert.deepEqual(result.notifications[0].appointment, {
      id: appointmentId.toString(),
      scheduledAt: record.appointmentScheduledAt,
      href: `/patient/appointments/${appointmentId.toString()}`,
      reminderIntervalMinutes: 1440,
    });
    assert.equal(JSON.stringify(result).includes("arbitraryUrl"), false);
  } finally {
    Notification.find = originalFind;
    Notification.countDocuments = originalCountDocuments;
  }
});

test("marking a notification read filters both notification ID and owner", async () => {
  const originalUpdateOne = Notification.updateOne;
  const originalFindOne = Notification.findOne;
  const originalCountDocuments = Notification.countDocuments;
  const patientId = "64b000000000000000000001";
  const notificationId = new mongoose.Types.ObjectId();
  const readAt = new Date();
  const options = {};
  const record = {
    _id: notificationId,
    type: "appointment_booked",
    title: "Appointment booked",
    message: "Your appointment request has been received.",
    createdAt: new Date(),
    readAt,
  };

  Notification.updateOne = async (filter) => { options.updateFilter = filter; };
  Notification.findOne = (filter) => {
    options.findFilter = filter;
    return {
      select(fields) { options.fields = fields; return this; },
      lean: async () => record,
    };
  };
  Notification.countDocuments = async () => 0;

  try {
    const result = await markPatientNotificationAsRead({
      patientId,
      notificationId: notificationId.toString(),
    });
    assert.equal(options.updateFilter._id.toString(), notificationId.toString());
    assert.equal(options.updateFilter.recipientId.toString(), patientId);
    assert.equal(options.updateFilter.readAt, null);
    assert.equal(options.findFilter.recipientId.toString(), patientId);
    assert.equal(result.notification.readAt, readAt);
    assert.equal(result.unreadCount, 0);
  } finally {
    Notification.updateOne = originalUpdateOne;
    Notification.findOne = originalFindOne;
    Notification.countDocuments = originalCountDocuments;
  }
});

test("mark all as read updates only unread notifications for that patient", async () => {
  const originalUpdateMany = Notification.updateMany;
  const originalCountDocuments = Notification.countDocuments;
  const patientId = "64b000000000000000000001";
  let filter;

  Notification.updateMany = async (receivedFilter, update) => {
    filter = receivedFilter;
    assert.ok(update.$set.readAt instanceof Date);
    return { modifiedCount: 3 };
  };
  Notification.countDocuments = async () => 0;

  try {
    const result = await markAllPatientNotificationsAsRead(patientId);
    assert.equal(filter.recipientId.toString(), patientId);
    assert.equal(filter.readAt, null);
    assert.equal(result.updatedCount, 3);
    assert.equal(result.unreadCount, 0);
  } finally {
    Notification.updateMany = originalUpdateMany;
    Notification.countDocuments = originalCountDocuments;
  }
});

test("notification listing rejects client-supplied patient scope and invalid limits", async () => {
  const { notificationListQuerySchema } = await import(
    "../src/validators/notification.validators.js"
  );

  assert.deepEqual(notificationListQuerySchema.parse({}), { limit: 20 });
  assert.equal(notificationListQuerySchema.safeParse({ limit: "51" }).success, false);
  assert.equal(
    notificationListQuerySchema.safeParse({ patientId: "64b000000000000000000001" }).success,
    false
  );
});
