import test from "node:test";
import assert from "node:assert/strict";

import User from "../src/models/User.js";
import {
  clearPatientProfilePhoto,
  getPatientProfilePhoto,
  savePatientProfilePhoto,
  validateProfilePhotoFile,
} from "../src/services/patient.service.js";
import { USER_ROLES } from "../src/constants/roles.js";
import {
  deleteProfilePhoto,
  uploadProfilePhoto,
} from "../src/services/profilePhotoStorage.service.js";

const patientId = "64b000000000000000000001";
const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0x00]);
const currentPhoto = {
  provider: "cloudinary",
  publicId: `clinicflow/patient-profile/${patientId}/old-photo`,
  secureUrl: "https://res.cloudinary.com/private/signed.jpg",
  format: "jpg",
  version: 123,
};

const query = (value, callback = () => {}) => ({
  select(fields) { callback(fields); return this; },
  lean: async () => value,
});

test("profile photo validator accepts matching JPEG, PNG, and WebP signatures", () => {
  const png = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const webp = Buffer.from("RIFFxxxxWEBP", "ascii");
  assert.equal(validateProfilePhotoFile({ buffer: jpeg, mimetype: "image/jpeg" }).mimeType, "image/jpeg");
  assert.equal(validateProfilePhotoFile({ buffer: png, mimetype: "image/png" }).mimeType, "image/png");
  assert.equal(validateProfilePhotoFile({ buffer: webp, mimetype: "image/webp" }).mimeType, "image/webp");
});

test("profile photo validator rejects unsupported, mismatched, and oversized content", () => {
  assert.throws(() => validateProfilePhotoFile({ buffer: Buffer.from("<svg/>"), mimetype: "image/svg+xml" }), { statusCode: 400 });
  assert.throws(() => validateProfilePhotoFile({ buffer: jpeg, mimetype: "image/png" }), { statusCode: 400 });
  assert.throws(() => validateProfilePhotoFile({ buffer: Buffer.alloc(5 * 1024 * 1024 + 1), mimetype: "image/jpeg" }), { statusCode: 413 });
});

test("photo lookup is scoped to the signed-in patient and returns only an approved URL", async () => {
  const originalFindOne = User.findOne;
  let filter;
  User.findOne = (received) => {
    filter = received;
    return query({ profilePhoto: { ...currentPhoto, secret: "private" } });
  };
  try {
    assert.deepEqual(await getPatientProfilePhoto(patientId), { url: currentPhoto.secureUrl });
    assert.deepEqual(filter, { _id: patientId, role: USER_ROLES.PATIENT });
  } finally {
    User.findOne = originalFindOne;
  }
});

test("replacing uploads first, updates only this patient, then cleans up the prior asset", async () => {
  const originalFindOne = User.findOne;
  const originalUpdate = User.findOneAndUpdate;
  const actions = [];
  const nextPhoto = { ...currentPhoto, publicId: `clinicflow/patient-profile/${patientId}/new-photo`, secureUrl: "https://res.cloudinary.com/private/new.jpg" };
  User.findOne = (filter) => {
    assert.deepEqual(filter, { _id: patientId, role: USER_ROLES.PATIENT });
    return query({ profilePhoto: currentPhoto });
  };
  User.findOneAndUpdate = (filter, update, options) => {
    assert.deepEqual(filter, { _id: patientId, role: USER_ROLES.PATIENT });
    assert.deepEqual(update, { $set: { profilePhoto: nextPhoto } });
    assert.deepEqual(options, { new: true, runValidators: true });
    actions.push("database update");
    return query({ profilePhoto: nextPhoto });
  };
  const storage = {
    uploadProfilePhoto: async () => { actions.push("upload"); return nextPhoto; },
    deleteProfilePhoto: async ({ publicId, patientId: ownerId }) => { actions.push(`delete ${ownerId} ${publicId}`); },
  };
  try {
    assert.deepEqual(await savePatientProfilePhoto(patientId, { buffer: jpeg, mimetype: "image/jpeg" }, storage), { url: nextPhoto.secureUrl });
    assert.equal(actions[0], "upload");
    assert.equal(actions[1], "database update");
    assert.equal(actions[2], `delete ${patientId} ${currentPhoto.publicId}`);
  } finally {
    User.findOne = originalFindOne;
    User.findOneAndUpdate = originalUpdate;
  }
});

