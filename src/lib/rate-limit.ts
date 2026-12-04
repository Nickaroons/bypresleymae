import "server-only";

/**
 * Best-effort, in-memory limiter for failed logins. It is per server instance,
 * so on serverless hosts it slows guessing down rather than stopping it: the
 * real protection is a long ADMIN_PASSWORD.
 */
const WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILURES = 8;
const MAX_TRACKED_KEYS = 5000;

const failures = new Map<string, { count: number; resetAt: number }>();

export function isLockedOut(key: string, now = Date.now()): boolean {
  const entry = failures.get(key);
  if (!entry) return false;
  if (entry.resetAt <= now) {
    failures.delete(key);
    return false;
  }
  return entry.count >= MAX_FAILURES;
}

export function recordFailure(key: string, now = Date.now()): void {
  const entry = failures.get(key);
  if (entry && entry.resetAt > now) {
    entry.count += 1;
    return;
  }
  if (failures.size >= MAX_TRACKED_KEYS) {
    for (const [k, v] of failures) if (v.resetAt <= now) failures.delete(k);
    if (failures.size >= MAX_TRACKED_KEYS) failures.clear();
  }
  failures.set(key, { count: 1, resetAt: now + WINDOW_MS });
}

export function clearFailures(key: string): void {
  failures.delete(key);
}
