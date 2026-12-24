import { accountId, type Session } from "@lectoemocion/domain";
import { describe, expect, it } from "vitest";
import type {
  AdultSession,
  AuthGateway,
  DeviceSession,
  SignInMethod
} from "./authGateway";
import { createSessionMachine } from "./sessionMachine";

const EMAIL = "adulto@example.test";
const PASSWORD = "synthetic-password";
const TOKEN = "synthetic-token";

const LOCAL: Session = { kind: "local" };
const DEVICE: DeviceSession = {
  kind: "device",
  accountId: accountId("uid-device")
};
/** The device's own uid, once an adult has linked a credential to it. */
const LINKED: AdultSession = {
  kind: "adult",
  accountId: DEVICE.accountId,
  email: EMAIL
};
/** An account that existed before this device did. */
const EXISTING: AdultSession = {
  kind: "adult",
  accountId: accountId("uid-existing"),
  email: EMAIL
};

const GOOGLE: SignInMethod = { kind: "google" };
const APPLE: SignInMethod = { kind: "apple" };
const EMAIL_CREATE: SignInMethod = {
  kind: "email-create",
  email: EMAIL,
  password: PASSWORD
};
const EMAIL_SIGN_IN: SignInMethod = {
  kind: "email-sign-in",
  email: EMAIL,
  password: PASSWORD
};
const CUSTOM_TOKEN: SignInMethod = { kind: "custom-token", token: TOKEN };

const ALL_METHODS = [
  GOOGLE,
  APPLE,
  EMAIL_CREATE,
  EMAIL_SIGN_IN,
  CUSTOM_TOKEN
] as const;

/** Shaped like a provider error: it carries everything that must not escape. */
function authError(code: string): Error {
  return Object.assign(new Error(`${EMAIL} ${PASSWORD} ${TOKEN}`), {
    code,
    customData: { email: EMAIL }
  });
}

const OFFLINE = authError("auth/network-request-failed");
const IN_USE = authError("auth/credential-already-in-use");

type Call = keyof AuthGateway;

/**
 * An in-memory gateway that records what it was asked, in order.
 *
 * Its defaults are a new device that is online, meeting an adult who already
 * has an account elsewhere.
 */
function fakeGateway(overrides: Partial<AuthGateway> = {}) {
  const calls: Call[] = [];
  const behaviour: AuthGateway = {
    restore: async () => null,
    signInAnonymously: async () => DEVICE,
    link: async () => LINKED,
    signIn: async () => EXISTING,
    signInFromConflict: async () => EXISTING,
    signOut: async () => undefined,
    ...overrides
  };
  const gateway: AuthGateway = {
    restore: () => (calls.push("restore"), behaviour.restore()),
    signInAnonymously: () => (
      calls.push("signInAnonymously"), behaviour.signInAnonymously()
    ),
    link: (method) => (calls.push("link"), behaviour.link(method)),
    signIn: (method) => (calls.push("signIn"), behaviour.signIn(method)),
    signInFromConflict: (error) => (
      calls.push("signInFromConflict"), behaviour.signInFromConflict(error)
    ),
    signOut: () => (calls.push("signOut"), behaviour.signOut())
  };
  return { gateway, calls };
}

const rejecting = (error: Error) => () => Promise.reject(error);

/** A machine already settled in `initial`, with the calls that took discarded. */
async function machineIn(
  initial: Session,
  overrides: Partial<AuthGateway> = {}
) {
  const { gateway, calls } = fakeGateway({
    restore: async () => (initial.kind === "local" ? null : initial),
    ...(initial.kind === "local"
      ? { signInAnonymously: rejecting(OFFLINE) }
      : {}),
    ...overrides
  });
  const machine = createSessionMachine(gateway);
  await machine.start();
  expect(machine.current()).toEqual(initial);
  calls.length = 0;
  return { machine, calls };
}

