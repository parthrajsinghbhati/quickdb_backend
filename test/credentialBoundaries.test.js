const assert = require('node:assert/strict');
const { test } = require('node:test');

process.env.DATABASE_URL = 'postgresql://test:test@127.0.0.1:1/test';

const { requireSession, authenticateRecordRequest } = require('../middleware/authMiddleware.js');
const apiKeys = require('../services/apiKeys.js');
const { generateToken } = require('../utils/jwt.js');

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
  const fromSession = request({ Authorization: `Bearer ${generateToken(12)}` });
  await authenticateRecordRequest(fromSession, response(), () => {});
  assert.deepEqual(fromSession.user, { userId: 12 });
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
