const apiKeys = require('../services/apiKeys.js');
const { verifyToken } = require('../utils/jwt.js');
const { parseId } = require('../utils/ids.js');

function requireSession(req, res, next) {
  const token = req.header('Authorization')?.match(/^Bearer ([^\s]+)$/i)?.[1];
  if (!token) {
    return res.status(401).json({ message: 'Bearer session required' });
  }

  let userId;
  try {
    userId = verifyToken(token).userId;
  } catch {
    return res.status(401).json({ message: 'Token is not valid' });
  }
  if (!Number.isInteger(userId) || userId <= 0 || userId > 2147483647) {
    return res.status(401).json({ message: 'Token is not valid' });
  }

  req.user = { userId };
  return next();
}

async function authenticateRecordRequest(req, res, next) {
  const key = req.header('x-api-key');
  if (key === undefined) return requireSession(req, res, next);

  const tableId = parseId(req.params.tableId);
  if (tableId === null) return res.status(400).json({ message: 'Invalid table ID' });

  const needsWrite = req.method !== 'GET' && req.method !== 'HEAD';
  let apiKey;
  try {
    apiKey = await apiKeys.authenticate(key, { tableId, needsWrite });
  } catch (error) {
    console.error('API key authentication error:', error.code ?? error.name);
    return res.status(500).json({ message: 'Internal server error' });
  }

  if (!apiKey) return res.status(401).json({ message: 'Invalid API key' });
  if (!apiKey.allowed) return res.status(403).json({ message: 'API key lacks access to this table or action' });

  req.user = { userId: apiKey.userId };
  return next();
}

module.exports = { requireSession, authenticateRecordRequest };
