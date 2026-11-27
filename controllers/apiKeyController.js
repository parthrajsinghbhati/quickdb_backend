const apiKeys = require('../services/apiKeys.js');
const { parseId } = require('../utils/ids.js');

exports.generateApiKey = async (req, res) => {
  const name = req.body?.name;
  if (name !== undefined && (typeof name !== 'string' || name.trim().length > 100)) {
    return res.status(400).json({ message: 'API key names must be at most 100 characters' });
  }
  const tableId = parseId(req.body?.tableId);
  if (tableId === null) return res.status(400).json({ message: 'A valid table ID is required' });

  const { access = 'read' } = req.body;
  if (access !== 'read' && access !== 'read-write') {
    return res.status(400).json({ message: 'Access must be read or read-write' });
  }

  try {
    const apiKey = await apiKeys.create(req.user.userId, {
      name: name?.trim() || 'Untitled Key', tableId, canWrite: access === 'read-write',
    });
    if (!apiKey) return res.status(404).json({ message: 'Table not found' });
    return res.status(201).json(apiKey);
  } catch (error) {
    console.error('Generate API key error:', error.code ?? error.name);
    return res.status(500).json({ message: 'Internal server error' });
  }
};

exports.getApiKeys = async (req, res) => {
  try {
    return res.json(await apiKeys.list(req.user.userId));
  } catch (error) {
    console.error('Get API keys error:', error.code ?? error.name);
    return res.status(500).json({ message: 'Internal server error' });
  }
};

exports.getGrantTables = async (req, res) => {
  const after = parseId(req.query.after);
  if (req.query.after !== undefined && after === null) {
    return res.status(400).json({ message: 'Invalid table cursor' });
  }

  try {
    return res.json(await apiKeys.listTables(req.user.userId, after));
  } catch (error) {
    console.error('List API key tables error:', error.code ?? error.name);
    return res.status(500).json({ message: 'Internal server error' });
  }
};

exports.revokeApiKey = async (req, res) => {
  const id = parseId(req.params.id);
  if (id === null) {
    return res.status(400).json({ message: 'Invalid API key ID' });
  }

  try {
    const revoked = await apiKeys.revoke(req.user.userId, id);
    if (!revoked) return res.status(404).json({ message: 'API key not found' });
    return res.json({ message: 'API key revoked successfully' });
  } catch (error) {
    console.error('Revoke API key error:', error.code ?? error.name);
    return res.status(500).json({ message: 'Internal server error' });
  }
};
