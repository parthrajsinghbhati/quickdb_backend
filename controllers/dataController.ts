import { errorCode } from '../utils/errors';
import type { Request, Response } from 'express';
import prisma from '../config/database';

import { RecordService } from '../services/RecordService';
import { PrismaRecordRepository } from '../services/PrismaRecordRepository';
const recordService = new RecordService(new PrismaRecordRepository(prisma));

function saveRecord(status: number, updating: boolean) {
  return async (req: Request, res: Response) => {
    try {
      const record = await recordService.save(req.user!.userId, req.params.tableId, req.body, updating ? req.params.id : undefined);
      if (!record) return res.status(404).json({ message: 'Table or record not found' });
      return res.status(status).json(record);
    } catch (error) {
      if (error instanceof Error && "status" in error && typeof error.status === "number") {
        return res.status(error.status).json({ message: error.message });
      }
      console.error('Save record error:', errorCode(error));
      return res.status(500).json({ message: 'Internal server error' });
    }
  };
}

export const createRecord = saveRecord(201, false);

export const getRecords = async (req: Request, res: Response) => {
  try {
    const { tableId } = req.params;
    const userId = req.user!.userId;
    const page = parseInt(String(req.query.page)) || 1;
    const limit = parseInt(String(req.query.limit)) || 10;
    const skip = (page - 1) * limit;

    // Verify table belongs to user's database
    const table = await prisma.table.findFirst({
      where: {
        id: parseInt(tableId),
        database: {
          userId
        }
      }
    });

    if (!table) {
      return res.status(404).json({ message: 'Table not found or access denied' });
    }

    const [records, total] = await Promise.all([
      prisma.record.findMany({
        where: { tableId: parseInt(tableId) },
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' }
      }),
      prisma.record.count({ where: { tableId: parseInt(tableId) } })
    ]);

    res.json({
      records,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit)
      }
    });
  } catch (error) {
    console.error('Get records error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
};

export const getRecordById = async (req: Request, res: Response) => {
  try {
    const { tableId, id } = req.params;
    const userId = req.user!.userId;

    // Verify table belongs to user's database
    const table = await prisma.table.findFirst({
      where: {
        id: parseInt(tableId),
        database: {
          userId
        }
      }
    });

    if (!table) {
      return res.status(404).json({ message: 'Table not found or access denied' });
    }

    const record = await prisma.record.findFirst({
      where: {
        id: parseInt(id),
        tableId: parseInt(tableId)
      }
    });

    if (!record) {
      return res.status(404).json({ message: 'Record not found' });
    }

    res.json(record);
  } catch (error) {
    console.error('Get record error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
};

export const updateRecord = saveRecord(200, true);

export const deleteRecord = async (req: Request, res: Response) => {
  try {
    const { tableId, id } = req.params;
    const userId = req.user!.userId;

    // Verify table belongs to user's database
    const table = await prisma.table.findFirst({
      where: {
        id: parseInt(tableId),
        database: {
          userId
        }
      }
    });

    if (!table) {
      return res.status(404).json({ message: 'Table not found or access denied' });
    }

    const record = await prisma.record.findFirst({
      where: {
        id: parseInt(id),
        tableId: parseInt(tableId)
      }
    });

    if (!record) {
      return res.status(404).json({ message: 'Record not found' });
    }

    await prisma.record.delete({
      where: { id: parseInt(id) }
    });

    res.json({ message: 'Record deleted successfully' });
  } catch (error) {
    console.error('Delete record error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
};
