const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { randomUUID } = require('node:crypto');
const { once } = require('node:events');
const { createServer } = require('node:net');
const { resolve } = require('node:path');
const { after, before, test } = require('node:test');
const { setTimeout: delay } = require('node:timers/promises');

let api;
let server;
let serverClosed;

before(async () => {
  const databaseUrl = new URL(process.env.TEST_DATABASE_URL || 'about:blank');
  assert.ok(
    ['postgres:', 'postgresql:'].includes(databaseUrl.protocol)
      && ['127.0.0.1', 'localhost', '[::1]'].includes(databaseUrl.hostname)
      && databaseUrl.pathname === '/quickdb_test',
    'Set TEST_DATABASE_URL to a disposable local PostgreSQL database named quickdb_test.',
  );

  const listener = createServer();
  listener.listen(0, '127.0.0.1');
  await once(listener, 'listening');
  const { port } = listener.address();
  await new Promise((done, reject) => listener.close(error => error ? reject(error) : done()));

  api = `http://127.0.0.1:${port}`;
  server = spawn(process.execPath, ['server.js'], {
    cwd: resolve(__dirname, '..'),
    env: {
      ...process.env,
      DATABASE_URL: databaseUrl.href,
      JWT_SECRET: randomUUID(),
      PORT: String(port),
      TRUST_PROXY_HOPS: '0',
    },
    stdio: 'inherit',
  });
  serverClosed = new Promise(done => server.once('close', done));
  const serverListening = new Promise((_, reject) => server.once('error', reject));

  async function waitForApi() {
    for (let attempt = 0; attempt < 50; attempt += 1) {
      const response = await fetch(api, { signal: AbortSignal.timeout(500) }).catch(() => null);
      if (response?.ok) {
        await response.body.cancel();
        return;
      }
      await response?.body.cancel();
      await delay(100);
    }
    assert.fail('QuickDB API did not become ready.');
  }

  await Promise.race([
    waitForApi(),
    serverListening,
    serverClosed.then(code => assert.fail(`QuickDB API exited during startup (code ${code}).`)),
  ]);
});

after(async () => {
  if (!server) return;
  server.kill();
  await serverClosed;
});

