type LoginAttempt = {
  failures: number[];
  blockedUntil?: number;
};

const WINDOW_MS = 15 * 60 * 1_000;
const BLOCK_MS = 15 * 60 * 1_000;
const MAX_FAILURES = 5;
const MAX_TRACKED_KEYS = 10_000;

const attempts = new Map<string, LoginAttempt>();
let lastCleanupAt = 0;

function recentFailures(attempt: LoginAttempt, now: number): number[] {
  return attempt.failures.filter((timestamp) => timestamp > now - WINDOW_MS);
}

function cleanup(now: number): void {
  if (attempts.size < MAX_TRACKED_KEYS && now - lastCleanupAt < 60_000) return;
  lastCleanupAt = now;
  for (const [key, attempt] of attempts) {
    const failures = recentFailures(attempt, now);
    if (failures.length === 0 && (!attempt.blockedUntil || attempt.blockedUntil <= now)) attempts.delete(key);
    else attempts.set(key, { failures, ...(attempt.blockedUntil && attempt.blockedUntil > now ? { blockedUntil: attempt.blockedUntil } : {}) });
  }
  while (attempts.size >= MAX_TRACKED_KEYS) attempts.delete(attempts.keys().next().value as string);
}

export function loginRateLimitKey(remoteAddress: string | undefined, username: string): string {
  return `${remoteAddress || "unknown"}\u0000${username.trim().toLowerCase()}`;
}

export function loginRetryAfterSeconds(key: string, now = Date.now()): number {
  const attempt = attempts.get(key);
  if (!attempt?.blockedUntil || attempt.blockedUntil <= now) return 0;
  return Math.max(1, Math.ceil((attempt.blockedUntil - now) / 1_000));
}

export function recordLoginFailure(key: string, now = Date.now()): number {
  cleanup(now);
  const current = attempts.get(key) ?? { failures: [] };
  const failures = [...recentFailures(current, now), now];
  const blockedUntil = failures.length >= MAX_FAILURES ? now + BLOCK_MS : current.blockedUntil;
  attempts.set(key, { failures, ...(blockedUntil ? { blockedUntil } : {}) });
  return blockedUntil && blockedUntil > now ? Math.ceil((blockedUntil - now) / 1_000) : 0;
}

export function clearLoginFailures(key: string): void {
  attempts.delete(key);
}