describe("cold start", () => {
  it("is local before anything has been asked, so play never waits", () => {
    const { gateway, calls } = fakeGateway();

    expect(createSessionMachine(gateway).current()).toEqual(LOCAL);
    expect(calls).toEqual([]);
  });

  it.each([DEVICE, LINKED])(
    "restores a cached $kind session without an anonymous sign-in",
    async (cached) => {
      const { gateway, calls } = fakeGateway({ restore: async () => cached });
      const machine = createSessionMachine(gateway);

      await machine.start();

      expect(machine.current()).toEqual(cached);
      expect(calls).toEqual(["restore"]);
    }
  );

  it("signs a new device in anonymously", async () => {
    const { gateway, calls } = fakeGateway();
    const machine = createSessionMachine(gateway);

    await machine.start();

    expect(machine.current()).toEqual(DEVICE);
    expect(calls).toEqual(["restore", "signInAnonymously"]);
  });

  it("stays local offline, without rejecting", async () => {
    const { gateway } = fakeGateway({ signInAnonymously: rejecting(OFFLINE) });
    const machine = createSessionMachine(gateway);

    await expect(machine.start()).resolves.toBeUndefined();

    expect(machine.current()).toEqual(LOCAL);
  });

  it("does not replace a cached session it could not read", async () => {
    const { gateway, calls } = fakeGateway({
      restore: rejecting(authError("auth/internal-error"))
    });
    const machine = createSessionMachine(gateway);

    await expect(machine.start()).resolves.toBeUndefined();

    expect(machine.current()).toEqual(LOCAL);
    expect(calls).toEqual(["restore"]);
  });
});

describe("reconnect", () => {
  it("takes a local device to a device session", async () => {
    let online = false;
    const { machine } = await machineIn(LOCAL, {
      signInAnonymously: async () => {
        if (!online) throw OFFLINE;
        return DEVICE;
      }
    });

    online = true;
    await machine.reconnect();

    expect(machine.current()).toEqual(DEVICE);
  });

  it.each([DEVICE, LINKED])(
    "leaves a $kind session alone",
    async (settled) => {
      const { machine, calls } = await machineIn(settled);

      await machine.reconnect();

      expect(machine.current()).toEqual(settled);
      expect(calls).toEqual([]);
    }
  );
});

describe("signing in from a local session", () => {
  it.each(ALL_METHODS)(
    "signs in with $kind and leaves nothing behind",
    async (method) => {
      const { machine, calls } = await machineIn(LOCAL);

      await expect(machine.signIn(method)).resolves.toEqual({
        kind: "signed-in",
        session: EXISTING,
        leftBehind: null
      });

      expect(machine.current()).toEqual(EXISTING);
      expect(calls).toEqual(["signIn"]);
    }
  );
});

describe("signing in from a device session", () => {
  it.each([GOOGLE, APPLE, EMAIL_CREATE])(
    "links $kind in place, keeping the account id",
    async (method) => {
      const { machine, calls } = await machineIn(DEVICE);

      await expect(machine.signIn(method)).resolves.toEqual({
        kind: "signed-in",
        session: LINKED,
        leftBehind: null
      });

      expect(machine.current()).toEqual(LINKED);
      expect(LINKED.accountId).toBe(DEVICE.accountId);
      expect(calls).toEqual(["link"]);
    }
  );

  it("refuses a link that changed the account id, naming nobody", async () => {
    const { machine } = await machineIn(DEVICE, { link: async () => EXISTING });

    const error: unknown = await machine.signIn(GOOGLE).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(Error);
    const text = String(error);
    expect(text).not.toContain(EMAIL);
    expect(text).not.toContain(DEVICE.accountId);
    expect(text).not.toContain(EXISTING.accountId);
    expect(machine.current()).toEqual(DEVICE);
  });

  it.each([EMAIL_SIGN_IN, CUSTOM_TOKEN])(
    "signs in to the account $kind names, never linking",
    async (method) => {
      const { machine, calls } = await machineIn(DEVICE);

      await expect(machine.signIn(method)).resolves.toEqual({
        kind: "signed-in",
        session: EXISTING,
        leftBehind: DEVICE.accountId
      });

      expect(calls).toEqual(["signIn"]);
    }
  );

  it("leaves nothing behind when the token names the device's own uid", async () => {
    const { machine } = await machineIn(DEVICE, { signIn: async () => LINKED });

    await expect(machine.signIn(CUSTOM_TOKEN)).resolves.toEqual({
      kind: "signed-in",
      session: LINKED,
      leftBehind: null
    });
  });
});

