const assert = require('node:assert/strict');
const { test } = require('node:test');

process.env.DATABASE_URL = 'postgresql://test:test@127.0.0.1:1/test';

const { requireSession, authenticateRecordRequest } = require('../middleware/authMiddleware.ts');
const sessions = require('../services/sessions.ts').default;
const apiKeys = require('../services/apiKeys.ts').default;
const { generateToken } = require('../utils/jwt.ts');

function request(headers, method = 'GET', tableId = '20') {
  return { header(name) { return headers[name]; }, method, params: { tableId } };
}

function response() {
  return {
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
  };
}

test('a record API key does not grant access to a session-only handler', (t) => {
  const lookup = t.mock.method(apiKeys, 'authenticate', async () => ({ userId: 10, allowed: true }));
  const res = response();
  requireSession(request({ 'x-api-key': 'example' }), res, () => assert.fail('Expected a session'));

  assert.equal(res.statusCode, 401);
  assert.equal(lookup.mock.callCount(), 0);
});

test('record routes support keys and bearer sessions', async (t) => {
  const lookup = t.mock.method(apiKeys, 'authenticate', async () => ({ userId: 10, allowed: true }));
  const fromKey = request({ 'x-api-key': 'example' });
  await authenticateRecordRequest(fromKey, response(), () => {});
  assert.deepEqual(fromKey.user, { userId: 10 });
  assert.equal(lookup.mock.callCount(), 1);
  assert.deepEqual(lookup.mock.calls[0].arguments, ['example', { tableId: 20, needsWrite: false }]);

  const previousSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = 'isolated-test-secret';
  t.after(() => {
    if (previousSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previousSecret;
  });
  const sessionId = '1fba91c1-d5de-4b14-b674-c804dcde0422';
  const session = t.mock.method(sessions, 'find', async () => ({ id: sessionId }));
  const fromSession = request({ Authorization: `Bearer ${generateToken(12, sessionId)}` });
  await authenticateRecordRequest(fromSession, response(), () => {});
  assert.deepEqual(fromSession.user, { userId: 12, sessionId });
  assert.deepEqual(session.mock.calls[0].arguments, [sessionId, 12]);
  session.mock.mockImplementation(async () => null);
  const revoked = response();
  await requireSession(fromSession, revoked, () => assert.fail('Expected revocation to prevent access'));
  assert.equal(revoked.statusCode, 401);
  assert.equal(lookup.mock.callCount(), 1);
});

test('record middleware rejects requests outside a key grant', async (t) => {
  const lookup = t.mock.method(apiKeys, 'authenticate', async () => ({ userId: 10, allowed: false }));
  const req = request({ 'x-api-key': 'example' }, 'DELETE');
  const res = response();
  await authenticateRecordRequest(req, res, () => assert.fail('Expected a scope failure'));

  assert.equal(res.statusCode, 403);
  assert.equal(req.user, undefined);
  assert.deepEqual(lookup.mock.calls[0].arguments, ['example', { tableId: 20, needsWrite: true }]);
});
