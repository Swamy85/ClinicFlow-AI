import test from "node:test";
import assert from "node:assert/strict";

import User from "../src/models/User.js";
import {
  clearPatientEmergencyContact,
  getPatientEmergencyContact,
  savePatientEmergencyContact,
} from "../src/services/patient.service.js";
import { emergencyContactSchema } from "../src/validators/patient.validators.js";
import { USER_ROLES } from "../src/constants/roles.js";

const patientId = "64b000000000000000000001";
const contact = {
  name: "Jamie Example",
  relationship: "Sibling",
  phone: "+1 (555) 123-4567",
};

test("emergency contact validation normalizes values and rejects partial or malformed input", () => {
  assert.deepEqual(
    emergencyContactSchema.parse({
      name: "  Jamie   Example ",
      relationship: "  Close   friend ",
      phone: " +44 20 1234 5678 ",
    }),
    {
      name: "Jamie Example",
      relationship: "Close friend",
      phone: "+44 20 1234 5678",
    }
  );

  assert.equal(emergencyContactSchema.safeParse({ ...contact, patientId }).success, false);
  assert.equal(emergencyContactSchema.safeParse({ ...contact, name: "   " }).success, false);
  assert.equal(emergencyContactSchema.safeParse({ ...contact, relationship: " " }).success, false);
  assert.equal(emergencyContactSchema.safeParse({ ...contact, phone: "call me" }).success, false);
  assert.equal(emergencyContactSchema.safeParse({ ...contact, phone: "1234" }).success, false);
  assert.equal(
    emergencyContactSchema.safeParse({ ...contact, name: "x".repeat(101) }).success,
    false
  );
});

test("legacy patient documents remain valid without emergency contact", async () => {
  const patient = new User({
    fullName: "Patient Example",
    email: "patient@example.test",
    password: "hashed-password",
  });

  await patient.validate();
  assert.equal(patient.emergencyContact, undefined);
});

test("retrieval is scoped to the authenticated patient and serializes only approved contact fields", async () => {
  const originalFindOne = User.findOne;
  let receivedFilter;
  let selectedFields;
  const record = {
    emergencyContact: { ...contact, privateNote: "never return" },
    password: "not selected",
    email: "patient@example.test",
  };
  User.findOne = (filter) => {
    receivedFilter = filter;
    return {
      select(fields) {
        selectedFields = fields;
        return this;
      },
      lean: async () => record,
    };
  };

  try {
    const result = await getPatientEmergencyContact(patientId);
    assert.deepEqual(receivedFilter, { _id: patientId, role: USER_ROLES.PATIENT });
    assert.equal(selectedFields, "emergencyContact");
    assert.deepEqual(result, contact);
    assert.equal(JSON.stringify(result).includes("privateNote"), false);
    assert.equal(JSON.stringify(result).includes("patient@example.test"), false);
  } finally {
    User.findOne = originalFindOne;
  }
});

test("retrieval returns null when an existing patient has no emergency contact", async () => {
  const originalFindOne = User.findOne;
  User.findOne = () => ({
    select() { return this; },
    lean: async () => ({}),
  });

  try {
    assert.equal(await getPatientEmergencyContact(patientId), null);
  } finally {
    User.findOne = originalFindOne;
  }
});

test("saving changes only emergencyContact for the authenticated patient", async () => {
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
      select(fields) {
        selectedFields = fields;
        return this;
      },
      lean: async () => ({ emergencyContact: contact }),
    };
  };

  try {
    assert.deepEqual(await savePatientEmergencyContact(patientId, contact), contact);
    assert.deepEqual(receivedFilter, { _id: patientId, role: USER_ROLES.PATIENT });
    assert.deepEqual(receivedUpdate, { $set: { emergencyContact: contact } });
    assert.deepEqual(receivedOptions, { new: true, runValidators: true });
    assert.equal(selectedFields, "emergencyContact");
  } finally {
    User.findOneAndUpdate = originalFindOneAndUpdate;
  }
});

test("clearing removes only the authenticated patient's emergency contact", async () => {
  const originalFindOneAndUpdate = User.findOneAndUpdate;
  let receivedFilter;
  let receivedUpdate;
  User.findOneAndUpdate = (filter, update) => {
    receivedFilter = filter;
    receivedUpdate = update;
    return {
      select() { return this; },
      lean: async () => ({ emergencyContact: undefined }),
    };
  };

  try {
    assert.equal(await clearPatientEmergencyContact(patientId), null);
    assert.deepEqual(receivedFilter, { _id: patientId, role: USER_ROLES.PATIENT });
    assert.deepEqual(receivedUpdate, { $unset: { emergencyContact: 1 } });
  } finally {
    User.findOneAndUpdate = originalFindOneAndUpdate;
  }
});
