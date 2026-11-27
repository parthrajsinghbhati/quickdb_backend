import { errorCode } from '../utils/errors';
import type { Request, Response } from 'express';
import { validationResult } from 'express-validator';
import auth from '../services/AuthService';

function invalidCredentials(res: Response) {
  return res.status(401).json({ message: 'Invalid email or password' });
}

export const register = async (req: Request, res: Response) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array().map(({ msg }) => ({ msg })) });
  }

  try {
    const result = await auth.register(req.body);
    if (!result) return res.status(400).json({ message: 'User already exists' });
    return res.status(201).json({ message: 'User registered successfully', ...result });
  } catch (error) {
    console.error('Registration error:', errorCode(error));
    return res.status(500).json({ message: 'Internal server error' });
  }
};

export const login = async (req: Request, res: Response) => {
  if (!validationResult(req).isEmpty()) return invalidCredentials(res);

  try {
    const result = await auth.login(req.body);
    if (!result) return invalidCredentials(res);
    return res.json({ message: 'Login successful', ...result });
  } catch (error) {
    console.error('Login error:', errorCode(error));
    return res.status(500).json({ message: 'Internal server error' });
  }
};

export const logout = async (req: Request, res: Response) => {
  try {
    if (!req.user?.sessionId) return res.status(401).json({ message: 'Bearer session required' });
    await auth.logout(req.user.sessionId, req.user.userId);
    return res.json({ message: 'Logged out' });
  } catch (error) {
    console.error('Logout error:', errorCode(error));
    return res.status(503).json({ message: 'Could not revoke the session' });
  }
};
