import type { Request, Response } from 'express';
import { validationResult } from 'express-validator';
import databases from '../services/DatabaseService';
import { readCatalogPage } from '../utils/catalogQuery';
import { parseId } from '../utils/ids';

export const createDatabase = async (req: Request, res: Response) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

  const { name, description } = req.body;
  try {
    const database = await databases.create(req.user!.userId, name, description);
    return res.status(201).json(database);
  } catch (error) {
    console.error('Create database error:', error);
    return res.status(500).json({ message: 'Internal server error' });
  }
};

export const getDatabases = async (req: Request, res: Response) => {
  const page = readCatalogPage(req.query);
  if (!page) return res.status(400).json({ message: 'Invalid sort order' });

  try {
    return res.json(await databases.list(req.user!.userId, page));
  } catch (error) {
    console.error('Get databases error:', error);
    return res.status(500).json({ message: 'Internal server error' });
  }
};

export const getDatabaseStats = async (req: Request, res: Response) => {
  try {
    const stats = await databases.stats(req.user!.userId);
    res.set('Cache-Control', 'no-store');
    return res.json(stats);
  } catch (error) {
    console.error('Get database stats error:', error);
    return res.status(500).json({ message: 'Could not load dashboard totals' });
  }
};

export const getDatabaseById = async (req: Request, res: Response) => {
  const id = parseId(req.params.id);
  if (id === null) return res.status(400).json({ message: 'Invalid database ID' });

  try {
    const database = await databases.find(req.user!.userId, id);
    if (!database) return res.status(404).json({ message: 'Database not found' });
    return res.json(database);
  } catch (error) {
    console.error('Get database error:', error);
    return res.status(500).json({ message: 'Internal server error' });
  }
};

export const deleteDatabase = async (req: Request, res: Response) => {
  const id = parseId(req.params.id);
  if (id === null) return res.status(400).json({ message: 'Invalid database ID' });

  try {
    if (!(await databases.remove(req.user!.userId, id))) {
      return res.status(404).json({ message: 'Database not found' });
    }
    return res.json({ message: 'Database deleted successfully' });
  } catch (error) {
    console.error('Delete database error:', error);
    return res.status(500).json({ message: 'Internal server error' });
  }
};
