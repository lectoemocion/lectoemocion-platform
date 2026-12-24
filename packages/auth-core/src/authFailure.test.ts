import { describe, expect, it } from "vitest";
import {
  AUTH_FAILURE_BY_CODE,
  classifyAuthError,
  type AuthFailure
} from "./authFailure";

const EXPECTED: readonly (readonly [string, AuthFailure])[] = [
  ["auth/network-request-failed", "network"],
  ["auth/timeout", "network"],
  ["auth/popup-closed-by-user", "cancelled"],
  ["auth/cancelled-popup-request", "cancelled"],
  ["auth/user-cancelled", "cancelled"],
  ["auth/redirect-cancelled-by-user", "cancelled"],
  ["auth/credential-already-in-use", "credential-in-use"],
  ["auth/email-already-in-use", "credential-in-use"],
  ["auth/account-exists-with-different-credential", "credential-in-use"],
  ["auth/invalid-credential", "invalid-credentials"],
  ["auth/invalid-login-credentials", "invalid-credentials"],
  ["auth/wrong-password", "invalid-credentials"],
  ["auth/user-not-found", "invalid-credentials"],
  ["auth/invalid-email", "invalid-credentials"],
  ["auth/user-mismatch", "invalid-credentials"],
  ["auth/invalid-custom-token", "invalid-credentials"],
  ["auth/user-disabled", "blocked"],
  ["auth/too-many-requests", "blocked"]
];

describe("classifyAuthError", () => {
  it.each(EXPECTED)("reads %s as %s", (code, failure) => {
    expect(classifyAuthError({ code })).toBe(failure);
  });

  it("has no entry this test does not name", () => {
    expect([...AUTH_FAILURE_BY_CODE.keys()].sort()).toEqual(
      EXPECTED.map(([code]) => code).sort()
    );
  });

  it.each([
    "auth/something-new",
    "auth/weak-password",
    "auth/popup-blocked",
    "network",
    ""
  ])("reads the unlisted code %j as unknown", (code) => {
    expect(classifyAuthError({ code })).toBe("unknown");
  });

  it.each(["constructor", "__proto__", "toString", "hasOwnProperty"])(
    "does not find the inherited name %s in the table",
    (code) => {
      expect(classifyAuthError({ code })).toBe("unknown");
    }
  );

  it.each([
    ["undefined", undefined],
    ["null", null],
    ["a string", "auth/timeout"],
    ["a number", 7],
    ["an object with no code", {}],
    ["a plain error", new Error("boom")],
    ["a numeric code", { code: 404 }],
    ["a null code", { code: null }],
    ["an array code", { code: ["auth/timeout"] }]
  ])("reads %s as unknown rather than throwing", (_description, error) => {
    expect(classifyAuthError(error)).toBe("unknown");
  });

  it("gives back only the classification of an error carrying an email", () => {
    const error = Object.assign(new Error("adulto@example.test is taken"), {
      code: "auth/email-already-in-use",
      customData: { email: "adulto@example.test" }
    });

    expect(classifyAuthError(error)).toBe("credential-in-use");
  });
});
