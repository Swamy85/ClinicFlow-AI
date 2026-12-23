
import test from "node:test";
import assert from "node:assert/strict";

import {
  hashPassword,
  comparePassword,
} from "../src/services/password.service.js";

test("Password hashing and comparison", async () => {
  const password = "MySecurePassword123!";

  const hash = await hashPassword(password);

  assert.notEqual(hash, password);

  assert.equal(
    await comparePassword(password, hash),
    true
  );

  assert.equal(
    await comparePassword("WrongPassword123!", hash),
    false
  );
});

test("Different hashes are generated for the same password", async () => {
  const password = "MySecurePassword123!";

  const hash1 = await hashPassword(password);
  const hash2 = await hashPassword(password);

  assert.notEqual(hash1, hash2);
});

test("Reject passwords exceeding bcrypt byte limit", async () => {
  const password = "a".repeat(73);

  await assert.rejects(
    () => hashPassword(password),
    /bcrypt input limit/
  );
});
