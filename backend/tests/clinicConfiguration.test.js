import { describe, it } from "node:test";
import assert from "node:assert/strict";

import ClinicConfiguration from "../src/models/ClinicConfiguration.js";
import {
  ADMIN_CLINIC_CONFIGURATION_PERMISSIONS,
  ADMIN_DEFAULT_PERMISSIONS,
  ADMIN_DEMO_PERMISSIONS,
  ADMIN_PERMISSIONS,
} from "../src/constants/admin.js";
import {
  CLINIC_WEEKDAYS,
  DEFAULT_APPOINTMENT_SETTINGS,
  DEFAULT_NOTIFICATION_SETTINGS,
  NOTIFICATION_CATEGORIES,
  getDefaultClinicConfiguration,
  getNotificationCategory,
} from "../src/constants/clinic.js";
import { NOTIFICATION_TYPES } from "../src/constants/notification.js";
import {
  evaluatePatientAppointmentAction,
  getClinicRuntimeSettings,
  isClinicalDepartmentAvailable,
  isOperationalDepartmentAvailable,
  isSlotWithinClinicOperatingHours,
  mergeWithDefaults,
  normalizeOperatingDays,
} from "../src/services/clinicRuntime.service.js";
import {
  getPublicClinicProfile,
  notificationCategoryDefaults,
  serializeClinicService,
} from "../src/services/clinicConfiguration.service.js";
import {
  appointmentSettingsSchema,
  clinicProfileSchema,
  createClinicServiceSchema,
  departmentsSchema,
  notificationSettingsSchema,
  operatingHoursSchema,
  updateClinicServiceSchema,
} from "../src/validators/clinic.validators.js";
import { DOCTOR_DEPARTMENTS } from "../src/constants/doctorProfile.js";
import { COORDINATOR_DEPARTMENTS } from "../src/constants/coordinator.js";

const validDays = () =>
  CLINIC_WEEKDAYS.map(({ value }) => ({
    dayOfWeek: value,
    isOpen: value !== 0,
    openTime: "09:00",
    closeTime: "18:00",
    breaks: [],
  }));

describe("Clinic configuration permissions", () => {
  it("defines independent view and update permissions for all six topics", () => {
    assert.equal(ADMIN_CLINIC_CONFIGURATION_PERMISSIONS.length, 12);
    assert.deepEqual(ADMIN_CLINIC_CONFIGURATION_PERMISSIONS, [
      ADMIN_PERMISSIONS.CLINIC_PROFILE_VIEW,
      ADMIN_PERMISSIONS.CLINIC_PROFILE_UPDATE,
      ADMIN_PERMISSIONS.OPERATING_HOURS_VIEW,
      ADMIN_PERMISSIONS.OPERATING_HOURS_UPDATE,
      ADMIN_PERMISSIONS.DEPARTMENTS_VIEW,
      ADMIN_PERMISSIONS.DEPARTMENTS_UPDATE,
      ADMIN_PERMISSIONS.SERVICES_VIEW,
      ADMIN_PERMISSIONS.SERVICES_UPDATE,
      ADMIN_PERMISSIONS.APPOINTMENT_SETTINGS_VIEW,
      ADMIN_PERMISSIONS.APPOINTMENT_SETTINGS_UPDATE,
      ADMIN_PERMISSIONS.NOTIFICATION_SETTINGS_VIEW,
      ADMIN_PERMISSIONS.NOTIFICATION_SETTINGS_UPDATE,
    ]);
  });

  it("grants clinic configuration to the development demo account only", () => {
    for (const permission of ADMIN_CLINIC_CONFIGURATION_PERMISSIONS) {
      assert.equal(ADMIN_DEMO_PERMISSIONS.includes(permission), true);
      assert.equal(ADMIN_DEFAULT_PERMISSIONS.includes(permission), false);
    }
  });
});

