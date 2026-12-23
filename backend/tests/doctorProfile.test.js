import { describe, it } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import mongoose from "mongoose";

import app from "../src/app.js";
import Session from "../src/models/Session.js";
import User from "../src/models/User.js";
import DoctorAvailability from "../src/models/DoctorAvailability.js";
import { AUTH_CONFIG } from "../src/config/auth.js";
import { ACCOUNT_STATUS, USER_ROLES } from "../src/constants/roles.js";
import {
  consultationFeesSchema,
  experienceSchema,
  qualificationsSchema,
  specialtiesSchema,
  updateDoctorProfileSchema,
} from "../src/validators/doctorProfile.validators.js";
import {
  calculateTotalExperienceYears,
  serializeDoctorProfile,
  updateDoctorProfile,
} from "../src/services/doctorProfile.service.js";
import { getCurrentAvailability } from "../src/services/doctorAvailability.service.js";

const doctorId = "0123456789abcdef01234567";
const qualificationId = "0123456789abcdef01234568";
const experienceId = "0123456789abcdef01234569";
const sessionCookie = `${AUTH_CONFIG.cookie.name}=${"f".repeat(64)}`;

const withSession = async ({ role = USER_ROLES.DOCTOR } = {}, callback) => {
  const originalSessionFindOne = Session.findOne;

  Session.findOne = () => ({
    populate: async () => ({
      _id: "test-session",
      expiresAt: new Date(Date.now() + 60_000),
      userId: {
        _id: new mongoose.Types.ObjectId(doctorId),
        fullName: "Dr Ada Example",
        email: "doctor@example.test",
        role,
        status: ACCOUNT_STATUS.ACTIVE,
        isEmailVerified: true,
      },
    }),
  });

  try {
    await callback();
  } finally {
    Session.findOne = originalSessionFindOne;
  }
};

const withUserStore = async ({ existing = null, saved = null }, callback) => {
  const originalFindOne = User.findOne;
  const originalFindOneAndUpdate = User.findOneAndUpdate;
  const calls = { findOneFilters: [], update: null, filter: null, options: null };

  User.findOne = (filter) => {
    calls.findOneFilters.push(filter);
    return {
      select: () => ({
        lean: async () => existing,
      }),
    };
  };

  User.findOneAndUpdate = (filter, update, options) => {
    calls.filter = filter;
    calls.update = update;
    calls.options = options;
    return {
      select: () => ({
        lean: async () => saved,
      }),
    };
  };

  try {
    await callback(calls);
  } finally {
    User.findOne = originalFindOne;
    User.findOneAndUpdate = originalFindOneAndUpdate;
  }
};

const baseQualification = {
  degree: "MBBS",
  institution: "Example Medical College",
  year: 2010,
  description: "",
};

const baseExperience = {
  institution: "City Hospital",
  position: "Resident",
  startYear: 2012,
  endYear: 2015,
  isCurrent: false,
  description: "",
};

