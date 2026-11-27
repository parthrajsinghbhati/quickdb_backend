import prisma from '../config/database';
import ApiKeyService from './ApiKeyService';

export default new ApiKeyService(prisma.apiKey, prisma.table);
