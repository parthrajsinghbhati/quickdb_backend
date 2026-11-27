import type { Request, Response } from 'express';
import { validationResult } from 'express-validator';
import { ValidationError } from '../services/TableSchema';
import tables from '../services/TableService';
import { readCatalogPage } from '../utils/catalogQuery';
import { parseId } from '../utils/ids';

export const createTable = async (req: Request, res: Response) => {
  if (!validationResult(req).isEmpty()) return res.status(400).json({ message: 'Invalid table definition' });
  const databaseId = parseId(req.body.databaseId);
  if (databaseId === null) return res.status(400).json({ message: 'Invalid database ID' });

  try {
    const { name, columns } = req.body;
    const table = await tables.create(req.user!.userId, databaseId, name, columns);
    if (!table) return res.status(404).json({ message: 'Database not found or access denied' });
    return res.status(201).json(table);
  } catch (error) {
    if (error instanceof ValidationError) return res.status(400).json({ message: error.message });
    console.error('Create table error:', error);
    return res.status(500).json({ message: 'Internal server error' });
  }
};

export const getTables = async (req: Request, res: Response) => {
  const page = readCatalogPage(req.query);
  if (!page) return res.status(400).json({ message: 'Invalid sort order' });
  const databaseId = parseId(req.query.databaseId);
  if (databaseId === null) return res.status(400).json({ message: 'Database ID is required' });

  try {
    const result = await tables.list(req.user!.userId, databaseId, page);
    if (!result) return res.status(404).json({ message: 'Database not found or access denied' });
    return res.json(result);
  } catch (error) {
    console.error('Get tables error:', error);
    return res.status(500).json({ message: 'Internal server error' });
  }
};

export const getTableById = async (req: Request, res: Response) => {
  const id = parseId(req.params.id);
  if (id === null) return res.status(400).json({ message: 'Invalid table ID' });

  try {
    const table = await tables.find(req.user!.userId, id);
    if (!table) return res.status(404).json({ message: 'Table not found' });
    return res.json(table);
  } catch (error) {
    console.error('Get table error:', error);
    return res.status(500).json({ message: 'Internal server error' });
  }
};

export const deleteTable = async (req: Request, res: Response) => {
  const id = parseId(req.params.id);
  if (id === null) return res.status(400).json({ message: 'Invalid table ID' });

  try {
    if (!(await tables.remove(req.user!.userId, id))) {
      return res.status(404).json({ message: 'Table not found' });
    }
    return res.json({ message: 'Table deleted successfully' });
  } catch (error) {
    console.error('Delete table error:', error);
    return res.status(500).json({ message: 'Internal server error' });
  }
};
