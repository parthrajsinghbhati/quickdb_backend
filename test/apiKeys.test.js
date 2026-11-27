const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { test } = require('node:test');
const ApiKeyService = require('../services/ApiKeyService.js');

function keyStore() {
  const rows = [];
  const selectFields = (row, select) => Object.fromEntries(
    Object.keys(select).map((field) => [field, row[field]]),
  );

  return {
    rows,
    async create({ data, select }) {
      const row = { id: rows.length + 1, createdAt: new Date(), lastUsedAt: null, ...data };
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

test('only creation returns the secret and storage uses a digest', async () => {
  const store = keyStore();
  const service = new ApiKeyService(store);
  const { key, ...metadata } = await service.create(10, 'Integration');

  assert.match(key, /^sk_[a-f0-9]{48}$/);
  assert.equal(metadata.keyPrefix, key.slice(0, 11));
  assert.equal(store.rows[0].keyDigest, createHash('sha256').update(key).digest('hex'));
  assert.equal('key' in store.rows[0], false);
  assert.equal('keyDigest' in metadata, false);
  assert.deepEqual(await service.list(10), [metadata]);
  assert.deepEqual(await service.list(11), []);
});

test('an owner can revoke their key and subsequent authentication fails', async () => {
  const store = keyStore();
  const service = new ApiKeyService(store);
  const { id, key } = await service.create(10, 'Integration');

  assert.equal(await service.authenticate('malformed'), null);
  assert.equal(await service.revoke(11, id), false);
  assert.deepEqual(await service.authenticate(key), { id, userId: 10 });
  assert.ok(store.rows[0].lastUsedAt instanceof Date);
  assert.equal(await service.revoke(10, id), true);
  assert.equal(await service.authenticate(key), null);
});

test('a key revoked between lookup and usage update is rejected', async () => {
  const store = keyStore();
  const service = new ApiKeyService(store);
  const { key } = await service.create(10, 'Integration');
  store.updateMany = async () => ({ count: 0 });

  assert.equal(await service.authenticate(key), null);
});