describe("doctor profile validation", () => {
  it("normalizes text and accepts a single partial professional section", () => {
    const parsed = updateDoctorProfileSchema.parse({
      fullName: "  Dr   Ada   Example ",
      professional: { designation: "  Senior   Consultant " },
    });

    assert.equal(parsed.fullName, "Dr Ada Example");
    assert.equal(parsed.professional.designation, "Senior Consultant");
    assert.equal(parsed.professional.biography, undefined);
    assert.equal(parsed.professional.department, undefined);
  });

  it("rejects empty updates, unknown fields, and identity or account fields", () => {
    assert.equal(updateDoctorProfileSchema.safeParse({}).success, false);
    assert.equal(
      updateDoctorProfileSchema.safeParse({ professional: {} }).success,
      true,
      "the service rejects section objects that contain no fields"
    );

    for (const key of [
      "email",
      "role",
      "status",
      "password",
      "doctorProfile",
      "isEmailVerified",
      "profilePhoto",
    ]) {
      assert.equal(
        updateDoctorProfileSchema.safeParse({
          fullName: "Dr Ada Example",
          [key]: "not-allowed",
        }).success,
        false,
        `${key} must not be accepted`
      );
    }

    assert.equal(
      updateDoctorProfileSchema.safeParse({
        fullName: "A",
      }).success,
      false
    );
  });

  it("validates qualifications, duplicate entries, years, and identifiers", () => {
    assert.equal(qualificationsSchema.safeParse([baseQualification]).success, true);
    assert.equal(
      qualificationsSchema.safeParse([
        { ...baseQualification, id: qualificationId },
      ]).success,
      true
    );
    assert.equal(
      qualificationsSchema.safeParse([
        baseQualification,
        { ...baseQualification, degree: "  mbbs  " },
      ]).success,
      false,
      "duplicates are compared after normalization"
    );
    assert.equal(
      qualificationsSchema.safeParse([
        { ...baseQualification, id: qualificationId },
        { ...baseQualification, degree: "MD", id: qualificationId },
      ]).success,
      false,
      "duplicate identifiers are rejected"
    );
    assert.equal(
      qualificationsSchema.safeParse([
        { ...baseQualification, year: new Date().getFullYear() + 1 },
      ]).success,
      false
    );
    assert.equal(
      qualificationsSchema.safeParse([
        { ...baseQualification, institution: "  " },
      ]).success,
      false
    );
  });

  it("enforces experience current-position and ordering rules", () => {
    assert.equal(experienceSchema.safeParse([baseExperience]).success, true);
    assert.equal(
      experienceSchema.safeParse([
        { ...baseExperience, id: experienceId, isCurrent: true, endYear: null },
      ]).success,
      true
    );
    assert.equal(
      experienceSchema.safeParse([
        { ...baseExperience, isCurrent: true, endYear: 2020 },
      ]).success,
      false
    );
    assert.equal(
      experienceSchema.safeParse([
        { ...baseExperience, startYear: 2020, endYear: 2010 },
      ]).success,
      false
    );
    assert.equal(
      experienceSchema.safeParse([
        { ...baseExperience, endYear: null, isCurrent: false },
      ]).success,
      false
    );
    assert.equal(
      experienceSchema.safeParse([
        baseExperience,
        { ...baseExperience, institution: "  city   hospital " },
      ]).success,
      false
    );
  });

  it("enforces the primary specialty and duplicate rules", () => {
    assert.equal(
      specialtiesSchema.safeParse({
        primary: "Cardiology",
        additional: ["Neurology"],
      }).success,
      true
    );
    assert.equal(
      specialtiesSchema.safeParse({
        primary: null,
        additional: ["Neurology"],
      }).success,
      false
    );
    assert.equal(
      specialtiesSchema.safeParse({
        primary: "Cardiology",
        additional: ["Cardiology"],
      }).success,
      false
    );
    assert.equal(
      specialtiesSchema.safeParse({
        primary: "Cardiology",
        additional: ["Neurology", "Neurology"],
      }).success,
      false
    );
    assert.equal(
      specialtiesSchema.safeParse({
        primary: "Unlisted Specialty",
        additional: [],
      }).success,
      false
    );
  });

  it("allows zero fees and unconfigured fees but rejects negative and over-precise amounts", () => {
    assert.equal(
      consultationFeesSchema.safeParse([
        { type: "in_person", amount: 0 },
        { type: "video", amount: null },
      ]).success,
      true
    );
    assert.equal(
      consultationFeesSchema.safeParse([
        { type: "in_person", amount: -1 },
      ]).success,
      false
    );
    assert.equal(
      consultationFeesSchema.safeParse([
        { type: "in_person", amount: 10.001 },
      ]).success,
      false
    );
    assert.equal(
      consultationFeesSchema.safeParse([
        { type: "in_person", amount: 10 },
        { type: "in_person", amount: 20 },
      ]).success,
      false
    );
    assert.equal(
      consultationFeesSchema.safeParse([
        { type: "home_visit", amount: 10 },
      ]).success,
      false
    );
  });
});

