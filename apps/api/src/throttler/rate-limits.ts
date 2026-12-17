/**
 * The rate limits an operator can tune through .env, each with its default.
 *
 * Read once, at import: the throttler decorators take numbers when their class
 * is defined, before Nest's ConfigService exists. An unset or empty variable
 * keeps the default. Anything but a positive integer in plain digits stops the
 * API at boot rather than running with a limit nobody chose: Number() alone
 * would take 0x10, 1e3 and 1e21.
 */
export function readLimit(
  env: Record<string, string | undefined>,
  name: string,
  fallback: number,
): number {
  const raw = env[name]?.trim();
  if (raw === undefined || raw === '') {
    return fallback;
  }
  const value = Number(raw);
  if (!/^\d+$/.test(raw) || !Number.isSafeInteger(value) || value < 1) {
    throw new Error(`${name} must be a positive integer, not "${raw}"`);
  }
  return value;
}

export const RATE_LIMITS = {
  /** Requests a minute on every route, per account, or per address when signed out. */
  perAccount: readLimit(process.env, 'RATE_LIMIT_PER_MINUTE', 100),
  /**
   * Signups a minute per address: each one writes a row and runs argon2. 20,
   * not the 10 of #34, on purpose: a local run of the e2e suite queues far less.
   * CI raises it, with the other limits (see the e2e workflow).
   */
  signup: readLimit(process.env, 'SIGNUP_LIMIT_PER_MINUTE', 20),
  /**
   * Password or 2FA code checks a minute per address, on each route that makes
   * one. 20, not 5: every browser on one machine reaches the API as one
   * address (the docker gateway), so 5 was a budget for the whole machine.
   */
  login: readLimit(process.env, 'LOGIN_LIMIT_PER_MINUTE', 20),
  /**
   * Listen button audio a minute per account (GET /api/speech). A lesson page
   * warms the voice of every line it shows, a dozen at most, and the cache
   * answers most of them: 60 leaves room for a quick learner.
   */
  speech: readLimit(process.env, 'SPEECH_LIMIT_PER_MINUTE', 60),
} as const;
