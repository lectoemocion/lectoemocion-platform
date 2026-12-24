export { classifyAuthError } from "./authFailure";
export type { AuthFailure } from "./authFailure";
export type {
  AdultSession,
  AuthGateway,
  DeviceSession,
  LinkableMethod,
  SignedInSession,
  SignInMethod
} from "./authGateway";
export { createSessionMachine } from "./sessionMachine";
export type {
  AuthFailed,
  SessionListener,
  SessionMachine,
  SignInOutcome,
  SignOutOutcome
} from "./sessionMachine";
