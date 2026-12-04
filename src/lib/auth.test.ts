import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({ cookies: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));

import { createSessionToken, isAuthConfigured, verifyPassword, verifySessionToken } from "./auth";

const SECRET = "a".repeat(32);

beforeEach(() => {
  vi.stubEnv("ADMIN_PASSWORD", "correct horse battery staple");
  vi.stubEnv("SESSION_SECRET", SECRET);
});
afterEach(() => vi.unstubAllEnvs());

describe("verifyPassword", () => {
  it("accepts only the exact password", () => {
    expect(verifyPassword("correct horse battery staple")).toBe(true);
    expect(verifyPassword("correct horse battery stapl")).toBe(false);
    expect(verifyPassword("")).toBe(false);
  });

  it("rejects everything when no password is configured", () => {
    vi.stubEnv("ADMIN_PASSWORD", "");
    expect(verifyPassword("")).toBe(false);
    expect(isAuthConfigured()).toBe(false);
  });
});

describe("sessions", () => {
  it("round-trips a valid token", async () => {
    expect(await verifySessionToken(await createSessionToken())).toBe(true);
  });

  it("rejects missing, garbage and tampered tokens", async () => {
    const token = await createSessionToken();
    expect(await verifySessionToken(undefined)).toBe(false);
    expect(await verifySessionToken("not-a-token")).toBe(false);
    expect(await verifySessionToken(token.slice(0, -2) + "xx")).toBe(false);
  });

  it("rejects tokens signed with a different secret", async () => {
    const token = await createSessionToken();
    vi.stubEnv("SESSION_SECRET", "b".repeat(32));
    expect(await verifySessionToken(token)).toBe(false);
  });

  it("signs everyone out when the password changes", async () => {
    const token = await createSessionToken();
    vi.stubEnv("ADMIN_PASSWORD", "a brand new password");
    expect(await verifySessionToken(token)).toBe(false);
  });

  it("refuses to work with a short secret", async () => {
    vi.stubEnv("SESSION_SECRET", "too-short");
    expect(isAuthConfigured()).toBe(false);
    await expect(createSessionToken()).rejects.toThrow();
  });

  it("rejects expired tokens", async () => {
    vi.useFakeTimers();
    try {
      const token = await createSessionToken();
      vi.advanceTimersByTime(31 * 24 * 60 * 60 * 1000);
      expect(await verifySessionToken(token)).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });
});
