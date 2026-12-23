import { describe, it } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import app from "../src/app.js";
import User from "../src/models/User.js";

describe("email verification resend endpoint", () => {
  it("validates email input and returns the same generic result for unknown addresses", async () => {
    const invalid = await request(app)
      .post("/api/v1/auth/resend-verification")
      .send({ email: "not-an-email" });
    assert.equal(invalid.status, 400);

    const originalFindOne = User.findOne;
    User.findOne = () => ({ select: async () => null });
    try {
      const response = await request(app)
        .post("/api/v1/auth/resend-verification")
        .send({ email: "missing@example.test" });
      assert.equal(response.status, 200);
      assert.equal(response.body.success, true);
      assert.match(response.body.message, /If this email belongs to an unverified account/);
    } finally {
      User.findOne = originalFindOne;
    }
  });
});
