const { TableSchema, ValidationError } = require('./TableSchema.js');
const { parseId } = require('../utils/ids.js');

class RecordService {
  constructor(prisma) {
    this.prisma = prisma;
  }

  async save(userId, rawTableId, input, rawRecordId) {
    const tableId = parseId(rawTableId);
    const recordId = rawRecordId === undefined ? undefined : parseId(rawRecordId);
    if (tableId === null || recordId === null) throw new ValidationError('Invalid table or record ID');

    return this.prisma.$transaction(async (tx) => {
      // Serialize writes to a table so JSON field uniqueness checks cannot race.
      const owned = await tx.$queryRaw`SELECT t."id" FROM "Table" t
        JOIN "Database" d ON d."id" = t."databaseId"
        WHERE t."id" = ${tableId} AND d."userId" = ${userId} FOR UPDATE OF t`;
      if (owned.length === 0) return null;
      const table = await tx.table.findUnique({ where: { id: tableId } });
      const schema = new TableSchema(table.columns);
      const existing = recordId === undefined ? null : await tx.record.findFirst({ where: { id: recordId, tableId } });
      if (recordId !== undefined && !existing) return null;
      // The generated record ID also supplies the editor's Auto Increment column.
      const record = existing ?? await tx.record.create({ data: { tableId, data: {} } });
      const data = schema.validate(input, { id: record.id, createdAt: record.createdAt, existing: existing?.data });
      for (const name of schema.uniqueColumns()) {
        if (data[name] === undefined || data[name] === null) continue;
        const duplicate = await tx.record.findFirst({
          where: { tableId, id: { not: record.id }, data: { path: [name], equals: data[name] } },
          select: { id: true },
        });
        if (duplicate) {
          const error = new Error(`${name} must be unique`);
          error.status = 409;
          throw error;
        }
      }
      return tx.record.update({ where: { id: record.id, tableId, table: { database: { userId } } }, data: { data } });
    });
  }
}

module.exports = RecordService;
