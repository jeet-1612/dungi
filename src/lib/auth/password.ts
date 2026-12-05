import { hash, parseOptions, verify, type Algorithm } from "@node-rs/argon2";

/**
 * Argon2id with OWASP-recommended minimum parameters
 * (19 MiB memory, 2 iterations, 1 lane).
 */
const ARGON2_OPTIONS = {
  algorithm: 2 as Algorithm, // Algorithm.Argon2id (const enum, not importable under isolatedModules)
  memoryCost: 19_456,
  timeCost: 2,
  parallelism: 1,
};

export const PASSWORD_MIN_LENGTH = 10;
export const PASSWORD_MAX_LENGTH = 128;

export function hashPassword(password: string): Promise<string> {
  return hash(password, ARGON2_OPTIONS);
}

export async function verifyPassword(passwordHash: string, password: string): Promise<boolean> {
  try {
    return await verify(passwordHash, password);
  } catch {
    // Malformed hash: treat as a failed verification, never as an error path an attacker can observe.
    return false;
  }
}

/** True when a stored hash uses weaker parameters than the current policy. */
export function passwordNeedsRehash(passwordHash: string): boolean {
  try {
    const options = parseOptions(passwordHash);
    return options.memoryCost < ARGON2_OPTIONS.memoryCost || options.timeCost < ARGON2_OPTIONS.timeCost;
  } catch {
    return true;
  }
}

let dummyHash: Promise<string> | undefined;

/**
 * Burns the same time as a real verification. Called when the account does not
 * exist, so response timing does not reveal which emails are registered.
 */
export async function verifyDummyPassword(password: string): Promise<void> {
  dummyHash ??= hashPassword("dummy-password-for-timing-equalisation");
  await verifyPassword(await dummyHash, password);
}
