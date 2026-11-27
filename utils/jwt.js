const jwt = require('jsonwebtoken');

const generateToken = (id, sessionId) => {
  return jwt.sign({ userId: id }, process.env.JWT_SECRET, { algorithm: 'HS256', expiresIn: '7d', ...(sessionId ? { jwtid: sessionId } : {}) });
};

const verifyToken = (token) => {
  return jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
};

module.exports = { generateToken, verifyToken };