describe("Clinic configuration defaults", () => {
  it("keeps clinic-hours enforcement disabled and existing booking behavior intact", () => {
    const defaults = getDefaultClinicConfiguration();

    assert.equal(defaults.operatingHours.configured, false);
    assert.equal(defaults.operatingHours.days.length, 7);
    assert.equal(
      defaults.appointmentSettings.defaultDurationMinutes,
      DEFAULT_APPOINTMENT_SETTINGS.defaultDurationMinutes
    );
    assert.equal(defaults.appointmentSettings.bufferMinutes, 0);
    assert.equal(defaults.appointmentSettings.minimumAdvanceMinutes, 0);
    assert.equal(defaults.appointmentSettings.allowPatientCancellation, true);
    assert.equal(defaults.appointmentSettings.allowPatientReschedule, true);
    assert.deepEqual(defaults.notificationSettings, DEFAULT_NOTIFICATION_SETTINGS);
  });

  it("normalizes partial operating days into all seven weekdays", () => {
    const days = normalizeOperatingDays([
      {
        dayOfWeek: 3,
        isOpen: true,
        openTime: "10:00",
        closeTime: "16:00",
        breaks: [{ startTime: "12:00", endTime: "12:30", label: "Lunch" }],
      },
    ]);

    assert.equal(days.length, 7);
    const wednesday = days.find((day) => day.dayOfWeek === 3);
    assert.equal(wednesday.openTime, "10:00");
    assert.equal(wednesday.breaks[0].label, "Lunch");
    assert.ok(days.every((day) => Number.isInteger(day.dayOfWeek)));
  });

  it("merges a missing document with safe defaults", () => {
    const merged = mergeWithDefaults(null);
    assert.equal(merged.operatingHours.configured, false);
    assert.equal(merged.departments.disabledClinicalDepartments.length, 0);
    assert.equal(merged.notificationSettings[NOTIFICATION_CATEGORIES.BILLING], true);
  });

  it("validates the singleton model without requiring a database", async () => {
    const configuration = new ClinicConfiguration({
      key: "clinic",
      operatingHours: { configured: true, days: validDays() },
    });
    await assert.doesNotReject(configuration.validate());
  });

  it("rejects a model with duplicate or missing weekdays", async () => {
    const days = validDays();
    days[6] = { ...days[5] };
    const configuration = new ClinicConfiguration({
      operatingHours: { configured: true, days },
    });
    await assert.rejects(configuration.validate());
  });
});

describe("Clinic configuration validators", () => {
  it("accepts a valid profile and rejects unsafe URLs, phones and unknown fields", () => {
    assert.equal(
      clinicProfileSchema.safeParse({
        name: "  Sunrise Family Clinic  ",
        email: "hello@example.test",
        phone: "+91 98765 43210",
        website: "https://clinic.example.test",
        address: { city: "Pune", country: "India" },
      }).success,
      true
    );

    assert.equal(
      clinicProfileSchema.safeParse({ website: "javascript:alert(1)" }).success,
      false
    );
    assert.equal(clinicProfileSchema.safeParse({ phone: "abc" }).success, false);
    assert.equal(
      clinicProfileSchema.safeParse({ name: "Valid", smtpPassword: "x" }).success,
      false
    );
    assert.equal(clinicProfileSchema.safeParse({}).success, false);
  });

  it("requires seven unique operating days with ordered hours and valid breaks", () => {
    assert.equal(
      operatingHoursSchema.safeParse({ configured: true, days: validDays() })
        .success,
      true
    );

    assert.equal(
      operatingHoursSchema.safeParse({ configured: true, days: validDays().slice(1) })
        .success,
      false
    );

    const reversed = validDays();
    reversed[1].openTime = "18:00";
    reversed[1].closeTime = "09:00";
    assert.equal(
      operatingHoursSchema.safeParse({ configured: true, days: reversed }).success,
      false
    );

    const outsideBreak = validDays();
    outsideBreak[1].breaks = [
      { startTime: "08:00", endTime: "08:30", label: "Too early" },
    ];
    assert.equal(
      operatingHoursSchema.safeParse({ configured: true, days: outsideBreak })
        .success,
      false
    );
  });

  it("validates department overrides against the existing catalogues", () => {
    assert.equal(
      departmentsSchema.safeParse({
        disabledClinicalDepartments: [DOCTOR_DEPARTMENTS[0]],
        disabledOperationalDepartments: [Object.values(COORDINATOR_DEPARTMENTS)[0]],
      }).success,
      true
    );
    assert.equal(
      departmentsSchema.safeParse({
        disabledClinicalDepartments: ["Not a real department"],
      }).success,
      false
    );
    assert.equal(
      departmentsSchema.safeParse({ disabledOperationalDepartments: ["fake"] })
        .success,
      false
    );
  });

  it("enforces appointment setting ranges and requires at least one field", () => {
    assert.equal(
      appointmentSettingsSchema.safeParse({
        defaultDurationMinutes: 30,
        bufferMinutes: 10,
        minimumAdvanceMinutes: 60,
        maximumAdvanceDays: 90,
        allowPatientCancellation: true,
        cancellationCutoffMinutes: 120,
        allowPatientReschedule: true,
        rescheduleCutoffMinutes: 60,
      }).success,
      true
    );
    assert.equal(appointmentSettingsSchema.safeParse({}).success, false);
    assert.equal(
      appointmentSettingsSchema.safeParse({ defaultDurationMinutes: 5 }).success,
      false
    );
    assert.equal(
      appointmentSettingsSchema.safeParse({ maximumAdvanceDays: 0 }).success,
      false
    );
    assert.equal(
      appointmentSettingsSchema.safeParse({ bufferMinutes: 121 }).success,
      false
    );
    assert.equal(
      appointmentSettingsSchema.safeParse({ smtpPassword: "secret" }).success,
      false
    );
  });

  it("accepts only known notification categories", () => {
    assert.equal(
      notificationSettingsSchema.safeParse({
        [NOTIFICATION_CATEGORIES.BILLING]: false,
        [NOTIFICATION_CATEGORIES.APPOINTMENT_REMINDERS]: true,
      }).success,
      true
    );
    assert.equal(notificationSettingsSchema.safeParse({}).success, false);
    assert.equal(
      notificationSettingsSchema.safeParse({ smsProviderKey: true }).success,
      false
    );
  });

  it("validates clinic service create and update payloads", () => {
    assert.equal(
      createClinicServiceSchema.safeParse({
        testName: "Complete Blood Count",
        testCode: "cbc",
        amount: 450,
      }).success,
      true
    );
    assert.equal(
      createClinicServiceSchema.safeParse({ testName: "X", amount: -1 }).success,
      false
    );
    assert.equal(
      createClinicServiceSchema.safeParse({
        testName: "Valid service",
        amount: 100,
        active: "yes",
      }).success,
      false
    );
    assert.equal(updateClinicServiceSchema.safeParse({}).success, false);
    assert.equal(updateClinicServiceSchema.safeParse({ active: false }).success, true);
  });
});

