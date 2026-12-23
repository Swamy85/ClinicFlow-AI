import { describe, it } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import app from "../src/app.js";
import User from "../src/models/User.js";
import { searchDoctors } from "../src/services/doctors.service.js";
import { USER_ROLES } from "../src/constants/roles.js";

describe("public doctor directory", () => {
  it("is public and rejects unsupported or invalid filters", async () => {
    const originalAggregate = User.aggregate;
    User.aggregate = async () => [{ doctors: [], totals: [] }];
    try {
      const list = await request(app).get("/api/v1/doctors");
      assert.equal(list.status, 200);
      assert.equal(list.body.success, true);
    } finally {
      User.aggregate = originalAggregate;
    }

    for (const query of ["?page=0", "?limit=25", "?acceptingAppointments=maybe", "?specialty=cardiology"]) {
      const response = await request(app).get(`/api/v1/doctors${query}`);
      assert.equal(response.status, 400, query);
      assert.equal(response.body.success, false);
    }
  });

  it("searches verified active doctors, applies only supported filters and returns safe fields", async () => {
    const originalAggregate = User.aggregate;
    let pipeline;
    User.aggregate = async (receivedPipeline) => {
      pipeline = receivedPipeline;
      return [{
        doctors: [{ _id: { toString: () => "0123456789abcdef01234567" }, fullName: "Dr. Ada Example", designation: null, acceptingAppointments: true, email: "private@example.test", password: "secret" }],
        totals: [{ total: 1 }],
      }];
    };

    try {
      const result = await searchDoctors({ search: "Ada.*", acceptingAppointments: true, page: 2, limit: 5 });
      const match = pipeline[0].$match;
      assert.equal(match.role, USER_ROLES.DOCTOR);
      assert.equal(match.status, "active");
      assert.equal(match.isEmailVerified, true);
      assert.deepEqual(match.fullName, { $regex: "Ada\\.\\*", $options: "i" });
      assert.deepEqual(pipeline.find((stage) => stage.$match?.["availability.isAcceptingAppointments"])?.$match, { "availability.isAcceptingAppointments": true });
      assert.equal(pipeline.at(-1).$facet.doctors[1].$skip, 5);
      assert.equal(pipeline.at(-1).$facet.doctors[2].$limit, 5);
      assert.deepEqual(result.pagination, { page: 2, limit: 5, total: 1, pages: 1 });
      assert.deepEqual(result.doctors, [{ id: "0123456789abcdef01234567", fullName: "Dr. Ada Example", designation: null, acceptingAppointments: true }]);
      assert.equal(JSON.stringify(result).includes("private@example.test"), false);
      assert.equal(JSON.stringify(result).includes("secret"), false);
    } finally {
      User.aggregate = originalAggregate;
    }
  });
});
