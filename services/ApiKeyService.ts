import { errorCode } from '../utils/errors';
import type { Prisma, PrismaClient } from '@prisma/client';
import { createHash, randomBytes } from 'node:crypto';
import { ownedTables } from './ownership';

const keyFormat = /^sk_[a-f0-9]{48}$/;
const tablePageSize = 30;
const tableFields = { id: true, name: true, database: { select: { name: true } } };

function keyMetadata(userId: number) {
  return {
    id: true,
    name: true,
    keyPrefix: true,
    lastUsedAt: true,
    createdAt: true,
    grants: {
      where: { table: ownedTables(userId) },
      orderBy: { tableId: 'asc' },
      select: { tableId: true, canWrite: true, table: { select: tableFields } },
    },
  } satisfies Prisma.ApiKeySelect;
}

function digest(key: string) {
  return createHash('sha256').update(key).digest('hex');
}

class ApiKeyService {
  private readonly keys: PrismaClient["apiKey"];
  private readonly tables: PrismaClient["table"];

  constructor(keys: PrismaClient["apiKey"], tables: PrismaClient["table"]) {
    this.keys = keys;
    this.tables = tables;
  }

  async create(userId: number, { name, tableId, canWrite }: { name: string; tableId: number; canWrite: boolean }) {
    const key = `sk_${randomBytes(24).toString('hex')}`;

    try {
      const apiKey = await this.keys.create({
        data: {
          user: { connect: { id: userId } },
          name,
          keyDigest: digest(key),
          keyPrefix: key.slice(0, 11),
          grants: {
            create: {
              canWrite,
              table: { connect: { id: tableId, ...ownedTables(userId) } },
            },
          },
        },
        select: keyMetadata(userId),
      });
      return { ...apiKey, key };
    } catch (error) {
      if (errorCode(error) === 'P2025') return null;
      throw error;
    }
  }

  list(userId: number) {
    return this.keys.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      select: keyMetadata(userId),
    });
  }

  async listTables(userId: number, after: number | null = null) {
    const where: Prisma.TableWhereInput = ownedTables(userId);
    if (after !== null) where.id = { gt: after };

    const rows = await this.tables.findMany({
      where,
      orderBy: { id: 'asc' },
      take: tablePageSize + 1,
      select: tableFields,
    });
    const tables = rows.slice(0, tablePageSize);
    const nextAfter = rows.length > tablePageSize ? tables[tablePageSize - 1].id : null;
    return { tables, nextAfter };
  }

  async revoke(userId: number, id: number) {
    const { count } = await this.keys.deleteMany({ where: { id, userId } });
    return count === 1;
  }

  async authenticate(key: unknown, { tableId, needsWrite }: { tableId: number; needsWrite: boolean }) {
    if (typeof key !== 'string' || !keyFormat.test(key)) return null;

    const apiKey = await this.keys.findUnique({
      where: { keyDigest: digest(key) },
      select: {
        id: true,
        userId: true,
        grants: { where: { tableId }, select: { canWrite: true } },
      },
    });
    if (!apiKey) return null;

    const [grant] = apiKey.grants;
    const allowed = Boolean(grant && (!needsWrite || grant.canWrite));
    if (!allowed) return { userId: apiKey.userId, allowed };

    const { count } = await this.keys.updateMany({
      where: { id: apiKey.id },
      data: { lastUsedAt: new Date() },
    });
    return count === 1 ? { userId: apiKey.userId, allowed } : null;
  }
}

export default ApiKeyService;
