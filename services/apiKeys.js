const prisma = require('../config/database.js');
const ApiKeyService = require('./ApiKeyService.js');

module.exports = new ApiKeyService(prisma.apiKey, prisma.table);
