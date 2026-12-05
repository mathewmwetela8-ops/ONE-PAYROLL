import { describe, expect, it } from "vitest";
import { hasFeature } from "../../features";
import { limitsFor } from "../../plans";
import { decrypt, encrypt, randomToken, sha256 } from "../crypto";
import { hashSecret, verifySecret } from "../hash";
import { passwordProblem } from "../password";
import { base32Decode, base32Encode, otpauthUri, totpCode, verifyTotp } from "../totp";

// RFC 6238 test secret "12345678901234567890" (SHA-1).
const RFC = base32Encode(Buffer.from("12345678901234567890"));

describe("two-step codes", () => {
  it("matches the RFC 6238 test vectors", () => {
    expect(RFC).toBe("GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ");
    expect(totpCode(RFC, 59_000)).toBe("287082");
    expect(totpCode(RFC, 1111111109_000)).toBe("081804");
    expect(totpCode(RFC, 1234567890_000)).toBe("005924");
  });
  it("accepts the code either side of now, and nothing older", () => {
    const now = 1_800_000_000_000;
    expect(verifyTotp(RFC, totpCode(RFC, now), now)).toBe(true);
    expect(verifyTotp(RFC, totpCode(RFC, now - 30_000), now)).toBe(true);
    expect(verifyTotp(RFC, totpCode(RFC, now + 30_000), now)).toBe(true);
    expect(verifyTotp(RFC, totpCode(RFC, now - 90_000), now)).toBe(false);
    expect(verifyTotp(RFC, "12345", now)).toBe(false);
    expect(verifyTotp(RFC, "abcdef", now)).toBe(false);
  });
  it("round-trips base32 and builds an authenticator link", () => {
    const b = Buffer.from([0, 1, 2, 250, 255, 7, 8]);
    expect(base32Decode(base32Encode(b)).equals(b)).toBe(true);
    expect(otpauthUri(RFC, "a@b.zm")).toMatch(/^otpauth:\/\/totp\/OnePayroll%3Aa%40b\.zm\?secret=GEZD.*issuer=OnePayroll/);
  });
});

describe("secrets", () => {
  it("encrypts so only this server can read it back", () => {
    const sealed = encrypt("JBSWY3DPEHPK3PXP");
    expect(sealed).toMatch(/^v1\./);
    expect(sealed).not.toContain("JBSWY3DP");
    expect(decrypt(sealed)).toBe("JBSWY3DPEHPK3PXP");
    expect(encrypt("same")).not.toBe(encrypt("same"));
    const [v, iv, tag, data] = sealed.split(".");
    const flipped = [v, iv, tag, (data[0] === "A" ? "B" : "A") + data.slice(1)].join(".");
    expect(() => decrypt(flipped)).toThrow();
  });
  it("hashes passwords and checks them", async () => {
    const h = await hashSecret("correct horse battery");
    expect(h.startsWith("scrypt$")).toBe(true);
    expect(await verifySecret("correct horse battery", h)).toBe(true);
    expect(await verifySecret("correct horse batterY", h)).toBe(false);
    expect(await verifySecret("anything", null)).toBe(false);
  });
  it("makes unguessable tokens and stores only their hash", () => {
    const t = randomToken();
    expect(t.length).toBeGreaterThanOrEqual(43);
    expect(randomToken()).not.toBe(t);
    expect(sha256(t)).toHaveLength(64);
  });
});

describe("password rules", () => {
  it("turns away weak passwords with a reason", () => {
    expect(passwordProblem("short")).toMatch(/10 characters/);
    expect(passwordProblem("password123")).toBeTruthy();
    expect(passwordProblem("aaaaaaaaaaaa")).toBeTruthy();
    expect(passwordProblem("chola.banda@example.zm!", { email: "chola.banda@example.zm" })).toBeTruthy();
    expect(passwordProblem("Chanda Mulenga 2026", { name: "Chanda Mulenga" })).toBeTruthy();
  });
  it("accepts a sentence", () => {
    expect(passwordProblem("my goats eat mangoes daily", { email: "a@b.zm", name: "Ann Phiri" })).toBeNull();
  });
});

describe("plans and features", () => {
  it("uses the company's own limits before the plan's", () => {
    expect(limitsFor({ plan: "starter", maxWorkers: null, maxUsers: null })).toEqual({ maxWorkers: 15, maxUsers: 2 });
    expect(limitsFor({ plan: "starter", maxWorkers: 40, maxUsers: null })).toEqual({ maxWorkers: 40, maxUsers: 2 });
    expect(limitsFor({ plan: "enterprise", maxWorkers: null, maxUsers: null })).toEqual({ maxWorkers: null, maxUsers: null });
    expect(limitsFor({ plan: "unknown", maxWorkers: null, maxUsers: null }).maxWorkers).toBe(25);
  });
  it("falls back to each feature's default", () => {
    expect(hasFeature({ features: {} }, "import")).toBe(true);
    expect(hasFeature({ features: { import: false } }, "import")).toBe(false);
  });
});
