import prisma from '../config/database';
import { PrismaRecordRepository } from './PrismaRecordRepository';
import { RecordService } from './RecordService';

export default new RecordService(new PrismaRecordRepository(prisma));
