import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";

export interface AuthenticatedRequest extends Request {
  user?: {
    sub: string;
    email?: string;
    role?: string;
  };
  correlationId?: string;
}

export function requireAuth(jwtSecret: string) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      res.status(401).json({ detail: "Missing or invalid Authorization header." });
      return;
    }

    const token = authHeader.slice(7).trim();
    try {
      const decoded = jwt.verify(token, jwtSecret) as {
        sub?: string;
        email?: string;
        role?: string;
      };
      if (!decoded || !decoded.sub) {
        res.status(401).json({ detail: "Invalid token payload." });
        return;
      }
      req.user = {
        sub: decoded.sub,
        email: decoded.email,
        role: decoded.role,
      };
      next();
    } catch {
      res.status(401).json({ detail: "Invalid or expired access token." });
    }
  };
}

