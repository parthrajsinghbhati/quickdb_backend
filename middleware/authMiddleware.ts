import { errorCode } from '../utils/errors';
import type { Request, Response, NextFunction } from 'express';
import sessions from '../services/sessions';
import apiKeys from '../services/apiKeys';
import { verifyToken } from '../utils/jwt';
import { parseId } from '../utils/ids';

async function requireSession(req: Request, res: Response, next: NextFunction) {
  const token = req.header('Authorization')?.match(/^Bearer ([^\s]+)$/i)?.[1];
  if (!token) {
    return res.status(401).json({ message: 'Bearer session required' });
  }

  let userId;
  let jti;
  try {
    ({ userId, jti } = verifyToken(token));
  } catch {
    return res.status(401).json({ message: 'Token is not valid' });
  }
  if (typeof userId !== 'number' || !Number.isInteger(userId) || userId <= 0 || userId > 2147483647) {
    return res.status(401).json({ message: 'Token is not valid' });
  }

  if (typeof jti !== 'string' || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(jti)) {
    return res.status(401).json({ message: 'Token is not valid' });
  }
  try {
    if (!(await sessions.find(jti, userId))) return res.status(401).json({ message: 'Session expired or revoked' });
  } catch (error) {
    console.error('Session lookup failed:', errorCode(error));
    return res.status(503).json({ message: 'Authentication is temporarily unavailable' });
  }
  req.user = { userId, sessionId: jti };
  return next();
}

async function authenticateRecordRequest(req: Request, res: Response, next: NextFunction) {
  const key = req.header('x-api-key');
  if (key === undefined) return requireSession(req, res, next);

  const tableId = parseId(req.params.tableId);
  if (tableId === null) return res.status(400).json({ message: 'Invalid table ID' });

  const needsWrite = req.method !== 'GET' && req.method !== 'HEAD';
  let apiKey;
  try {
    apiKey = await apiKeys.authenticate(key, { tableId, needsWrite });
  } catch (error) {
    console.error('API key authentication error:', errorCode(error));
    return res.status(500).json({ message: 'Internal server error' });
  }

  if (!apiKey) return res.status(401).json({ message: 'Invalid API key' });
  if (!apiKey.allowed) return res.status(403).json({ message: 'API key lacks access to this table or action' });

  req.user = { userId: apiKey.userId };
  return next();
}

export { requireSession, authenticateRecordRequest };
