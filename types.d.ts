declare namespace Express {
  interface Request {
    user?: { userId: number; sessionId?: string };
  }
}
