import { errorCode } from '../utils/errors';
import type { Request, Response } from 'express';
import apiKeys from '../services/apiKeys';
import { parseId } from '../utils/ids';

export const generateApiKey = async (req: Request, res: Response) => {
  const name = req.body?.name;
  if (name !== undefined && (typeof name !== 'string' || name.trim().length > 100)) {
    return res.status(400).json({ message: 'API key names must be at most 100 characters' });
  }
  const tableId = parseId(req.body?.tableId);
  if (tableId === null) return res.status(400).json({ message: 'A valid table ID is required' });

  const { access = 'read' } = req.body;
  if (access !== 'read' && access !== 'read-write') {
    return res.status(400).json({ message: 'Access must be read or read-write' });
  }

  try {
    const apiKey = await apiKeys.create(req.user!.userId, {
      name: name?.trim() || 'Untitled Key', tableId, canWrite: access === 'read-write',
    });
    if (!apiKey) return res.status(404).json({ message: 'Table not found' });
    return res.status(201).json(apiKey);
  } catch (error) {
    console.error('Generate API key error:', errorCode(error));
    return res.status(500).json({ message: 'Internal server error' });
  }
};

export const getApiKeys = async (req: Request, res: Response) => {
  try {
    return res.json(await apiKeys.list(req.user!.userId));
  } catch (error) {
    console.error('Get API keys error:', errorCode(error));
    return res.status(500).json({ message: 'Internal server error' });
  }
};

export const getGrantTables = async (req: Request, res: Response) => {
  const after = parseId(req.query.after);
  if (req.query.after !== undefined && after === null) {
    return res.status(400).json({ message: 'Invalid table cursor' });
  }

  try {
    return res.json(await apiKeys.listTables(req.user!.userId, after));
  } catch (error) {
    console.error('List API key tables error:', errorCode(error));
    return res.status(500).json({ message: 'Internal server error' });
  }
};

export const revokeApiKey = async (req: Request, res: Response) => {
  const id = parseId(req.params.id);
  if (id === null) {
    return res.status(400).json({ message: 'Invalid API key ID' });
  }

  try {
    const revoked = await apiKeys.revoke(req.user!.userId, id);
    if (!revoked) return res.status(404).json({ message: 'API key not found' });
    return res.json({ message: 'API key revoked successfully' });
  } catch (error) {
    console.error('Revoke API key error:', errorCode(error));
    return res.status(500).json({ message: 'Internal server error' });
  }
};
