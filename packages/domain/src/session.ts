import type { AccountId } from "./ids";

/**
 * Who this device is playing as.
 *
 * `local` is a device that has never reached the network, or an adult who
 * signed out. `device` is an anonymous uid. `adult` is a linked credential.
 * Play is available in all three.
 */
export type Session =
  | { readonly kind: "local" }
  | { readonly kind: "device"; readonly accountId: AccountId }
  | {
      readonly kind: "adult";
      readonly accountId: AccountId;
      readonly email: string;
    };