describe("Clinic runtime behavior", () => {
  const configuredHours = {
    configured: true,
    timezone: "Asia/Kolkata",
    days: validDays(),
  };

  it("preserves unrestricted slots until operating hours are explicitly configured", () => {
    assert.equal(
      isSlotWithinClinicOperatingHours({
        start: "2026-12-12T20:00:00.000Z",
        end: "2026-12-12T20:30:00.000Z",
        operatingHours: { configured: false, timezone: "Asia/Kolkata", days: validDays() },
      }),
      true
    );
  });

  it("enforces open days, opening hours and breaks when configured", () => {
    // 2026-12-13 is a Sunday, which validDays() marks as closed.
    assert.equal(
      isSlotWithinClinicOperatingHours({
        start: "2026-12-13T04:00:00.000Z",
        end: "2026-12-13T04:30:00.000Z",
        operatingHours: configuredHours,
      }),
      false
    );

    // 09:00-09:30 Asia/Kolkata on Monday.
    assert.equal(
      isSlotWithinClinicOperatingHours({
        start: "2026-12-14T03:30:00.000Z",
        end: "2026-12-14T04:00:00.000Z",
        operatingHours: configuredHours,
      }),
      true
    );

    // 08:30 Asia/Kolkata is before opening.
    assert.equal(
      isSlotWithinClinicOperatingHours({
        start: "2026-12-14T03:00:00.000Z",
        end: "2026-12-14T03:30:00.000Z",
        operatingHours: configuredHours,
      }),
      false
    );

    const withBreak = {
      ...configuredHours,
      days: validDays().map((day) =>
        day.dayOfWeek === 1
          ? {
              ...day,
              breaks: [{ startTime: "13:00", endTime: "13:30", label: "Lunch" }],
            }
          : day
      ),
    };
    // 13:15 Asia/Kolkata overlaps the configured lunch break.
    assert.equal(
      isSlotWithinClinicOperatingHours({
        start: "2026-12-14T07:45:00.000Z",
        end: "2026-12-14T08:15:00.000Z",
        operatingHours: withBreak,
      }),
      false
    );
  });

  it("allows patient actions by default and enforces policy once configured", () => {
    const scheduledAt = new Date("2026-12-15T10:00:00.000Z");
    const now = new Date("2026-12-15T08:00:00.000Z");

    assert.deepEqual(
      evaluatePatientAppointmentAction({
        settings: DEFAULT_APPOINTMENT_SETTINGS,
        scheduledAt,
        action: "cancel",
        now,
      }),
      { allowed: true, message: "" }
    );

    assert.equal(
      evaluatePatientAppointmentAction({
        settings: { ...DEFAULT_APPOINTMENT_SETTINGS, allowPatientCancellation: false },
        scheduledAt,
        action: "cancel",
        now,
      }).allowed,
      false
    );

    assert.equal(
      evaluatePatientAppointmentAction({
        settings: {
          ...DEFAULT_APPOINTMENT_SETTINGS,
          rescheduleCutoffMinutes: 180,
        },
        scheduledAt,
        action: "reschedule",
        now,
      }).allowed,
      false
    );

    assert.equal(
      evaluatePatientAppointmentAction({
        settings: {
          ...DEFAULT_APPOINTMENT_SETTINGS,
          rescheduleCutoffMinutes: 60,
        },
        scheduledAt,
        action: "reschedule",
        now,
      }).allowed,
      true
    );
  });

  it("returns safe defaults when no configuration has been saved", async () => {
    const settings = await getClinicRuntimeSettings();
    assert.equal(settings.operatingHours.configured, false);
    assert.equal(settings.appointmentSettings.bufferMinutes, 0);
    assert.equal(settings.appointmentSettings.allowPatientCancellation, true);
  });

  it("maps existing notification types to their categories", () => {
    assert.equal(
      getNotificationCategory(NOTIFICATION_TYPES.INVOICE_ISSUED),
      NOTIFICATION_CATEGORIES.BILLING
    );
    assert.equal(
      getNotificationCategory(NOTIFICATION_TYPES.APPOINTMENT_REMINDER),
      NOTIFICATION_CATEGORIES.APPOINTMENT_REMINDERS
    );
    assert.equal(
      getNotificationCategory(NOTIFICATION_TYPES.LOW_STOCK_ALERT),
      NOTIFICATION_CATEGORIES.PHARMACY
    );
    assert.equal(
      getNotificationCategory("unmapped-type"),
      NOTIFICATION_CATEGORIES.ADMINISTRATIVE
    );
    assert.equal(notificationCategoryDefaults.categories.length, 8);
  });

  it("only treats explicitly disabled departments as unavailable", () => {
    const config = {
      departments: {
        disabledClinicalDepartments: [DOCTOR_DEPARTMENTS[0]],
        disabledOperationalDepartments: [
          Object.values(COORDINATOR_DEPARTMENTS)[0],
        ],
      },
    };

    assert.equal(
      isClinicalDepartmentAvailable(config, DOCTOR_DEPARTMENTS[0]),
      false
    );
    assert.equal(
      isClinicalDepartmentAvailable(config, DOCTOR_DEPARTMENTS[1]),
      true
    );
    assert.equal(
      isOperationalDepartmentAvailable(
        config,
        Object.values(COORDINATOR_DEPARTMENTS)[0]
      ),
      false
    );
    assert.equal(
      isOperationalDepartmentAvailable(
        config,
        Object.values(COORDINATOR_DEPARTMENTS)[1]
      ),
      true
    );
    assert.equal(isClinicalDepartmentAvailable(config, null), true);
    assert.equal(isOperationalDepartmentAvailable(mergeWithDefaults(null), "reception"), true);
  });
});

describe("Clinic public profile and service serialization", () => {
  it("exposes only public profile and operating-hours fields", async () => {
    const result = await getPublicClinicProfile();

    assert.deepEqual(Object.keys(result).sort(), ["operatingHours", "profile"]);
    assert.equal(result.operatingHours.configured, false);
    assert.deepEqual(result.operatingHours.days, []);

    const forbidden = [
      "appointmentSettings",
      "notificationSettings",
      "departments",
      "updatedBy",
      "smtp",
      "password",
      "permissions",
    ];
    const serialized = JSON.stringify(result);
    for (const key of forbidden) {
      assert.equal(serialized.includes(key), false);
    }
  });

  it("serializes a lab service without leaking storage or credential fields", () => {
    const service = serializeClinicService({
      _id: "64c000000000000000000001",
      testCode: "CBC",
      testName: "Complete Blood Count",
      amount: 450,
      currency: "INR",
      active: true,
      effectiveFrom: new Date("2026-12-01T00:00:00.000Z"),
    });

    assert.equal(service.testCode, "CBC");
    assert.equal(service.amount, 450);
    assert.equal(service.currency, "INR");
    assert.equal(service.active, true);
    assert.equal("publicId" in service, false);
    assert.equal("password" in service, false);
  });
});
