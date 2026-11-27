import type { Prisma, Record as SavedRecord } from '@prisma/client';
import { TableSchema, ValidationError } from './TableSchema';
import { parseId } from '../utils/ids.js';

export interface TableRecordWriter {
  find(id: number): Promise<SavedRecord | null>;
  reserve(): Promise<SavedRecord>;
  hasDuplicate(id: number, name: string, value: Prisma.InputJsonValue): Promise<boolean>;
  update(id: number, data: Prisma.InputJsonObject): Promise<SavedRecord>;
}

export interface RecordWriteRepository {
  withOwnedTable<T>(
    userId: number,
    tableId: number,
    write: (columns: unknown, records: TableRecordWriter) => Promise<T>,
  ): Promise<T | null>;
}

class UniqueColumnError extends Error {
  readonly status = 409;
}

export class RecordService {
  private readonly records: RecordWriteRepository;

  constructor(records: RecordWriteRepository) {
    this.records = records;
  }

  async save(userId: number, rawTableId: string, input: unknown, rawRecordId?: string) {
    const tableId = parseId(rawTableId);
    const recordId = rawRecordId === undefined ? undefined : parseId(rawRecordId);
    if (tableId === null || recordId === null) throw new ValidationError('Invalid table or record ID');

    return this.records.withOwnedTable(userId, tableId, async (columns, records) => {
      const schema = new TableSchema(columns);
      const existing = recordId === undefined ? null : await records.find(recordId);
      if (recordId !== undefined && !existing) return null;

      const record = existing ?? await records.reserve();
      const data = schema.validate(input, { id: record.id, createdAt: record.createdAt, existing: existing?.data });
      for (const name of schema.uniqueColumns()) {
        const value = data[name];
        if (value !== undefined && value !== null && await records.hasDuplicate(record.id, name, value)) {
          throw new UniqueColumnError(`${name} must be unique`);
        }
      }
      return records.update(record.id, data);
    });
  }
}