describe("a credential that already belongs to another account", () => {
  it.each([GOOGLE, APPLE])(
    "signs in to it with $kind, destroys nothing, and names both accounts",
    async (method) => {
      let recoveredFrom: unknown;
      const { machine, calls } = await machineIn(DEVICE, {
        link: rejecting(IN_USE),
        signInFromConflict: async (error) => {
          recoveredFrom = error;
          return EXISTING;
        }
      });

      await expect(machine.signIn(method)).resolves.toEqual({
        kind: "signed-in",
        session: EXISTING,
        leftBehind: DEVICE.accountId
      });

      expect(machine.current()).toEqual(EXISTING);
      expect(calls).toEqual(["link", "signInFromConflict"]);
      expect(recoveredFrom).toBe(IN_USE);
    }
  );

  it("keeps the device session when the recovery fails", async () => {
    const { machine } = await machineIn(DEVICE, {
      link: rejecting(IN_USE),
      signInFromConflict: rejecting(OFFLINE)
    });

    await expect(machine.signIn(GOOGLE)).resolves.toEqual({
      kind: "failed",
      failure: "network"
    });

    expect(machine.current()).toEqual(DEVICE);
  });

  it("only reports it to an adult creating an account by email", async () => {
    const { machine, calls } = await machineIn(DEVICE, {
      link: rejecting(authError("auth/email-already-in-use"))
    });

    await expect(machine.signIn(EMAIL_CREATE)).resolves.toEqual({
      kind: "failed",
      failure: "credential-in-use"
    });

    expect(machine.current()).toEqual(DEVICE);
    expect(calls).toEqual(["link"]);
  });
});

describe("a sign-in that fails", () => {
  const failing = {
    link: rejecting(authError("auth/invalid-credential")),
    signIn: rejecting(authError("auth/invalid-credential"))
  };

  it.each(
    [LOCAL, DEVICE].flatMap((initial) =>
      ALL_METHODS.map((method) => ({
        initial,
        method,
        from: initial.kind,
        by: method.kind
      }))
    )
  )(
    "leaves a $from session unchanged after $by, and gives nothing away",
    async ({ initial, method }) => {
      const { machine } = await machineIn(initial, failing);

      const outcome = await machine.signIn(method);

      expect(outcome).toEqual({
        kind: "failed",
        failure: "invalid-credentials"
      });
      const serialised = JSON.stringify(outcome);
      for (const secret of [EMAIL, PASSWORD, TOKEN]) {
        expect(serialised).not.toContain(secret);
      }
      expect(machine.current()).toEqual(initial);
    }
  );

  it("refuses to sign in over an adult without calling the gateway", async () => {
    const { machine, calls } = await machineIn(LINKED);

    await expect(machine.signIn(GOOGLE)).rejects.toThrow("Sign out");

    expect(machine.current()).toEqual(LINKED);
    expect(calls).toEqual([]);
  });
});

describe("sign-out", () => {
  it("returns an adult to local, not to a new anonymous session", async () => {
    const { machine, calls } = await machineIn(LINKED);

    await expect(machine.signOut()).resolves.toEqual({ kind: "signed-out" });

    expect(machine.current()).toEqual(LOCAL);
    expect(calls).toEqual(["signOut"]);
  });

  it("is not undone by a later reconnect or start", async () => {
    const { machine, calls } = await machineIn(LINKED);
    await machine.signOut();

    await machine.reconnect();
    await machine.start();

    expect(machine.current()).toEqual(LOCAL);
    expect(calls).toEqual(["signOut"]);
  });

  it("lets an adult sign in again", async () => {
    const { machine } = await machineIn(LINKED);
    await machine.signOut();

    await machine.signIn(GOOGLE);

    expect(machine.current()).toEqual(EXISTING);
  });

  it("keeps the adult session when it fails", async () => {
    const { machine } = await machineIn(LINKED, { signOut: rejecting(OFFLINE) });

    const outcome = await machine.signOut();

    expect(outcome).toEqual({ kind: "failed", failure: "network" });
    expect(JSON.stringify(outcome)).not.toContain(EMAIL);
    expect(machine.current()).toEqual(LINKED);
  });

  it.each([LOCAL, DEVICE])(
    "does nothing from a $kind session, which has no adult",
    async (initial) => {
      const { machine, calls } = await machineIn(initial);

      await expect(machine.signOut()).resolves.toEqual({
        kind: "not-signed-in"
      });

      expect(machine.current()).toEqual(initial);
      expect(calls).toEqual([]);
    }
  );

  it("does not stop a device that had no adult from reconnecting", async () => {
    let online = false;
    const { machine } = await machineIn(LOCAL, {
      signInAnonymously: async () => {
        if (!online) throw OFFLINE;
        return DEVICE;
      }
    });
    await machine.signOut();

    online = true;
    await machine.reconnect();

    expect(machine.current()).toEqual(DEVICE);
  });
});

