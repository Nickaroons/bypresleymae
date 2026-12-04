import "server-only";

import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

const COOKIE_NAME = "admin_session";
const SESSION_DAYS = 30;
const MIN_SECRET_LENGTH = 32;

function sessionSecret(): string | null {
  const secret = process.env.SESSION_SECRET;
  return secret && secret.length >= MIN_SECRET_LENGTH ? secret : null;
}

/** Both ADMIN_PASSWORD and a long enough SESSION_SECRET must be set, or login stays closed. */
export function isAuthConfigured(): boolean {
  return Boolean(process.env.ADMIN_PASSWORD) && sessionSecret() !== null;
}

export function verifyPassword(input: string): boolean {
  const expected = process.env.ADMIN_PASSWORD;
  if (!expected) return false;
  // Hash both sides so the comparison is constant-time regardless of length.
  const a = createHash("sha256").update(input).digest();
  const b = createHash("sha256").update(expected).digest();
  return timingSafeEqual(a, b);
}

/**
 * Ties a session to the current password, so changing ADMIN_PASSWORD signs
 * every device out.
 */
function passwordFingerprint(secret: string): string {
  return createHmac("sha256", secret)
    .update(process.env.ADMIN_PASSWORD ?? "")
    .digest("hex")
    .slice(0, 32);
}

export async function createSessionToken(): Promise<string> {
  const secret = sessionSecret();
  if (!secret || !process.env.ADMIN_PASSWORD) {
    throw new Error("Admin auth is not configured");
  }
  return new SignJWT({ pv: passwordFingerprint(secret) })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject("admin")
    .setIssuedAt()
    .setExpirationTime(`${SESSION_DAYS}d`)
    .sign(new TextEncoder().encode(secret));
}

export async function verifySessionToken(token: string | undefined): Promise<boolean> {
  const secret = sessionSecret();
  if (!token || !secret || !process.env.ADMIN_PASSWORD) return false;
  try {
    const { payload } = await jwtVerify(token, new TextEncoder().encode(secret), {
      algorithms: ["HS256"],
      subject: "admin",
    });
    return payload.pv === passwordFingerprint(secret);
  } catch {
    return false;
  }
}

export async function isAdmin(): Promise<boolean> {
  const token = (await cookies()).get(COOKIE_NAME)?.value;
  return verifySessionToken(token);
}

/** Use at the top of every admin page and Server Action. */
export async function requireAdmin(): Promise<void> {
  if (!(await isAdmin())) redirect("/admin/login");
}

export async function startSession(): Promise<void> {
  const token = await createSessionToken();
  (await cookies()).set(COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_DAYS * 24 * 60 * 60,
  });
}

export async function endSession(): Promise<void> {
  (await cookies()).delete(COOKIE_NAME);
}
