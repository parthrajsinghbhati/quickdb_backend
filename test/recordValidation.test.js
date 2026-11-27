const assert = require('node:assert/strict');
const { test } = require('node:test');
const { TableSchema } = require('../services/TableSchema.js');

const schema = new TableSchema({
  id: { type: 'Integer', constraints: ['Primary Key', 'Auto Increment'] },
  created_at: { type: 'DateTime', constraints: ['Default Now'] },
  quantity: { type: 'Integer', constraints: ['Not Null'] },
  active: { type: 'Boolean' },
  metadata: { type: 'Json' },
});
const record = { id: 12, createdAt: new Date('2025-01-02T00:00:00.000Z') };

test('applies editor defaults and accepts typed values', () => {
  assert.deepEqual(schema.validate({ quantity: 0, active: false, metadata: [1] }, record), {
    id: 12, created_at: record.createdAt.toISOString(), quantity: 0, active: false, metadata: [1],
  });
  assert.deepEqual(schema.uniqueColumns(), ['id']);
});

test('rejects invalid, missing and unknown fields and protects generated IDs', () => {
  for (const input of [[], {}, { quantity: 'five' }, { quantity: null }, { quantity: 1, extra: 1 }, { quantity: 1, id: 99 }]) {
    assert.throws(() => schema.validate(input, record), { status: 400 });
  }
  assert.throws(() => new TableSchema([null]), { status: 400 });
  assert.throws(() => new TableSchema([{ name: 'a', type: 'String' }, { name: 'a', type: 'String' }]), { status: 400 });
});

test('reuses a valid default timestamp during a replacement and repairs invalid legacy defaults', () => {
  const timestamp = '2024-02-01T00:00:00.000Z';
  assert.equal(schema.validate({ quantity: 1 }, { ...record, existing: { created_at: timestamp } }).created_at, timestamp);
  assert.equal(schema.validate({ quantity: 1 }, { ...record, existing: { created_at: null } }).created_at, record.createdAt.toISOString());
});
