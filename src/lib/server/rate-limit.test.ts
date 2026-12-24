import test from 'node:test';
import assert from 'node:assert/strict';
import { clientKey, createRateLimiter, enforceRateLimit } from './rate-limit.ts';

const requestFrom = (forwardedFor?: string) =>
  new Request('http://localhost/api/chat', forwardedFor ? { headers: { 'x-forwarded-for': forwardedFor } } : {});

test('rate limiter blocks past the limit and opens again when the window ends', () => {
  let time = 0;
  const check = createRateLimiter({ limit: 2, windowMs: 60_000, now: () => time });

  assert.deepEqual(check('a'), { allowed: true });
  assert.deepEqual(check('a'), { allowed: true });
  time = 15_000;
  assert.deepEqual(check('a'), { allowed: false, retryAfterSeconds: 45 });
  time = 60_000;
  assert.deepEqual(check('a'), { allowed: true });
});

test('rate limiter counts each client separately', () => {
  const check = createRateLimiter({ limit: 1, windowMs: 60_000, now: () => 0 });
  assert.equal(check('a').allowed, true);
  assert.equal(check('a').allowed, false);
  assert.equal(check('b').allowed, true);
});

test('rate limiter forgets the oldest client instead of growing without end', () => {
  const check = createRateLimiter({ limit: 1, windowMs: 60_000, maxKeys: 2, now: () => 0 });
  check('a');
  check('b');
  check('c');
  assert.equal(check('b').allowed, false);
  assert.equal(check('c').allowed, false);
  assert.equal(check('a').allowed, true);
});

test('clientKey ignores addresses the client wrote itself', () => {
  assert.equal(clientKey(requestFrom('1.1.1.1, 203.0.113.7'), 1), '203.0.113.7');
  assert.equal(clientKey(requestFrom('9.9.9.9, 203.0.113.7'), 1), '203.0.113.7');
});

test('clientKey skips a second trusted proxy such as a CDN', () => {
  assert.equal(clientKey(requestFrom('1.1.1.1, 203.0.113.7, 10.0.0.2'), 2), '203.0.113.7');
  assert.equal(clientKey(requestFrom('203.0.113.7'), 2), '203.0.113.7');
  assert.equal(clientKey(requestFrom(), 1), 'unknown');
});

test('enforceRateLimit answers 429 with Retry-After and a message the UI can show', async () => {
  const check = createRateLimiter({ limit: 1, windowMs: 30_000, now: () => 0 });
  assert.equal(enforceRateLimit(check, requestFrom('203.0.113.7')), null);

  const blocked = enforceRateLimit(check, requestFrom('203.0.113.7'));
  assert.equal(blocked?.status, 429);
  assert.equal(blocked?.headers.get('Retry-After'), '30');
  assert.match(((await blocked?.json()) as { error: string }).error, /30초 후/);
});
