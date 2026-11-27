import jwt = require('jsonwebtoken');

const generateToken = (id: number, sessionId?: string) => {
  return jwt.sign({ userId: id }, process.env.JWT_SECRET!, { algorithm: 'HS256', expiresIn: '7d', ...(sessionId ? { jwtid: sessionId } : {}) });
};

const verifyToken = (token: string) => {
  const claims = jwt.verify(token, process.env.JWT_SECRET!, { algorithms: ['HS256'] });
  if (typeof claims === 'string') throw new Error('Invalid session claims');
  return claims;
};

export { generateToken, verifyToken };