test("database failure after upload attempts to clean up only the newly uploaded object", async () => {
  const originalFindOne = User.findOne;
  const originalUpdate = User.findOneAndUpdate;
  const cleaned = [];
  const nextPhoto = { ...currentPhoto, publicId: `clinicflow/patient-profile/${patientId}/failed-save` };
  User.findOne = () => query({ profilePhoto: currentPhoto });
  User.findOneAndUpdate = () => ({ select() { return this; }, lean: async () => { throw new Error("database unavailable"); } });
  try {
    await assert.rejects(savePatientProfilePhoto(patientId, { buffer: jpeg, mimetype: "image/jpeg" }, {
      uploadProfilePhoto: async () => nextPhoto,
      deleteProfilePhoto: async ({ publicId, patientId: ownerId }) => cleaned.push({ publicId, patientId: ownerId }),
    }), /database unavailable/);
    assert.deepEqual(cleaned, [{ publicId: nextPhoto.publicId, patientId }]);
  } finally {
    User.findOne = originalFindOne;
    User.findOneAndUpdate = originalUpdate;
  }
});

test("removal clears this patient's reference before deleting its storage object", async () => {
  const originalFindOne = User.findOne;
  const originalUpdate = User.findOneAndUpdate;
  const actions = [];
  User.findOne = (filter) => {
    assert.deepEqual(filter, { _id: patientId, role: USER_ROLES.PATIENT });
    return query({ profilePhoto: currentPhoto });
  };
  User.findOneAndUpdate = (filter, update) => {
    assert.deepEqual(filter, { _id: patientId, role: USER_ROLES.PATIENT });
    assert.deepEqual(update, { $unset: { profilePhoto: 1 } });
    actions.push("database clear");
    return query({});
  };
  try {
    assert.equal(await clearPatientProfilePhoto(patientId, {
      uploadProfilePhoto: async () => {},
      deleteProfilePhoto: async ({ publicId, patientId: ownerId }) => actions.push(`delete ${ownerId} ${publicId}`),
    }), null);
    assert.deepEqual(actions, ["database clear", `delete ${patientId} ${currentPhoto.publicId}`]);
  } finally {
    User.findOne = originalFindOne;
    User.findOneAndUpdate = originalUpdate;
  }
});

test("existing users without a profile photo remain valid", async () => {
  const patient = new User({ fullName: "Patient Example", email: "legacy-photo@example.test", password: "hashed-password" });
  await patient.validate();
  assert.equal(patient.profilePhoto, undefined);
});

test("storage deletion refuses a provider object under another patient's prefix", async () => {
  await assert.doesNotReject(deleteProfilePhoto({
    patientId,
    publicId: "clinicflow/patient-profile/64b000000000000000000002/their-photo",
  }));
});

test("Cloudinary rejection exposes a sanitized provider diagnostic without credentials", async () => {
  const previous = {
    cloudName: process.env.CLOUDINARY_CLOUD_NAME,
    apiKey: process.env.CLOUDINARY_API_KEY,
    apiSecret: process.env.CLOUDINARY_API_SECRET,
    fetch: globalThis.fetch,
  };
  process.env.CLOUDINARY_CLOUD_NAME = "test-cloud";
  process.env.CLOUDINARY_API_KEY = "123456789";
  process.env.CLOUDINARY_API_SECRET = "test-secret-value";
  globalThis.fetch = async () => ({
    ok: false,
    status: 401,
    json: async () => ({ error: { message: "Invalid API key 123456789 and test-secret-value" } }),
  });
  try {
    await assert.rejects(
      uploadProfilePhoto({ buffer: jpeg, mimeType: "image/jpeg", patientId }),
      (error) => {
        assert.equal(error.providerStatus, 401);
        assert.match(error.providerMessage, /Invalid API key/);
        assert.equal(error.providerMessage.includes("123456789"), false);
        assert.equal(error.providerMessage.includes("test-secret-value"), false);
        return true;
      }
    );
  } finally {
    if (previous.cloudName === undefined) delete process.env.CLOUDINARY_CLOUD_NAME;
    else process.env.CLOUDINARY_CLOUD_NAME = previous.cloudName;
    if (previous.apiKey === undefined) delete process.env.CLOUDINARY_API_KEY;
    else process.env.CLOUDINARY_API_KEY = previous.apiKey;
    if (previous.apiSecret === undefined) delete process.env.CLOUDINARY_API_SECRET;
    else process.env.CLOUDINARY_API_SECRET = previous.apiSecret;
    globalThis.fetch = previous.fetch;
  }
});