describe("doctor profile experience summary", () => {
  it("counts overlapping calendar years only once", () => {
    assert.equal(
      calculateTotalExperienceYears(
        [
          { startYear: 2018, endYear: 2020, isCurrent: false },
          { startYear: 2019, endYear: 2021, isCurrent: false },
        ],
        2026
      ),
      4
    );
  });

  it("extends current positions to the current year and ignores future entries", () => {
    assert.equal(
      calculateTotalExperienceYears(
        [{ startYear: 2024, endYear: null, isCurrent: true }],
        2026
      ),
      3
    );
    assert.equal(
      calculateTotalExperienceYears(
        [{ startYear: 2030, endYear: 2031, isCurrent: false }],
        2026
      ),
      null
    );
    assert.equal(calculateTotalExperienceYears([], 2026), null);
  });
});

describe("doctor profile serialization", () => {
  it("distinguishes unconfigured fees from zero and omits account secrets", () => {
    const serialized = serializeDoctorProfile({
      _id: new mongoose.Types.ObjectId(doctorId),
      fullName: "Dr Ada Example",
      email: "doctor@example.test",
      password: "should-not-appear",
      role: USER_ROLES.DOCTOR,
      doctorProfile: {
        designation: "Consultant",
        qualifications: [],
        specialties: { primary: null, additional: [] },
        experience: [],
        consultationFees: [
          { type: "video", amount: 0, currency: "INR" },
        ],
      },
    });

    const inPerson = serialized.consultationFees.find(
      (fee) => fee.type === "in_person"
    );
    const video = serialized.consultationFees.find(
      (fee) => fee.type === "video"
    );

    assert.equal(inPerson.amount, null);
    assert.equal(inPerson.configured, false);
    assert.equal(video.amount, 0);
    assert.equal(video.configured, true);
    assert.equal(serialized.experienceSummary.totalYears, null);
    assert.equal("password" in serialized, false);
    assert.equal("role" in serialized, false);
    assert.equal(JSON.stringify(serialized).includes("should-not-appear"), false);
  });
});

describe("doctor profile service updates", () => {
  it("scopes updates to the authenticated doctor and preserves unsent sections", async () => {
    const existing = {
      doctorProfile: {
        designation: "Old designation",
        qualifications: [],
        experience: [],
        consultationFees: [
          { type: "in_person", amount: 500, currency: "INR" },
        ],
      },
    };
    const saved = {
      _id: new mongoose.Types.ObjectId(doctorId),
      fullName: "Dr Ada Example",
      email: "doctor@example.test",
      doctorProfile: {
        designation: "Head of Cardiology",
        biography: "Fifteen years of clinical practice.",
        qualifications: [],
        specialties: { primary: null, additional: [] },
        experience: [],
        consultationFees: [
          { type: "in_person", amount: 500, currency: "INR" },
          { type: "video", amount: 0, currency: "INR" },
        ],
      },
    };

    await withUserStore({ existing, saved }, async (calls) => {
      const profile = await updateDoctorProfile(doctorId, {
        fullName: "Dr Ada Example",
        professional: {
          designation: "Head of Cardiology",
          biography: "Fifteen years of clinical practice.",
        },
        consultationFees: [{ type: "video", amount: 0, currency: "INR" }],
      });

      assert.deepEqual(calls.filter, {
        _id: doctorId,
        role: USER_ROLES.DOCTOR,
      });
      assert.deepEqual(calls.update.$set, {
        fullName: "Dr Ada Example",
        "doctorProfile.designation": "Head of Cardiology",
        "doctorProfile.biography": "Fifteen years of clinical practice.",
        "doctorProfile.consultationFees": [
          { type: "in_person", amount: 500, currency: "INR" },
          { type: "video", amount: 0, currency: "INR" },
        ],
      });
      assert.equal(
        Object.hasOwn(calls.update.$set, "doctorProfile.qualifications"),
        false
      );
      assert.equal(
        Object.hasOwn(calls.update.$set, "doctorProfile.experience"),
        false
      );
      assert.deepEqual(calls.options, { new: true, runValidators: true });
      assert.equal(profile.fullName, "Dr Ada Example");
      assert.equal(profile.consultationFees.length, 2);
    });
  });

  it("persists an explicit null fee while leaving other fee types untouched", async () => {
    const existing = {
      doctorProfile: {
        consultationFees: [
          { type: "in_person", amount: 700, currency: "INR" },
          { type: "video", amount: 400, currency: "INR" },
        ],
      },
    };

    await withUserStore({ existing, saved: existing }, async (calls) => {
      await updateDoctorProfile(doctorId, {
        consultationFees: [{ type: "in_person", amount: null }],
      });

      assert.deepEqual(calls.update.$set["doctorProfile.consultationFees"], [
        { type: "in_person", amount: null, currency: "INR" },
        { type: "video", amount: 400, currency: "INR" },
      ]);
    });
  });

  it("rejects empty service updates and non-doctor accounts", async () => {
    await assert.rejects(() => updateDoctorProfile(doctorId, {}), {
      statusCode: 400,
    });

    await withUserStore({ existing: null }, async () => {
      await assert.rejects(
        () => updateDoctorProfile(doctorId, { fullName: "Dr Ada Example" }),
        { statusCode: 404 }
      );
    });
  });
});

