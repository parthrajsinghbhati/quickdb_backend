import type { Request, Response } from 'express';
import records from '../services/records';
import { errorCode } from '../utils/errors';
import { readPage } from '../utils/pagination';

function recordHandler(status: number, run: (req: Request, userId: number) => Promise<unknown>) {
  return async (req: Request, res: Response) => {
    try {
      return res.status(status).json(await run(req, req.user!.userId));
    } catch (error) {
      if (error instanceof Error && 'status' in error && typeof error.status === 'number') {
        return res.status(error.status).json({ message: error.message });
      }
      console.error('Record request failed:', req.method, errorCode(error));
      return res.status(500).json({ message: 'Internal server error' });
    }
  };
}

export const createRecord = recordHandler(201, (req, userId) =>
  records.save(userId, req.params.tableId, req.body),
);

export const getRecords = recordHandler(200, (req, userId) =>
  records.list(userId, req.params.tableId, readPage(req.query, 10)),
);

export const getRecordById = recordHandler(200, (req, userId) =>
  records.find(userId, req.params.tableId, req.params.id),
);

export const updateRecord = recordHandler(200, (req, userId) =>
  records.save(userId, req.params.tableId, req.body, req.params.id),
);

export const deleteRecord = recordHandler(200, async (req, userId) => {
  await records.remove(userId, req.params.tableId, req.params.id);
  return { message: 'Record deleted successfully' };
});
