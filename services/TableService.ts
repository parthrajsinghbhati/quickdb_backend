import type { Prisma, PrismaClient } from '@prisma/client';
import prisma from '../config/database';
import type { CatalogPage } from '../utils/catalogQuery';
import { errorCode } from '../utils/errors';
import { pageWindow, pagination } from '../utils/pagination';
import { ownedDatabases, ownedTables } from './ownership';
import { TableSchema } from './TableSchema';

export class TableService {
  constructor(private readonly store: Pick<PrismaClient, 'database' | 'table'>) {}

  async create(userId: number, databaseId: number, name: string, columns: Prisma.InputJsonValue) {
    new TableSchema(columns);
    try {
      return await this.store.table.create({
        data: {
          name,
          columns,
          database: { connect: { id: databaseId, ...ownedDatabases(userId) } },
        },
      });
    } catch (error) {
      if (errorCode(error) === 'P2025') return null;
      throw error;
    }
  }

  async list(userId: number, databaseId: number, page: CatalogPage) {
    const database = await this.store.database.findFirst({
      where: { id: databaseId, ...ownedDatabases(userId) },
      select: { id: true },
    });
    if (!database) return null;

    const where = {
      databaseId,
      ...ownedTables(userId),
      name: { contains: page.search, mode: 'insensitive' as const },
    };
    const [tables, total] = await Promise.all([
      this.store.table.findMany({ where, ...pageWindow(page), orderBy: page.orderBy }),
      this.store.table.count({ where }),
    ]);
    return { tables, pagination: pagination(page, total) };
  }

  find(userId: number, id: number) {
    return this.store.table.findFirst({
      where: { id, ...ownedTables(userId) },
      include: { database: true },
    });
  }

  async remove(userId: number, id: number) {
    const { count } = await this.store.table.deleteMany({ where: { id, ...ownedTables(userId) } });
    return count === 1;
  }
}

export default new TableService(prisma);
