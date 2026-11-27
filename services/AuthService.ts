import type { PrismaClient } from '@prisma/client';
import bcrypt = require('bcryptjs');
import { randomUUID } from 'node:crypto';
import prisma from '../config/database';
import { errorCode } from '../utils/errors';
import sessions from './sessions';

const dummyHash = bcrypt.hashSync(randomUUID(), 10);
const publicUserFields = { id: true, name: true, email: true } as const;

export class AuthService {
  constructor(
    private readonly store: Pick<PrismaClient, '$transaction' | 'user'>,
    private readonly sessionStore: Pick<typeof sessions, 'create' | 'revoke'>,
  ) {}

  async register({ name, email, password }: { name: string; email: string; password: string }) {
    const hashedPassword = await bcrypt.hash(password, 10);
    try {
      return await this.store.$transaction(async (tx) => {
        const user = await tx.user.create({
          data: { name, email, password: hashedPassword },
          select: publicUserFields,
        });
        return { token: await this.sessionStore.create(user.id, tx), user };
      });
    } catch (error) {
      if (errorCode(error) === 'P2002') return null;
      throw error;
    }
  }

  async login({ email, password }: { email: string; password: string }) {
    const user = await this.store.user.findUnique({
      where: { email },
      select: { ...publicUserFields, password: true },
    });
    const matches = await bcrypt.compare(password, user?.password ?? dummyHash);
    if (!user || !matches) return null;
    const { id, name, email: address } = user;
    return { token: await this.sessionStore.create(id), user: { id, name, email: address } };
  }

  logout(sessionId: string, userId: number) {
    return this.sessionStore.revoke(sessionId, userId);
  }
}

export default new AuthService(prisma, sessions);
