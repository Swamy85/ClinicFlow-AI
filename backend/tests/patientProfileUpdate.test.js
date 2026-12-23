import test from "node:test";
import assert from "node:assert/strict";

import User from "../src/models/User.js";
import { USER_ROLES } from "../src/constants/roles.js";
import { updatePatientProfile } from "../src/services/patient.service.js";
import { patientProfileSchema } from "../src/validators/patient.validators.js";

const patientId = "64b000000000000000000001";

test("patient profile validation normalizes names and rejects invalid or unapproved fields", () => {
  assert.deepEqual(patientProfileSchema.parse({ fullName: "  Jamie   Example " }), {
    fullName: "Jamie Example",
  });
  for (const value of [" ", "A", "x".repeat(101)]) {
    assert.equal(patientProfileSchema.safeParse({ fullName: value }).success, false);
  }
  for (const key of ["email", "role", "patientId", "profilePhoto", "emergencyContact", "password"]) {
    assert.equal(patientProfileSchema.safeParse({ fullName: "Jamie Example", [key]: "malicious" }).success, false);
  }
  assert.equal(patientProfileSchema.safeParse({ fullName: "Jamie Example", dateOfBirth: "1990-02-28", bloodGroup: "O+" }).success, true);
  assert.equal(patientProfileSchema.safeParse({ fullName: "Jamie Example", dateOfBirth: "1990-02-30" }).success, false);
  assert.equal(patientProfileSchema.safeParse({ fullName: "Jamie Example", dateOfBirth: "2999-01-01" }).success, false);
  assert.equal(patientProfileSchema.safeParse({ fullName: "Jamie Example", bloodGroup: "X+" }).success, false);
});

test("profile update is patient scoped, sets only approved profile fields, and selects those fields", async () => {
  const originalFindOneAndUpdate = User.findOneAndUpdate;
  let receivedFilter;
  let receivedUpdate;
  let receivedOptions;
  let selectedFields;
  User.findOneAndUpdate = (filter, update, options) => {
    receivedFilter = filter;
    receivedUpdate = update;
    receivedOptions = options;
    return {
      select(fields) { selectedFields = fields; return this; },
      lean: async () => ({ fullName: "Jamie Example", dateOfBirth: new Date("1990-02-28T00:00:00.000Z"), bloodGroup: "O+", email: "not selected" }),
    };
  };

  try {
    assert.deepEqual(await updatePatientProfile(patientId, {
      fullName: "Jamie Example",
      dateOfBirth: new Date("1990-02-28T00:00:00.000Z"),
      bloodGroup: "O+",
    }), {
      fullName: "Jamie Example",
      dateOfBirth: "1990-02-28",
      bloodGroup: "O+",
    });
    assert.deepEqual(receivedFilter, { _id: patientId, role: USER_ROLES.PATIENT });
    assert.deepEqual(receivedUpdate, { $set: {
      fullName: "Jamie Example",
      dateOfBirth: new Date("1990-02-28T00:00:00.000Z"),
      bloodGroup: "O+",
    } });
    assert.deepEqual(receivedOptions, { new: true, runValidators: true });
    assert.equal(selectedFields, "fullName dateOfBirth bloodGroup");
  } finally {
    User.findOneAndUpdate = originalFindOneAndUpdate;
  }
});
