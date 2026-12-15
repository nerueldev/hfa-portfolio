import test from 'node:test';
import assert from 'node:assert/strict';
import {
  adminSessionCookie,
  createAdminSession,
  isAdminSession,
  verifyAdminSession,
} from './admin-session.ts';

test('createAdminSession and isAdminSession verify valid sessions and reject forged ones', async () => {
  const secret = 'super-secret-admin-token-12345';
  const session = await createAdminSession(secret);
  assert.ok(session.includes('.'));

  const validReq = new Request('http://localhost/api/admin/overview', {
    headers: { cookie: `${adminSessionCookie}=${session}` },
  });
  assert.equal(await isAdminSession(validReq, secret), true);

  // Wrong secret should fail
  assert.equal(await isAdminSession(validReq, 'wrong-secret'), false);

  // Tampered payload should fail
  const [payload] = session.split('.');
  const forgedReq = new Request('http://localhost/api/admin/overview', {
    headers: { cookie: `${adminSessionCookie}=${payload}.forgedSignature` },
  });
  assert.equal(await isAdminSession(forgedReq, secret), false);
});

test('verifyAdminSession rejects arbitrary Bearer session values', async () => {
  const secret = 'super-secret-admin-token-12345';
  assert.equal(await verifyAdminSession(await createAdminSession(secret), secret), true);
  assert.equal(await verifyAdminSession('a.b', secret), false);
  assert.equal(await verifyAdminSession('', secret), false);
  assert.equal(await verifyAdminSession(await createAdminSession(secret), undefined), false);
});
