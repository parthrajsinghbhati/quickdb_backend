import type { Request, Response } from 'express';
import prisma from '../config/database';
import { parseId } from '../utils/ids';
import { validationResult } from 'express-validator';

export const createDatabase = async (req: Request, res: Response) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }

  const { name, description } = req.body;

  try {
    const userId = req.user!.userId;

    const database = await prisma.database.create({
      data: {
        name,
        description,
        userId,
      }
    });

    res.status(201).json(database);
  } catch (error) {
    console.error('Create database error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
};

export const getDatabases = async (req: Request, res: Response) => {
  try {
    const userId = req.user!.userId;
    const page = parseInt(String(req.query.page)) || 1;
    const limit = parseInt(String(req.query.limit)) || 9;
    const search = typeof req.query.search === 'string' ? req.query.search : '';
    const sortBy = req.query.sortBy || 'createdAt';
    const order = req.query.order ?? 'desc';
    if (order !== 'asc' && order !== 'desc') return res.status(400).json({ message: 'Invalid sort order' });
    const skip = (page - 1) * limit;

    const where = {
      userId,
      name: {
        contains: search,
        mode: 'insensitive' as const
      }
    };
    
    const orderBy: { name?: 'asc' | 'desc'; createdAt?: 'asc' | 'desc' } = sortBy === 'name' ? { name: order } : { createdAt: order };

    const [databases, total] = await Promise.all([
      prisma.database.findMany({
        where,
        skip,
        take: limit,
        orderBy,
        include: {
          _count: {
            select: { tables: true }
          }
        }
      }),
      prisma.database.count({ where })
    ]);

    res.json({
      databases,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit)
      }
    });
  } catch (error) {
    console.error('Get databases error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
};

export const getDatabaseStats = async (req: Request, res: Response) => {
  try {
    const userId = req.user!.userId;
    const [databases, tables] = await Promise.all([
      prisma.database.count({ where: { userId } }),
      prisma.table.count({ where: { database: { userId } } }),
    ]);
    res.set('Cache-Control', 'no-store');
    return res.json({ databases, tables });
  } catch (error) {
    console.error('Get database stats error:', error);
    return res.status(500).json({ message: 'Could not load dashboard totals' });
  }
};

export const getDatabaseById = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const userId = req.user!.userId;

    const database = await prisma.database.findFirst({
      where: {
        id: parseInt(id),
        userId
      }
    });

    if (!database) {
      return res.status(404).json({ message: 'Database not found' });
    }

    res.json(database);
  } catch (error) {
    console.error('Get database error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
};

export const deleteDatabase = async (req: Request, res: Response) => {
  const id = parseId(req.params.id);
  if (id === null) return res.status(400).json({ message: 'Invalid database ID' });

  try {
    const { count } = await prisma.database.deleteMany({
      where: { id, userId: req.user!.userId },
    });
    if (count === 0) {
      return res.status(404).json({ message: 'Database not found' });
    }

    res.json({ message: 'Database deleted successfully' });
  } catch (error) {
    console.error('Delete database error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
};
