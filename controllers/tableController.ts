import type { Request, Response } from 'express';
import { validationResult } from 'express-validator';
import { TableSchema, ValidationError } from '../services/TableSchema';
import prisma from '../config/database';
import { parseId } from '../utils/ids';

export const createTable = async (req: Request, res: Response) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ message: 'Invalid table definition' });
    const { name, columns } = req.body;
    const databaseId = parseId(req.body.databaseId);
    if (databaseId === null) return res.status(400).json({ message: 'Invalid database ID' });
    new TableSchema(columns);
    const userId = req.user!.userId;

    // Verify database belongs to user
    const database = await prisma.database.findFirst({
      where: {
        id: databaseId,
        userId
      }
    });

    if (!database) {
      return res.status(404).json({ message: 'Database not found or access denied' });
    }

    const table = await prisma.table.create({
      data: {
        name,
        databaseId,
        columns
      }
    });

    res.status(201).json(table);
  } catch (error) {
    if (error instanceof ValidationError) return res.status(400).json({ message: error.message });
    console.error('Create table error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
};

export const getTables = async (req: Request, res: Response) => {
  try {
    const databaseId = parseId(req.query.databaseId);
    const userId = req.user!.userId;
    const page = parseInt(String(req.query.page)) || 1;
    const limit = parseInt(String(req.query.limit)) || 9;
    const search = typeof req.query.search === 'string' ? req.query.search : '';
    const sortBy = req.query.sortBy || 'createdAt';
    const order = req.query.order ?? 'desc';
    if (order !== 'asc' && order !== 'desc') return res.status(400).json({ message: 'Invalid sort order' });
    const skip = (page - 1) * limit;

    if (!databaseId) {
      return res.status(400).json({ message: 'Database ID is required' });
    }

    // Verify database belongs to user
    const database = await prisma.database.findFirst({
      where: {
        id: databaseId,
        userId
      }
    });

    if (!database) {
      return res.status(404).json({ message: 'Database not found or access denied' });
    }

    const where = {
      databaseId: databaseId,
      name: {
        contains: search,
        mode: 'insensitive' as const
      }
    };
    
    const orderBy: { name?: 'asc' | 'desc'; createdAt?: 'asc' | 'desc' } = sortBy === 'name' ? { name: order } : { createdAt: order };

    const [tables, total] = await Promise.all([
      prisma.table.findMany({
        where,
        skip,
        take: limit,
        orderBy
      }),
      prisma.table.count({ where })
    ]);

    res.json({
      tables,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit)
      }
    });
  } catch (error) {
    console.error('Get tables error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
};

export const getTableById = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const userId = req.user!.userId;

    const table = await prisma.table.findUnique({
      where: { id: parseInt(id) },
      include: { database: true }
    });

    if (!table || table.database.userId !== userId) {
      return res.status(404).json({ message: 'Table not found' });
    }

    res.json(table);
  } catch (error) {
    console.error('Get table error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
};

export const deleteTable = async (req: Request, res: Response) => {
  const id = parseId(req.params.id);
  if (id === null) return res.status(400).json({ message: 'Invalid table ID' });

  try {
    const { count } = await prisma.table.deleteMany({
      where: { id, database: { userId: req.user!.userId } },
    });
    if (count === 0) {
      return res.status(404).json({ message: 'Table not found' });
    }

    res.json({ message: 'Table deleted successfully' });
  } catch (error) {
    console.error('Delete table error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
};
