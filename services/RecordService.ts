import type { Prisma, Record as SavedRecord } from '@prisma/client';
import { TableSchema, ValidationError } from './TableSchema';
import { parseId } from '../utils/ids';
import { pagination, type Page } from '../utils/pagination';

export interface TableRecordWriter {
  find(id: number): Promise<SavedRecord | null>;
  reserve(): Promise<SavedRecord>;
  hasDuplicate(id: number, name: string, value: Prisma.InputJsonValue): Promise<boolean>;
  update(id: number, data: Prisma.InputJsonObject): Promise<SavedRecord>;
}

export interface RecordRepository {
  hasTable(userId: number, tableId: number): Promise<boolean>;
  list(userId: number, tableId: number, page: Page): Promise<[SavedRecord[], number]>;
  find(userId: number, tableId: number, recordId: number): Promise<SavedRecord | null>;
  remove(userId: number, tableId: number, recordId: number): Promise<boolean>;
  withOwnedTable<T>(
    userId: number,
    tableId: number,
    write: (columns: unknown, records: TableRecordWriter) => Promise<T>,
  ): Promise<T | null>;
}

class UniqueColumnError extends Error {
  readonly status = 409;
}

class RecordNotFoundError extends Error {
  readonly status = 404;
}

function parseRecordPathId(value: string) {
  const id = parseId(value);
  if (id === null) throw new ValidationError('Invalid table or record ID');
  return id;
}

export class RecordService {
  constructor(private readonly records: RecordRepository) {}

  private async requireTable(userId: number, tableId: number) {
    if (!(await this.records.hasTable(userId, tableId))) {
      throw new RecordNotFoundError('Table not found or access denied');
    }
  }

  async list(userId: number, rawTableId: string, page: Page) {
    const tableId = parseRecordPathId(rawTableId);
    await this.requireTable(userId, tableId);
    const [records, total] = await this.records.list(userId, tableId, page);
    return { records, pagination: pagination(page, total) };
  }

  async find(userId: number, rawTableId: string, rawRecordId: string) {
    const tableId = parseRecordPathId(rawTableId);
    const record = await this.records.find(userId, tableId, parseRecordPathId(rawRecordId));
    if (record) return record;
    await this.requireTable(userId, tableId);
    throw new RecordNotFoundError('Record not found');
  }

  async remove(userId: number, rawTableId: string, rawRecordId: string) {
    const tableId = parseRecordPathId(rawTableId);
    if (await this.records.remove(userId, tableId, parseRecordPathId(rawRecordId))) return;
    await this.requireTable(userId, tableId);
    throw new RecordNotFoundError('Record not found');
  }

  async save(userId: number, rawTableId: string, input: unknown, rawRecordId?: string) {
    const tableId = parseRecordPathId(rawTableId);
    const recordId = rawRecordId === undefined ? undefined : parseRecordPathId(rawRecordId);

    const record = await this.records.withOwnedTable(userId, tableId, async (columns, records) => {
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
    if (!record) throw new RecordNotFoundError('Table or record not found');
    return record;
  }
}
