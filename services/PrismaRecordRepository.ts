import type { PrismaClient } from '@prisma/client';
import { errorCode } from '../utils/errors';
import { pageWindow, type Page } from '../utils/pagination';
import type { RecordRepository, TableRecordWriter } from './RecordService';
import { ownedTables } from './ownership';

function recordsInOwnedTable(userId: number, tableId: number) {
  return { tableId, table: ownedTables(userId) };
}

export class PrismaRecordRepository implements RecordRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async hasTable(userId: number, tableId: number) {
    return Boolean(await this.prisma.table.findFirst({
      where: { id: tableId, ...ownedTables(userId) },
      select: { id: true },
    }));
  }

  list(userId: number, tableId: number, page: Page) {
    const where = recordsInOwnedTable(userId, tableId);
    return Promise.all([
      this.prisma.record.findMany({ where, ...pageWindow(page), orderBy: { createdAt: 'desc' } }),
      this.prisma.record.count({ where }),
    ]);
  }

  find(userId: number, tableId: number, recordId: number) {
    return this.prisma.record.findFirst({ where: { id: recordId, ...recordsInOwnedTable(userId, tableId) } });
  }

  async remove(userId: number, tableId: number, recordId: number) {
    const { count } = await this.prisma.record.deleteMany({
      where: { id: recordId, ...recordsInOwnedTable(userId, tableId) },
    });
    return count === 1;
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
          where: { id, ...recordsInOwnedTable(userId, tableId) },
          data: { data },
        }),
      });
    }).catch(error => {
      if (errorCode(error) === 'P2025') return null;
      throw error;
    });
  }
}
