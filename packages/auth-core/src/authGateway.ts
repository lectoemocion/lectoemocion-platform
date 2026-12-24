import type { Session } from "@lectoemocion/domain";

export type DeviceSession = Extract<Session, { kind: "device" }>;
export type AdultSession = Extract<Session, { kind: "adult" }>;
export type SignedInSession = DeviceSession | AdultSession;

/**
 * Every way an adult can identify themselves.
 *
 * Email is two methods because linking an email credential *creates* an
 * account: with one method, a mistyped address on a sign-in form would
 * silently make a new account instead of failing.
 *
 * `custom-token` has no producer yet. It is the path a QR sign-in will use.
 */
export type SignInMethod =
  | { readonly kind: "google" }
  | { readonly kind: "apple" }
  | {
      readonly kind: "email-create";
      readonly email: string;
      readonly password: string;
    }
  | {
      readonly kind: "email-sign-in";
      readonly email: string;
      readonly password: string;
    }
  | { readonly kind: "custom-token"; readonly token: string };

/** The methods that can turn an anonymous uid into an adult's in place. */
export type LinkableMethod = Extract<
  SignInMethod,
  { kind: "google" | "apple" | "email-create" }
>;

/**
 * What the session machine needs from an authentication provider.
 *
 * Every call must settle, because operations run one at a time and a call that
 * never does would hold up the ones behind it. A rejected call must leave the
 * provider's own session as it was. The rejection may be the provider's raw
 * error: the machine classifies it and lets it go.
 */
export interface AuthGateway {
  /** The session cached on this device, read without the network. */
  restore(): Promise<SignedInSession | null>;
  signInAnonymously(): Promise<DeviceSession>;
  /** Adds a credential to the current anonymous uid, which must not change. */
  link(method: LinkableMethod): Promise<AdultSession>;
  /** Signs in to the method's own account, creating it for `email-create`. */
  signIn(method: SignInMethod): Promise<AdultSession>;
  /**
   * Signs in to the account that already owns the credential `link` was
   * refused for, given that rejection. A provider credential can be
   * single-use, so it is recovered from the error rather than asked for again.
   */
  signInFromConflict(error: unknown): Promise<AdultSession>;
  signOut(): Promise<void>;
}