describe("one operation at a time", () => {
  it("links to the uid a start still in flight is about to give", async () => {
    let arrive: (session: DeviceSession) => void = () => undefined;
    const { gateway, calls } = fakeGateway({
      signInAnonymously: () =>
        new Promise((resolve) => {
          arrive = resolve;
        })
    });
    const machine = createSessionMachine(gateway);

    const starting = machine.start();
    const signingIn = machine.signIn(GOOGLE);
    await expect.poll(() => calls).toEqual(["restore", "signInAnonymously"]);

    arrive(DEVICE);
    await starting;

    await expect(signingIn).resolves.toEqual({
      kind: "signed-in",
      session: LINKED,
      leftBehind: null
    });
    expect(calls).toEqual(["restore", "signInAnonymously", "link"]);
  });

  it("carries on after an operation that failed and one that threw", async () => {
    let attempts = 0;
    const { machine } = await machineIn(DEVICE, {
      link: async () => {
        attempts += 1;
        if (attempts === 1) throw OFFLINE;
        return attempts === 2 ? EXISTING : LINKED;
      }
    });

    const outcomes = await Promise.allSettled([
      machine.signIn(GOOGLE),
      machine.signIn(GOOGLE),
      machine.signIn(GOOGLE)
    ]);

    expect(outcomes.map((outcome) => outcome.status)).toEqual([
      "fulfilled",
      "rejected",
      "fulfilled"
    ]);
    expect(machine.current()).toEqual(LINKED);
  });
});

/** The part of Node used below. This package has no Node types on purpose. */
type RejectionListener = (reason: unknown) => void;
declare const process: {
  listeners(event: "unhandledRejection"): RejectionListener[];
  on(event: "unhandledRejection", listener: RejectionListener): void;
  off(event: "unhandledRejection", listener: RejectionListener): void;
};

/**
 * Waits for the `count` rejections that `act` leaves unhandled, taking them
 * from Vitest, which would fail the run for them.
 */
async function unhandledDuring(
  count: number,
  act: () => Promise<void>
): Promise<unknown[]> {
  const event = "unhandledRejection";
  const reporters = process.listeners(event);
  const unhandled: unknown[] = [];
  const collect: RejectionListener = (reason) => {
    unhandled.push(reason);
  };
  process.on(event, collect);
  for (const reporter of reporters) process.off(event, reporter);
  try {
    await act();
    await expect.poll(() => unhandled.length).toBe(count);
  } finally {
    for (const reporter of reporters) process.on(event, reporter);
    process.off(event, collect);
  }
  return unhandled;
}

describe("subscribe", () => {
  it("tells listeners about each change and nothing else", async () => {
    const { gateway } = fakeGateway({ signIn: rejecting(OFFLINE) });
    const machine = createSessionMachine(gateway);
    const seen: Session[] = [];
    machine.subscribe((session) => seen.push(session));

    await machine.start();
    await machine.reconnect();
    await machine.signIn(EMAIL_SIGN_IN);
    await machine.signIn(GOOGLE);
    await machine.signOut();
    await machine.signOut();

    expect(seen).toEqual([DEVICE, LINKED, LOCAL]);
  });

  it("has already changed the session when it tells a listener", async () => {
    const { gateway } = fakeGateway();
    const machine = createSessionMachine(gateway);
    const seen: Session[] = [];
    machine.subscribe(() => seen.push(machine.current()));

    await machine.start();

    expect(seen).toEqual([DEVICE]);
  });

  it("stops telling a listener that unsubscribed, and only that one", async () => {
    const { gateway } = fakeGateway();
    const machine = createSessionMachine(gateway);
    const left: Session[] = [];
    const stayed: Session[] = [];
    const unsubscribe = machine.subscribe((session) => left.push(session));
    machine.subscribe((session) => stayed.push(session));

    unsubscribe();
    await machine.start();

    expect(left).toEqual([]);
    expect(stayed).toEqual([DEVICE]);
  });

  it("keeps a listener that throws out of the outcome and of the others", async () => {
    const { machine } = await machineIn(DEVICE, {
      link: rejecting(IN_USE)
    });
    const fault = new Error("listener fault");
    const seen: Session[] = [];
    machine.subscribe(() => {
      throw fault;
    });
    machine.subscribe((session) => seen.push(session));

    const unhandled = await unhandledDuring(2, async () => {
      await expect(machine.signIn(GOOGLE)).resolves.toEqual({
        kind: "signed-in",
        session: EXISTING,
        leftBehind: DEVICE.accountId
      });
      await expect(machine.signOut()).resolves.toEqual({ kind: "signed-out" });
    });

    expect(seen).toEqual([EXISTING, LOCAL]);
    expect(unhandled).toEqual([fault, fault]);
  });
});
