/** Every way signing in or out can fail, as something an adult can act on. */
export type AuthFailure =
  | "network"
  | "cancelled"
  | "credential-in-use"
  | "invalid-credentials"
  | "blocked"
  | "unknown";

/**
 * The provider codes this product tells apart. A code missing from here is
 * `unknown`; it is never an error to meet one.
 *
 * A `Map` rather than an object, so a code named like something every object
 * inherits (`constructor`) is not found in it.
 */
export const AUTH_FAILURE_BY_CODE: ReadonlyMap<
  string,
  Exclude<AuthFailure, "unknown">
> = new Map([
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
]);

/**
 * Reduces a provider's error to a classification, and to nothing else.
 *
 * A raw authentication error can carry the email address that caused it, so
 * only its `code` is read and the error is never returned, stored or wrapped.
 */
export function classifyAuthError(error: unknown): AuthFailure {
  if (typeof error !== "object" || error === null || !("code" in error)) {
    return "unknown";
  }
  const { code } = error;
  if (typeof code !== "string") return "unknown";
  return AUTH_FAILURE_BY_CODE.get(code) ?? "unknown";
}