describe("doctor profile routes", () => {
  it("requires authentication and the doctor role", async () => {
    const unauthenticatedGet = await request(app).get("/api/v1/doctor/profile");
    const unauthenticatedPatch = await request(app)
      .patch("/api/v1/doctor/profile")
      .send({ fullName: "Dr Ada Example" });
    assert.equal(unauthenticatedGet.status, 401);
    assert.equal(unauthenticatedPatch.status, 401);

    for (const role of [USER_ROLES.PATIENT, USER_ROLES.ADMIN]) {
      await withSession({ role }, async () => {
        const getResponse = await request(app)
          .get("/api/v1/doctor/profile")
          .set("Cookie", sessionCookie);
        const patchResponse = await request(app)
          .patch("/api/v1/doctor/profile")
          .set("Cookie", sessionCookie)
          .send({ fullName: "Dr Ada Example" });
        assert.equal(getResponse.status, 403);
        assert.equal(patchResponse.status, 403);
      });
    }
  });

  it("returns only the authenticated doctor's safe profile fields", async () => {
    const existing = {
      _id: new mongoose.Types.ObjectId(doctorId),
      fullName: "Dr Ada Example",
      email: "doctor@example.test",
      password: "should-not-appear",
      role: USER_ROLES.DOCTOR,
      doctorProfile: {
        designation: "Consultant",
        qualifications: [{ ...baseQualification }],
        specialties: { primary: "Cardiology", additional: [] },
        experience: [{ ...baseExperience }],
        consultationFees: [],
      },
    };

    await withSession({}, async () => {
      await withUserStore({ existing }, async (calls) => {
        const response = await request(app)
          .get("/api/v1/doctor/profile")
          .set("Cookie", sessionCookie);

        assert.equal(response.status, 200);
        assert.deepEqual(calls.findOneFilters[0], {
          _id: doctorId,
          role: USER_ROLES.DOCTOR,
        });
        assert.equal(response.body.data.profile.fullName, "Dr Ada Example");
        assert.equal(
          response.body.data.profile.professional.designation,
          "Consultant"
        );
        assert.equal(
          response.body.data.profile.qualifications[0].degree,
          "MBBS"
        );
        assert.equal("password" in response.body.data.profile, false);
        assert.equal("role" in response.body.data.profile, false);
        assert.equal(
          JSON.stringify(response.body).includes("should-not-appear"),
          false
        );
      });
    });
  });

  it("rejects unsafe fields before any profile lookup or write", async () => {
    await withSession({}, async () => {
      await withUserStore({ existing: null, saved: null }, async (calls) => {
        for (const payload of [
          { fullName: "Dr Ada Example", role: USER_ROLES.ADMIN },
          { fullName: "Dr Ada Example", email: "attacker@example.test" },
          { fullName: "Dr Ada Example", password: "new-password" },
          { fullName: "Dr Ada Example", doctorProfile: {} },
          { fullName: "A" },
        ]) {
          const response = await request(app)
            .patch("/api/v1/doctor/profile")
            .set("Cookie", sessionCookie)
            .send(payload);
          assert.equal(response.status, 400);
        }

        assert.equal(calls.findOneFilters.length, 0);
        assert.equal(calls.update, null);
      });
    });
  });

  it("updates only the supplied section for the authenticated doctor", async () => {
    const existing = {
      doctorProfile: {
        designation: "Consultant",
        biography: "Existing biography",
        qualifications: [],
        experience: [],
        consultationFees: [],
      },
    };
    const saved = {
      _id: new mongoose.Types.ObjectId(doctorId),
      fullName: "Dr Ada Example",
      email: "doctor@example.test",
      doctorProfile: {
        designation: "Senior Consultant",
        biography: "Existing biography",
        qualifications: [],
        specialties: { primary: null, additional: [] },
        experience: [],
        consultationFees: [],
      },
    };

    await withSession({}, async () => {
      await withUserStore({ existing, saved }, async (calls) => {
        const response = await request(app)
          .patch("/api/v1/doctor/profile")
          .set("Cookie", sessionCookie)
          .send({ professional: { designation: "Senior Consultant" } });

        assert.equal(response.status, 200);
        assert.deepEqual(calls.filter, {
          _id: doctorId,
          role: USER_ROLES.DOCTOR,
        });
        assert.deepEqual(calls.update.$set, {
          "doctorProfile.designation": "Senior Consultant",
        });
        assert.equal(
          response.body.data.profile.professional.designation,
          "Senior Consultant"
        );
        assert.equal(
          response.body.data.profile.professional.biography,
          "Existing biography"
        );
      });
    });
  });
});

