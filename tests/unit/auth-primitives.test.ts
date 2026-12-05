import { randomBytes } from "node:crypto";

import { describe, expect, it } from "vitest";

import { decryptSecret, encryptSecret, generateToken, safeEqual, sha256Hex } from "@/lib/auth/crypto";
import {
  hashPassword,
  passwordNeedsRehash,
  verifyDummyPassword,
  verifyPassword,
} from "@/lib/auth/password";
import { safeRedirectPath } from "@/lib/auth/redirect";
import {
  base32Decode,
  base32Encode,
  buildOtpAuthUri,
  currentTotpStep,
  generateRecoveryCodes,
  generateTotpCode,
  generateTotpSecret,
  normalizeRecoveryCode,
  verifyTotpCode,
} from "@/lib/auth/totp";

describe("crypto", () => {
  it("generates unique url-safe tokens", () => {
    const a = generateToken();
    const b = generateToken();
    expect(a).not.toBe(b);
    expect(a).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });

  it("hashes deterministically with SHA-256", () => {
    expect(sha256Hex("abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  });

  it("compares strings safely", () => {
    expect(safeEqual("same", "same")).toBe(true);
    expect(safeEqual("same", "diff")).toBe(false);
    expect(safeEqual("short", "longer value")).toBe(false);
  });

  it("round-trips AES-256-GCM secrets and rejects tampering or the wrong key", () => {
    const key = randomBytes(32);
    const payload = encryptSecret("JBSWY3DPEHPK3PXP", key);
    expect(payload.startsWith("v1.")).toBe(true);
    expect(encryptSecret("JBSWY3DPEHPK3PXP", key)).not.toBe(payload); // random IV
    expect(decryptSecret(payload, key)).toBe("JBSWY3DPEHPK3PXP");

    expect(() => decryptSecret(payload, randomBytes(32))).toThrow();
    const parts = payload.split(".");
    const data = Buffer.from(parts[3]!, "base64url");
    data[0] = data[0]! ^ 0xff;
    parts[3] = data.toString("base64url");
    expect(() => decryptSecret(parts.join("."), key)).toThrow();
  });
});

describe("password hashing", () => {
  it("hashes with Argon2id and verifies", async () => {
    const hash = await hashPassword("correct horse battery");
    expect(hash.startsWith("$argon2id$")).toBe(true);
    expect(await verifyPassword(hash, "correct horse battery")).toBe(true);
    expect(await verifyPassword(hash, "wrong password!!")).toBe(false);
    expect(passwordNeedsRehash(hash)).toBe(false);
  });

  it("returns false (never throws) for malformed hashes", async () => {
    expect(await verifyPassword("not-a-hash", "anything")).toBe(false);
  });

  it("flags weaker hashes for rehash", () => {
    expect(passwordNeedsRehash("$argon2id$v=19$m=4096,t=1,p=1$c29tZXNhbHQ$aGFzaGhhc2hoYXNo")).toBe(true);
  });

  it("runs the dummy verification without throwing", async () => {
    await expect(verifyDummyPassword("whatever")).resolves.toBeUndefined();
  });
});

describe("TOTP (RFC 6238)", () => {
  // RFC 6238 Appendix B SHA-1 seed "12345678901234567890", truncated to 6 digits.
  const secret = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";

  it("matches the RFC test vectors", () => {
    expect(generateTotpCode(secret, Math.floor(59 / 30))).toBe("287082");
    expect(generateTotpCode(secret, Math.floor(1111111109 / 30))).toBe("081804");
    expect(generateTotpCode(secret, Math.floor(1234567890 / 30))).toBe("005924");
  });

  it("round-trips base32", () => {
    const bytes = randomBytes(20);
    expect(base32Decode(base32Encode(bytes)).equals(bytes)).toBe(true);
    expect(base32Encode(Buffer.from("12345678901234567890"))).toBe(secret);
  });

  it("generates 160-bit secrets", () => {
    expect(base32Decode(generateTotpSecret())).toHaveLength(20);
  });

  it("accepts ±1 step of drift and rejects anything further", () => {
    const now = 1_700_000_000_000;
    const step = currentTotpStep(now);
    expect(verifyTotpCode(secret, generateTotpCode(secret, step), { now })).toBe(step);
    expect(verifyTotpCode(secret, generateTotpCode(secret, step - 1), { now })).toBe(step - 1);
    expect(verifyTotpCode(secret, generateTotpCode(secret, step + 1), { now })).toBe(step + 1);
    expect(verifyTotpCode(secret, generateTotpCode(secret, step - 2), { now })).toBeNull();
    expect(verifyTotpCode(secret, "12345", { now })).toBeNull();
    expect(verifyTotpCode(secret, "abcdef", { now })).toBeNull();
  });

  it("rejects replay of an already-used step", () => {
    const now = 1_700_000_000_000;
    const step = currentTotpStep(now);
    const code = generateTotpCode(secret, step);
    expect(verifyTotpCode(secret, code, { now, lastUsedStep: step })).toBeNull();
    expect(verifyTotpCode(secret, code, { now, lastUsedStep: step - 1 })).toBe(step);
  });

  it("builds an otpauth URI", () => {
    const uri = buildOtpAuthUri({ secret, accountName: "a@b.com", issuer: "SHREE COLLECTION" });
    expect(uri.startsWith("otpauth://totp/SHREE%20COLLECTION%3Aa%40b.com?")).toBe(true);
    expect(uri).toContain(`secret=${secret}`);
    expect(uri).toContain("digits=6");
  });

  it("generates and normalizes recovery codes", () => {
    const codes = generateRecoveryCodes();
    expect(codes).toHaveLength(10);
    expect(new Set(codes).size).toBe(10);
    for (const code of codes) expect(code).toMatch(/^[A-Z0-9]{5}-[A-Z0-9]{5}$/);
    expect(normalizeRecoveryCode(` ${codes[0]!.toLowerCase()} `)).toBe(normalizeRecoveryCode(codes[0]!));
  });
});

describe("safeRedirectPath", () => {
  it("allows same-site relative paths", () => {
    expect(safeRedirectPath("/account/orders?page=2", "/x")).toBe("/account/orders?page=2");
  });

  it.each([
    undefined,
    null,
    42,
    "",
    "https://evil.example",
    "//evil.example",
    "/\\evil.example",
    "javascript:alert(1)",
    "/foo\nbar",
  ])("falls back for unsafe value %j", (value) => {
    expect(safeRedirectPath(value, "/fallback")).toBe("/fallback");
  });
});
