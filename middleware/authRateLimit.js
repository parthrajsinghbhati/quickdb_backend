const { createHmac } = require('node:crypto');
const prisma = require('../config/database.js');

const windowSeconds = 15 * 60;
let nextCleanup = 0;

async function consume(key, limit) {
  const [bucket] = await prisma.$queryRaw`
    INSERT INTO "AuthRateLimit" AS bucket ("key", "attempts", "expiresAt")
    VALUES (${key}, 1, CURRENT_TIMESTAMP + INTERVAL '15 minutes')
    ON CONFLICT ("key") DO UPDATE SET
      "attempts" = CASE WHEN bucket."expiresAt" <= CURRENT_TIMESTAMP THEN 1 ELSE bucket."attempts" + 1 END,
      "expiresAt" = CASE WHEN bucket."expiresAt" <= CURRENT_TIMESTAMP THEN excluded."expiresAt" ELSE bucket."expiresAt" END
    RETURNING "attempts", GREATEST(1, CEIL(EXTRACT(EPOCH FROM ("expiresAt" - CURRENT_TIMESTAMP))))::int AS retry
  `;
  return bucket.attempts > limit ? bucket.retry : 0;
}

module.exports = (action, ipLimit) => async (req, res, next) => {
  try {
    const hash = (value) => createHmac('sha256', process.env.JWT_SECRET).update(value).digest('hex');
    let retry = await consume(hash(action + ':ip:' + req.ip), ipLimit);
    if (!retry && action === 'login' && typeof req.body?.email === 'string') {
      retry = await consume(hash(action + ':account:' + req.body.email.trim().toLowerCase()), 10);
    }
    if (Date.now() >= nextCleanup) {
      nextCleanup = Date.now() + windowSeconds * 1000;
      const now = new Date();
      Promise.all([
        prisma.authRateLimit.deleteMany({ where: { expiresAt: { lte: now } } }),
        prisma.session.deleteMany({ where: { expiresAt: { lte: now } } }),
      ]).catch(error => console.error('Auth cleanup failed:', error.code ?? error.name));
    }
    if (retry) {
      res.set('Retry-After', String(retry));
      return res.status(429).json({ message: 'Too many attempts. Try again later.' });
    }
    return next();
  } catch (error) {
    console.error('Auth rate limit failed:', error.code ?? error.name);
    return res.status(503).json({ message: 'Authentication is temporarily unavailable' });
  }
};