async function request(path, expectedStatus, { token, key, method = 'GET', body } = {}) {
  const response = await fetch(`${api}/api${path}`, {
    method,
    headers: {
      ...(token && { Authorization: `Bearer ${token}` }),
      ...(key && { 'x-api-key': key }),
      ...(body && { 'Content-Type': 'application/json' }),
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(5000),
  });
  const result = await response.json();
  assert.equal(response.status, expectedStatus, `${method} ${path}`);
  return result;
}

async function register() {
  const { token } = await request('/auth/register', 201, {
    method: 'POST',
    body: { name: 'Test user', email: `${randomUUID()}@example.test`, password: 'fixture-password' },
  });
  assert.ok(token);
  return token;
}

function createDatabase(token, name) {
  return request('/databases', 201, { token, method: 'POST', body: { name } });
}

function createTable(token, databaseId, name) {
  return request('/tables', 201, {
    token,
    method: 'POST',
    body: { databaseId, name, columns: { label: { type: 'String', constraints: ['Not Null'] } } },
  });
}

test('record access follows account ownership and API key permissions', async () => {
  const owner = await register();
  const otherUser = await register();
  const database = await createDatabase(owner, 'Record permissions');
  const allowedTable = await createTable(owner, database.id, 'Allowed records');
  const anotherTable = await createTable(owner, database.id, 'Other records');
  const recordsPath = `/data/${allowedTable.id}/records`;
  const body = { label: 'First record' };

  await request(recordsPath, 401);
  await request(recordsPath, 404, { token: otherUser });
  await request(recordsPath, 404, { token: otherUser, method: 'POST', body });
  const record = await request(recordsPath, 201, { token: owner, method: 'POST', body });
  const recordPath = `${recordsPath}/${record.id}`;
  assert.deepEqual(await request(recordPath, 200, { token: owner }), record);
  assert.equal((await request(recordPath, 404, { token: otherUser })).message, 'Table not found or access denied');
  await request(recordPath, 404, { token: otherUser, method: 'DELETE' });
  const wrongTablePath = `/data/${anotherTable.id}/records/${record.id}`;
  assert.equal((await request(wrongTablePath, 404, { token: owner })).message, 'Record not found');
  await request(wrongTablePath, 404, { token: owner, method: 'DELETE' });
  await request(`${recordsPath}/${record.id}invalid`, 400, { token: owner });

  const readKey = await request('/keys', 201, {
    token: owner,
    method: 'POST',
    body: { name: 'Read key', tableId: allowedTable.id, access: 'read' },
  });
  const result = await request(recordsPath, 200, { key: readKey.key });
  assert.deepEqual(result.records.map(row => row.id), [record.id]);
  await request(recordsPath, 403, { key: readKey.key, method: 'POST', body });
  await request(recordPath, 403, { key: readKey.key, method: 'DELETE' });
  await request(`/data/${anotherTable.id}/records`, 403, { key: readKey.key });

  const writeKey = await request('/keys', 201, {
    token: owner,
    method: 'POST',
    body: { name: 'Write key', tableId: allowedTable.id, access: 'read-write' },
  });
  const updated = await request(recordPath, 200, {
    key: writeKey.key,
    method: 'PUT',
    body: { label: 'Updated record' },
  });
  assert.equal(updated.data.label, 'Updated record');
  await request(`/keys/${readKey.id}`, 200, { token: owner, method: 'DELETE' });
  await request(recordsPath, 401, { key: readKey.key });
  await request(recordPath, 200, { key: writeKey.key, method: 'DELETE' });
  await request(recordPath, 404, { key: writeKey.key, method: 'DELETE' });
  await request(recordPath, 404, { token: owner });
  const remaining = await request(recordsPath, 200, { token: owner });
  assert.deepEqual(remaining.records, []);
  assert.deepEqual(remaining.pagination, { page: 1, limit: 10, total: 0, totalPages: 0 });
});

test('dashboard totals count every owned database and table across pages', async () => {
  const owner = await register();
  const otherUser = await register();

  for (let index = 1; index <= 5; index += 1) {
    const database = await createDatabase(owner, `Database ${index}`);
    await createTable(owner, database.id, 'Dashboard table');
  }
  const otherDatabase = await createDatabase(otherUser, 'Another account');
  await createTable(otherUser, otherDatabase.id, 'Another account table');

  const firstPage = await request('/databases?limit=4', 200, { token: owner });
  assert.equal(firstPage.databases.length, 4);
  assert.deepEqual(await request('/databases/stats', 200, { token: owner }), { databases: 5, tables: 5 });
  assert.deepEqual(await request('/databases/stats', 200, { token: otherUser }), { databases: 1, tables: 1 });
  await request('/databases/stats', 401);
});

test('database and table operations respect ownership and preserve cascade deletes', async () => {
  const owner = await register();
  const otherUser = await register();
  const database = await createDatabase(owner, 'Catalog database');
  const table = await createTable(owner, database.id, 'Alpha catalog table');
  await createTable(owner, database.id, 'Beta catalog table');
  const record = { label: 'Cascade fixture' };
  const recordsPath = `/data/${table.id}/records`;
  await request(recordsPath, 201, { token: owner, method: 'POST', body: record });

  const databasePath = `/databases/${database.id}`;
  const tablePath = `/tables/${table.id}`;
  const tablesPath = `/tables?databaseId=${database.id}`;
  await request(databasePath, 404, { token: otherUser });
  await request(databasePath, 404, { token: otherUser, method: 'DELETE' });
  await request(tablesPath, 404, { token: otherUser });
  await request(tablePath, 404, { token: otherUser });
  await request(tablePath, 404, { token: otherUser, method: 'DELETE' });
  await request('/tables', 404, {
    token: otherUser,
    method: 'POST',
    body: { databaseId: database.id, name: 'Third table', columns: {} },
  });

  assert.deepEqual(await request(databasePath, 200, { token: owner }), database);
  assert.equal((await request(tablePath, 200, { token: owner })).database.id, database.id);
  const page = await request(`${tablesPath}&search=CATALOG&sortBy=name&order=asc&limit=1`, 200, { token: owner });
  assert.deepEqual(page.tables.map(row => row.id), [table.id]);
  assert.deepEqual(page.pagination, { page: 1, limit: 1, total: 2, totalPages: 2 });
  await request(tablePath, 200, { token: owner, method: 'DELETE' });
  await request(recordsPath, 404, { token: owner });
  await request(databasePath, 200, { token: owner, method: 'DELETE' });
  await request(tablesPath, 404, { token: owner });
  assert.deepEqual(await request('/databases/stats', 200, { token: owner }), { databases: 0, tables: 0 });
});

test('account authentication keeps sessions independent and returns public user fields', async () => {
  const credentials = { name: 'Session fixture', email: `${randomUUID()}@example.test`, password: 'fixture-password' };
  const registration = await request('/auth/register', 201, { method: 'POST', body: credentials });
  assert.deepEqual(registration.user, {
    id: registration.user.id,
    name: credentials.name,
    email: credentials.email,
  });
  const login = await request('/auth/login', 200, { method: 'POST', body: credentials });
  assert.deepEqual(login.user, registration.user);
  assert.notEqual(login.token, registration.token);
  const wrongPassword = await request('/auth/login', 401, {
    method: 'POST',
    body: { ...credentials, password: 'wrong-password' },
  });
  const unknownAccount = await request('/auth/login', 401, {
    method: 'POST',
    body: { ...credentials, email: `${randomUUID()}@example.test` },
  });
  assert.deepEqual(wrongPassword, unknownAccount);
  await request('/auth/logout', 200, { token: login.token, method: 'POST' });
  await request('/databases', 401, { token: login.token });
  await request('/databases', 200, { token: registration.token });
});
