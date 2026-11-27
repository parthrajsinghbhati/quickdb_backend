import type { Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import prisma from '../config/database';
import { generateToken, verifyToken } from '../utils/jwt';

const create = async (userId: number, database: Pick<Prisma.TransactionClient, "session"> = prisma) => {
  const id = randomUUID();
  const token = generateToken(userId, id);
  await database.session.create({
    data: { id, userId, expiresAt: new Date((verifyToken(token).exp ?? 0) * 1000) },
  });
  return token;
};

const find = (id: string, userId: number) => prisma.session.findFirst({
  where: { id, userId, expiresAt: { gt: new Date() } },
  select: { id: true },
});

const revoke = (id: string, userId: number) => prisma.session.deleteMany({ where: { id, userId } });

export default { create, find, revoke };
