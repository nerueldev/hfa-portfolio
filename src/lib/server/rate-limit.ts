import { NextResponse } from 'next/server';

export type RateLimitResult = { allowed: true } | { allowed: false; retryAfterSeconds: number };

type Window = { count: number; resetAt: number };

/**
 * Fixed-window counter kept in this server process.
 * Several instances each count on their own, so the real ceiling is limit × instances.
 */
export function createRateLimiter(options: {
  limit: number;
  windowMs: number;
  /** Upper bound on remembered clients, so random addresses cannot grow memory without end. */
  maxKeys?: number;
  now?: () => number;
}) {
  const { limit, windowMs, maxKeys = 10_000, now = Date.now } = options;
  const windows = new Map<string, Window>();

  function makeRoom(at: number) {
    for (const [key, window] of windows) if (window.resetAt <= at) windows.delete(key);
    // Still full of live windows: drop the oldest ones (Map keeps insertion order).
    for (const key of windows.keys()) {
      if (windows.size < maxKeys) break;
      windows.delete(key);
    }
  }

  return function check(key: string): RateLimitResult {
    const at = now();
    const current = windows.get(key);
    if (current && current.resetAt > at) {
      if (current.count >= limit) {
        return { allowed: false, retryAfterSeconds: Math.ceil((current.resetAt - at) / 1000) };
      }
      current.count += 1;
      return { allowed: true };
    }

    windows.delete(key);
    if (windows.size >= maxKeys) makeRoom(at);
    windows.set(key, { count: 1, resetAt: at + windowMs });
    return { allowed: true };
  };
}

/**
 * Clients can send any `x-forwarded-for` they like, and each proxy appends the address it saw.
 * So only the entries added by our own proxies (counted from the right) can be trusted.
 */
export function clientKey(request: Request, trustedProxyHops = readTrustedProxyHops()): string {
  const addresses = (request.headers.get('x-forwarded-for') ?? '')
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);
  return addresses.at(-trustedProxyHops) ?? addresses[0] ?? 'unknown';
}

function readTrustedProxyHops(): number {
  const hops = Number(process.env.TRUSTED_PROXY_HOPS);
  return Number.isInteger(hops) && hops >= 1 ? hops : 1;
}

/** Returns the 429 response to send, or null when the request may continue. */
export function enforceRateLimit(
  check: (key: string) => RateLimitResult,
  request: Request,
): NextResponse | null {
  const result = check(clientKey(request));
  if (result.allowed) return null;
  return NextResponse.json(
    { error: `요청이 너무 많습니다. ${result.retryAfterSeconds}초 후 다시 시도해 주세요.` },
    { status: 429, headers: { 'Retry-After': String(result.retryAfterSeconds) } },
  );
}
