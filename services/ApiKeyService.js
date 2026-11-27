const { createHash, randomBytes } = require('node:crypto');

const metadata = { id: true, name: true, keyPrefix: true, lastUsedAt: true, createdAt: true };
const keyFormat = /^sk_[a-f0-9]{48}$/;

function digest(key) {
  return createHash('sha256').update(key).digest('hex');
}

class ApiKeyService {
  constructor(keys) {
    this.keys = keys;
  }

  async create(userId, name) {
    const key = `sk_${randomBytes(24).toString('hex')}`;
    const apiKey = await this.keys.create({
      data: { userId, name, keyDigest: digest(key), keyPrefix: key.slice(0, 11) },
      select: metadata,
    });
    return { ...apiKey, key };
  }

  list(userId) {
    return this.keys.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      select: metadata,
    });
  }

  async revoke(userId, id) {
    const { count } = await this.keys.deleteMany({ where: { id, userId } });
    return count === 1;
  }

  async authenticate(key) {
    if (typeof key !== 'string' || !keyFormat.test(key)) return null;

    const apiKey = await this.keys.findUnique({
      where: { keyDigest: digest(key) },
      select: { id: true, userId: true },
    });

    if (apiKey) {
      const { count } = await this.keys.updateMany({
        where: { id: apiKey.id },
        data: { lastUsedAt: new Date() },
      });
      if (count === 0) return null;
    }
    return apiKey;
  }
}

module.exports = ApiKeyService;
