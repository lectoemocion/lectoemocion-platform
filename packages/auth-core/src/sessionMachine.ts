import {
  assertNever,
  type AccountId,
  type Session
} from "@lectoemocion/domain";
import { classifyAuthError, type AuthFailure } from "./authFailure";
import type {
  AdultSession,
  AuthGateway,
  LinkableMethod,
  SignedInSession,
  SignInMethod
} from "./authGateway";

export interface AuthFailed {
  readonly kind: "failed";
  readonly failure: AuthFailure;
}

/**
 * `leftBehind` is the device's own account id when the adult signed in to a
 * different account. What was played under it is untouched, and whose it is
 * remains a question for the adult.
 */
export type SignInOutcome =
  | {
      readonly kind: "signed-in";
      readonly session: AdultSession;
      readonly leftBehind: AccountId | null;
    }
  | AuthFailed;

export type SignOutOutcome =
  | { readonly kind: "signed-out" }
  | { readonly kind: "not-signed-in" }
  | AuthFailed;

export type SessionListener = (session: Session) => void;

/**
 * Which session this device is in, and every way it may change.
 *
 * Operations run one at a time in the order they were asked for, so a sign-in
 * requested while `start` is still running links to the uid `start` settles on.
 */
export interface SessionMachine {
  /** Always answers at once: play never waits for an identity. */
  current(): Session;
  /**
   * Calls `listener` after each change. Returns the way to stop.
   *
   * A listener that throws surfaces as an unhandled rejection. It does not
   * change what the operation answers, nor keep the others from being told.
   */
  subscribe(listener: SessionListener): () => void;
  /**
   * Finds this device's session: the cached one, else a new anonymous one.
   * Stays `local` when neither can be had, and never rejects for it.
   */
  start(): Promise<void>;
  /** Tries `start` again for a device that is still `local`. */
  reconnect(): Promise<void>;
  /** Rejects if an adult is already signed in: sign out first. */
  signIn(method: SignInMethod): Promise<SignInOutcome>;
  /** Signs an adult out to `local`. A device keeps its uid. */
  signOut(): Promise<SignOutOutcome>;
}

function notify(listener: SessionListener, session: Session): void {
  try {
    listener(session);
  } catch (error) {
    // The session has already changed, so this is not the operation's failure:
    // a caller told so would lose `leftBehind`. Nobody else holds the error
    // either, so it is left unhandled for the host to report.
    void Promise.reject(error);
  }
}

function failed(error: unknown): AuthFailed {
  return { kind: "failed", failure: classifyAuthError(error) };
}

export function createSessionMachine(gateway: AuthGateway): SessionMachine {
  let session: Session = { kind: "local" };
  /** Signing out is not followed by a fresh anonymous session in this run. */
  let signedOut = false;
  let lastOperation: Promise<unknown> = Promise.resolve();
  const listeners = new Set<SessionListener>();

  function change(next: Session): void {
    session = next;
    for (const listener of [...listeners]) notify(listener, next);
  }

  function inTurn<Result>(operation: () => Promise<Result>): Promise<Result> {
    const result = lastOperation.then(operation);
    // The next operation waits for this one but does not inherit its failure,
    // and nothing this one returned is kept.
    const settled = () => undefined;
    lastOperation = result.then(settled, settled);
    return result;
  }

  async function resolveSession(): Promise<void> {
    if (session.kind !== "local" || signedOut) return;
    const resolved = await cachedOrAnonymous();
    if (resolved !== null) change(resolved);
  }

  async function cachedOrAnonymous(): Promise<SignedInSession | null> {
    try {
      // A `restore` that rejects must not reach the anonymous sign-in, which
      // could replace an adult's session that was only unreadable just now.
      return (await gateway.restore()) ?? (await gateway.signInAnonymously());
    } catch {
      return null;
    }
  }

  async function signIn(method: SignInMethod): Promise<SignInOutcome> {
    const { kind } = session;
    switch (kind) {
      case "local":
        return enterAccount(null, () => gateway.signIn(method));
      case "device":
        return signInFromDevice(session.accountId, method);
      case "adult":
        throw new Error("Sign out before signing in to another account");
      default:
        return assertNever(kind, "session kind");
    }
  }

  async function signInFromDevice(
    deviceId: AccountId,
    method: SignInMethod
  ): Promise<SignInOutcome> {
    // The kind alone reaches `assertNever`, which writes what it is given into
    // an error message: a method can hold a password.
    const { kind } = method;
    switch (kind) {
      case "google":
      case "apple":
      case "email-create":
        return linkDevice(deviceId, method);
      case "email-sign-in":
      case "custom-token":
        return enterAccount(deviceId, () => gateway.signIn(method));
      default:
        return assertNever(kind, "sign-in method");
    }
  }

  async function linkDevice(
    deviceId: AccountId,
    method: LinkableMethod
  ): Promise<SignInOutcome> {
    let linked: AdultSession;
    try {
      linked = await gateway.link(method);
    } catch (error) {
      const failure = failed(error);
      // Someone creating an account by email is told the address is taken.
      // Signing them in to it is not what they asked for.
      const recoverable =
        failure.failure === "credential-in-use" &&
        method.kind !== "email-create";
      return recoverable
        ? enterAccount(deviceId, () => gateway.signInFromConflict(error))
        : failure;
    }
    if (linked.accountId !== deviceId) {
      throw new Error("Linking a credential must not change the account id");
    }
    change(linked);
    return { kind: "signed-in", session: linked, leftBehind: null };
  }

  /** Signs in to an account that need not be this device's. */
  async function enterAccount(
    deviceId: AccountId | null,
    enter: () => Promise<AdultSession>
  ): Promise<SignInOutcome> {
    let entered: AdultSession;
    try {
      entered = await enter();
    } catch (error) {
      return failed(error);
    }
    change(entered);
    return {
      kind: "signed-in",
      session: entered,
      leftBehind: entered.accountId === deviceId ? null : deviceId
    };
  }

  async function signOut(): Promise<SignOutOutcome> {
    const { kind } = session;
    switch (kind) {
      case "local":
      case "device":
        return { kind: "not-signed-in" };
      case "adult":
        try {
          await gateway.signOut();
        } catch (error) {
          return failed(error);
        }
        signedOut = true;
        change({ kind: "local" });
        return { kind: "signed-out" };
      default:
        return assertNever(kind, "session kind");
    }
  }

  return {
    current: () => session,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    start: () => inTurn(resolveSession),
    reconnect: () => inTurn(resolveSession),
    signIn: (method) => inTurn(() => signIn(method)),
    signOut: () => inTurn(signOut)
  };
}
