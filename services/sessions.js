const { randomUUID } = require('node:crypto');
const prisma = require('../config/database.js');
const { generateToken, verifyToken } = require('../utils/jwt.js');

exports.create = async (userId, database = prisma) => {
  const id = randomUUID();
  const token = generateToken(userId, id);
  await database.session.create({
    data: { id, userId, expiresAt: new Date(verifyToken(token).exp * 1000) },
  });
  return token;
};

exports.find = (id, userId) => prisma.session.findFirst({
  where: { id, userId, expiresAt: { gt: new Date() } },
  select: { id: true },
});

exports.revoke = (id, userId) => prisma.session.deleteMany({ where: { id, userId } });