describe("live doctor availability", () => {
  const mondaySchedule = {
    timezone: "Asia/Kolkata",
    isAcceptingAppointments: true,
    weeklySchedule: [
      {
        dayOfWeek: 1,
        isAvailable: true,
        workingHours: [{ startTime: "09:00", endTime: "17:00" }],
        breaks: [{ startTime: "12:00", endTime: "13:00" }],
      },
    ],
    dateOverrides: [],
  };

  it("reports an unconfigured schedule separately from appointment acceptance", () => {
    const current = getCurrentAvailability(null);

    assert.equal(current.isConfigured, false);
    assert.equal(current.hasSchedule, false);
    assert.equal(current.isAcceptingAppointments, false);
    assert.equal(current.status, "not_configured");
    assert.equal(current.isWithinWorkingHours, false);
  });

  it("derives working, break, and outside-hours states from the doctor timezone", () => {
    const working = getCurrentAvailability(
      mondaySchedule,
      new Date("2026-01-05T04:30:00.000Z")
    );
    assert.equal(working.localDate, "2026-01-05");
    assert.equal(working.localTime, "10:00");
    assert.equal(working.status, "available");
    assert.equal(working.hasSchedule, true);
    assert.equal(working.isWithinWorkingHours, true);
    assert.equal(working.isOnBreak, false);
    assert.equal(working.isAcceptingAppointments, true);

    const onBreak = getCurrentAvailability(
      mondaySchedule,
      new Date("2026-01-05T06:30:00.000Z")
    );
    assert.equal(onBreak.status, "on_break");
    assert.equal(onBreak.isWithinWorkingHours, true);
    assert.equal(onBreak.isOnBreak, true);

    const outside = getCurrentAvailability(
      mondaySchedule,
      new Date("2026-01-05T02:00:00.000Z")
    );
    assert.equal(outside.status, "outside_working_hours");
    assert.equal(outside.isWithinWorkingHours, false);
  });

  it("keeps appointment acceptance independent from the live working state", () => {
    const current = getCurrentAvailability(
      { ...mondaySchedule, isAcceptingAppointments: false },
      new Date("2026-01-05T04:30:00.000Z")
    );

    assert.equal(current.status, "available");
    assert.equal(current.isAcceptingAppointments, false);
  });

  it("respects date overrides and unscheduled days", () => {
    const unscheduled = getCurrentAvailability(
      mondaySchedule,
      new Date("2026-01-06T04:30:00.000Z")
    );
    assert.equal(unscheduled.status, "not_scheduled");
    assert.equal(unscheduled.source, "weekly_schedule");

    const overridden = getCurrentAvailability(
      {
        ...mondaySchedule,
        dateOverrides: [
          {
            date: "2026-01-05",
            isAvailable: false,
            workingHours: [],
            breaks: [],
          },
        ],
      },
      new Date("2026-01-05T04:30:00.000Z")
    );
    assert.equal(overridden.status, "not_scheduled");
    assert.equal(overridden.source, "date_override");
  });
});

