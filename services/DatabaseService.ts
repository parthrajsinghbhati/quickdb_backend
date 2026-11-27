import type { PrismaClient } from '@prisma/client';
import prisma from '../config/database';
import type { CatalogPage } from '../utils/catalogQuery';
import { pageWindow, pagination } from '../utils/pagination';
import { ownedDatabases, ownedTables } from './ownership';

export class DatabaseService {
  constructor(private readonly store: Pick<PrismaClient, 'database' | 'table'>) {}

  create(userId: number, name: string, description?: string | null) {
    return this.store.database.create({ data: { name, description, userId } });
  }

  async list(userId: number, page: CatalogPage) {
    const where = {
      ...ownedDatabases(userId),
      name: { contains: page.search, mode: 'insensitive' as const },
    };
    const [databases, total] = await Promise.all([
      this.store.database.findMany({
        where,
        ...pageWindow(page),
        orderBy: page.orderBy,
        include: { _count: { select: { tables: true } } },
      }),
      this.store.database.count({ where }),
    ]);
    return { databases, pagination: pagination(page, total) };
  }

  async stats(userId: number) {
    const [databases, tables] = await Promise.all([
      this.store.database.count({ where: ownedDatabases(userId) }),
      this.store.table.count({ where: ownedTables(userId) }),
    ]);
    return { databases, tables };
  }

  find(userId: number, id: number) {
    return this.store.database.findFirst({ where: { id, ...ownedDatabases(userId) } });
  }

  async remove(userId: number, id: number) {
    const { count } = await this.store.database.deleteMany({ where: { id, ...ownedDatabases(userId) } });
    return count === 1;
  }
}

export default new DatabaseService(prisma);
