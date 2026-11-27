const bcrypt = require('bcryptjs');
const { randomUUID } = require('node:crypto');
const { validationResult } = require('express-validator');
const prisma = require('../config/database.js');
const sessions = require('../services/sessions.js');

const dummyHash = bcrypt.hashSync(randomUUID(), 10);
const publicUser = ({ id, name, email }) => ({ id, name, email });

function invalidCredentials(res) {
  return res.status(401).json({ message: 'Invalid email or password' });
}

exports.register = async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array().map(({ msg }) => ({ msg })) });
  }

  try {
    const { name, email, password } = req.body;
    const hashedPassword = await bcrypt.hash(password, 10);
    const result = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({ data: { name, email, password: hashedPassword } });
      return { token: await sessions.create(user.id, tx), user: publicUser(user) };
    });
    return res.status(201).json({ message: 'User registered successfully', ...result });
  } catch (error) {
    if (error.code === 'P2002') return res.status(400).json({ message: 'User already exists' });
    console.error('Registration error:', error.code ?? error.name);
    return res.status(500).json({ message: 'Internal server error' });
  }
};

exports.login = async (req, res) => {
  if (!validationResult(req).isEmpty()) return invalidCredentials(res);

  try {
    const { email, password } = req.body;
    const user = await prisma.user.findUnique({ where: { email } });
    const matches = await bcrypt.compare(password, user?.password ?? dummyHash);
    if (!user || !matches) return invalidCredentials(res);

    return res.json({
      message: 'Login successful',
      token: await sessions.create(user.id),
      user: publicUser(user),
    });
  } catch (error) {
    console.error('Login error:', error.code ?? error.name);
    return res.status(500).json({ message: 'Internal server error' });
  }
};

exports.logout = async (req, res) => {
  try {
    await sessions.revoke(req.user.sessionId, req.user.userId);
    return res.json({ message: 'Logged out' });
  } catch (error) {
    console.error('Logout error:', error.code ?? error.name);
    return res.status(503).json({ message: 'Could not revoke the session' });
  }
};
