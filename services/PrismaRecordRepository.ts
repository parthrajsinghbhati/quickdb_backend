import type { PrismaClient } from '@prisma/client';
import type { RecordWriteRepository, TableRecordWriter } from './RecordService';

export class PrismaRecordRepository implements RecordWriteRepository {
  private readonly prisma: PrismaClient;

  constructor(prisma: PrismaClient) {
    this.prisma = prisma;
  }

  withOwnedTable<T>(
    userId: number,
    tableId: number,
    write: (columns: unknown, records: TableRecordWriter) => Promise<T>,
  ): Promise<T | null> {
    return this.prisma.$transaction(async (tx) => {
      // Serialize writes to a table so JSON field uniqueness checks cannot race.
      const locked = await tx.$queryRaw<{ columns: unknown }[]>`SELECT t."columns" FROM "Table" t
        JOIN "Database" d ON d."id" = t."databaseId"
        WHERE t."id" = ${tableId} AND d."userId" = ${userId} FOR UPDATE OF t`;
      if (locked.length === 0) return null;

      return write(locked[0].columns, {
        find: (id) => tx.record.findFirst({ where: { id, tableId } }),
        reserve: () => tx.record.create({ data: { tableId, data: {} } }),
        hasDuplicate: async (id, name, value) => Boolean(await tx.record.findFirst({
          where: { tableId, id: { not: id }, data: { path: [name], equals: value } },
          select: { id: true },
        })),
        update: (id, data) => tx.record.update({
          where: { id, tableId, table: { database: { userId } } },
          data: { data },
        }),
      });
    });
  }
}
