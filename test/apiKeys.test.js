const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { test } = require('node:test');
const ApiKeyService = require('../services/ApiKeyService.ts').default;

function keyStore() {
  const rows = [];
  const selectFields = (row, select) => Object.fromEntries(Object.entries(select).map(([field, options]) => [
    field,
    field === 'grants' && options.where?.tableId !== undefined
      ? row.grants.filter((grant) => grant.tableId === options.where.tableId)
      : row[field],
  ]));

  return {
    rows,
    async create({ data, select }) {
      const { user, grants, ...fields } = data;
      const { canWrite, table } = grants.create;
      assert.equal(table.connect.database.userId, user.connect.id);
      const row = {
        id: rows.length + 1,
        createdAt: new Date(),
        lastUsedAt: null,
        userId: user.connect.id,
        grants: [{ canWrite, tableId: table.connect.id }],
        ...fields,
      };
      rows.push(row);
      return selectFields(row, select);
    },
    async findMany({ where, select }) {
      return rows.filter((row) => row.userId === where.userId).map((row) => selectFields(row, select));
    },
    async findUnique({ where, select }) {
      const row = rows.find((item) => item.keyDigest === where.keyDigest);
      return row ? selectFields(row, select) : null;
    },
    async updateMany({ where, data }) {
      const row = rows.find((item) => item.id === where.id);
      if (!row) return { count: 0 };
      Object.assign(row, data);
      return { count: 1 };
    },
    async deleteMany({ where }) {
      const index = rows.findIndex((row) => row.id === where.id && row.userId === where.userId);
      if (index < 0) return { count: 0 };
      rows.splice(index, 1);
      return { count: 1 };
    },
  };
}

const grant = { name: 'Integration', tableId: 20, canWrite: false };
const read = { tableId: 20, needsWrite: false };
const write = { tableId: 20, needsWrite: true };

test('only creation returns the secret and storage uses a digest', async () => {
  const store = keyStore();
  const service = new ApiKeyService(store);
  const { key, ...metadata } = await service.create(10, grant);

  assert.match(key, /^sk_[a-f0-9]{48}$/);
  assert.equal(metadata.keyPrefix, key.slice(0, 11));
  assert.equal(store.rows[0].keyDigest, createHash('sha256').update(key).digest('hex'));
  assert.equal('key' in store.rows[0], false);
  assert.equal('keyDigest' in metadata, false);
  assert.deepEqual(metadata.grants, [{ tableId: 20, canWrite: false }]);
  assert.deepEqual(await service.list(10), [metadata]);
  assert.deepEqual(await service.list(11), []);
});

test('an owner can revoke their key and subsequent authentication fails', async () => {
  const store = keyStore();
  const service = new ApiKeyService(store);
  const { id, key } = await service.create(10, grant);

  assert.equal(await service.authenticate('malformed', read), null);
  assert.equal(await service.revoke(11, id), false);
  assert.deepEqual(await service.authenticate(key, read), { userId: 10, allowed: true });
  assert.ok(store.rows[0].lastUsedAt instanceof Date);
  assert.equal(await service.revoke(10, id), true);
  assert.equal(await service.authenticate(key, read), null);
});

test('a key revoked between lookup and usage update is rejected', async () => {
  const store = keyStore();
  const service = new ApiKeyService(store);
  const { key } = await service.create(10, grant);
  store.updateMany = async () => ({ count: 0 });

  assert.equal(await service.authenticate(key, read), null);
});

test('a read-only key cannot write or access a different table', async () => {
  const store = keyStore();
  const service = new ApiKeyService(store);
  const { key } = await service.create(10, grant);

  assert.deepEqual(await service.authenticate(key, write), { userId: 10, allowed: false });
  assert.deepEqual(await service.authenticate(key, { ...read, tableId: 21 }), { userId: 10, allowed: false });
  assert.equal(store.rows[0].lastUsedAt, null);
});

test('a read-write key permits writes to its table', async () => {
  const service = new ApiKeyService(keyStore());
  const { key } = await service.create(10, { ...grant, canWrite: true });

  assert.deepEqual(await service.authenticate(key, write), { userId: 10, allowed: true });
  assert.deepEqual(await service.authenticate(key, { ...write, tableId: 21 }), { userId: 10, allowed: false });
});

test('the table picker queries only owned tables and returns a cursor for the next page', async () => {
  const service = new ApiKeyService(keyStore(), {
    async findMany({ where, orderBy, take }) {
      assert.deepEqual(where, { database: { userId: 10 }, id: { gt: 5 } });
      assert.deepEqual(orderBy, { id: 'asc' });
      assert.equal(take, 31);
      return Array.from({ length: take }, (_, index) => ({ id: index + 6 }));
    },
  });

  const page = await service.listTables(10, 5);
  assert.equal(page.tables.length, 30);
  assert.equal(page.nextAfter, 35);
});