describe("doctor availability status routes", () => {
  it("returns the derived live state with the schedule and rejects non-doctors", async () => {
    const originalFindOne = DoctorAvailability.findOne;

    DoctorAvailability.findOne = () => ({
      lean: async () => ({
        timezone: "Asia/Kolkata",
        isAcceptingAppointments: false,
        weeklySchedule: [],
        dateOverrides: [],
      }),
    });

    try {
      await withSession({}, async () => {
        const response = await request(app)
          .get("/api/v1/doctor/availability")
          .set("Cookie", sessionCookie);
        assert.equal(response.status, 200);
        assert.equal(
          response.body.data.currentAvailability.isAcceptingAppointments,
          false
        );
        assert.equal(
          response.body.data.currentAvailability.status,
          "not_scheduled"
        );
        assert.equal(
          response.body.data.currentAvailability.hasSchedule,
          false
        );
      });

      for (const role of [USER_ROLES.PATIENT, USER_ROLES.ADMIN]) {
        await withSession({ role }, async () => {
          const response = await request(app)
            .get("/api/v1/doctor/availability")
            .set("Cookie", sessionCookie);
          assert.equal(response.status, 403);
        });
      }
    } finally {
      DoctorAvailability.findOne = originalFindOne;
    }
  });

  it("updates only the acceptance flag for the authenticated doctor", async () => {
    const originalFindOneAndUpdate = DoctorAvailability.findOneAndUpdate;
    const calls = {};

    DoctorAvailability.findOneAndUpdate = (filter, update, options) => {
      calls.filter = filter;
      calls.update = update;
      calls.options = options;
      return {
        timezone: "Asia/Kolkata",
        isAcceptingAppointments: false,
        weeklySchedule: [],
        dateOverrides: [],
      };
    };

    try {
      await withSession({}, async () => {
        const response = await request(app)
          .patch("/api/v1/doctor/availability/status")
          .set("Cookie", sessionCookie)
          .send({ isAcceptingAppointments: false });

        assert.equal(response.status, 200);
        assert.deepEqual(calls.filter, { doctorId });
        assert.deepEqual(calls.update, {
          $set: { isAcceptingAppointments: false },
          $setOnInsert: { doctorId },
        });
        assert.deepEqual(calls.options, {
          new: true,
          upsert: true,
          runValidators: true,
          setDefaultsOnInsert: true,
        });
        assert.equal(
          response.body.data.currentAvailability.isAcceptingAppointments,
          false
        );
      });
    } finally {
      DoctorAvailability.findOneAndUpdate = originalFindOneAndUpdate;
    }
  });

  it("rejects invalid status payloads and non-doctor callers before writing", async () => {
    const originalFindOneAndUpdate = DoctorAvailability.findOneAndUpdate;
    let writeCalled = false;

    DoctorAvailability.findOneAndUpdate = () => {
      writeCalled = true;
    };

    try {
      await withSession({}, async () => {
        for (const payload of [
          {},
          { isAcceptingAppointments: "yes" },
          { isAcceptingAppointments: false, timezone: "UTC" },
        ]) {
          const response = await request(app)
            .patch("/api/v1/doctor/availability/status")
            .set("Cookie", sessionCookie)
            .send(payload);
          assert.equal(response.status, 400);
        }
        assert.equal(writeCalled, false);
      });

      await withSession({ role: USER_ROLES.PATIENT }, async () => {
        const response = await request(app)
          .patch("/api/v1/doctor/availability/status")
          .set("Cookie", sessionCookie)
          .send({ isAcceptingAppointments: false });
        assert.equal(response.status, 403);
      });
      assert.equal(writeCalled, false);
    } finally {
      DoctorAvailability.findOneAndUpdate = originalFindOneAndUpdate;
    }
  });
});
