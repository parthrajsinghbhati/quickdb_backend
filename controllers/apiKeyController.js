const apiKeys = require('../services/apiKeys.js');

exports.generateApiKey = async (req, res) => {
  const name = req.body?.name;
  if (name !== undefined && (typeof name !== 'string' || name.trim().length > 100)) {
    return res.status(400).json({ message: 'API key names must be at most 100 characters' });
  }

  try {
    const apiKey = await apiKeys.create(req.user.userId, name?.trim() || 'Untitled Key');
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

exports.revokeApiKey = async (req, res) => {
  const { id } = req.params;
  if (!/^[1-9]\d{0,9}$/.test(id) || Number(id) > 2147483647) {
    return res.status(400).json({ message: 'Invalid API key ID' });
  }

  try {
    const revoked = await apiKeys.revoke(req.user.userId, Number(id));
    if (!revoked) return res.status(404).json({ message: 'API key not found' });
    return res.json({ message: 'API key revoked successfully' });
  } catch (error) {
    console.error('Revoke API key error:', error.code ?? error.name);
    return res.status(500).json({ message: 'Internal server error' });
  }
};
