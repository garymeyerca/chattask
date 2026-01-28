import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { prisma } from '../config/database';
import { AppError } from './error.middleware';

export interface AuthRequest extends Request {
  userId?: string;
}

const JWT_SECRET = process.env.JWT_SECRET || 'dev-secret';

export interface JwtPayload {
  userId: string;
  iat: number;
  exp: number;
}

export function verifyToken(token: string): JwtPayload {
  return jwt.verify(token, JWT_SECRET) as JwtPayload;
}

export function generateToken(userId: string): string {
  return jwt.sign({ userId }, JWT_SECRET, { expiresIn: '7d' });
}

export function generateRefreshToken(userId: string): string {
  const refreshSecret = process.env.JWT_REFRESH_SECRET || 'dev-refresh-secret';
  return jwt.sign({ userId }, refreshSecret, { expiresIn: '30d' });
}

export async function authMiddleware(
  req: AuthRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new AppError(401, 'No token provided');
    }

    const token = authHeader.split(' ')[1];

    try {
      const payload = verifyToken(token);

      // Verify user still exists
      const user = await prisma.user.findUnique({
        where: { id: payload.userId },
      });

      if (!user) {
        throw new AppError(401, 'User not found');
      }

      req.userId = payload.userId;
      next();
    } catch (error) {
      if (error instanceof jwt.TokenExpiredError) {
        throw new AppError(401, 'Token expired');
      }
      throw new AppError(401, 'Invalid token');
    }
  } catch (error) {
    next(error);
  }
}

// Check if user is a member of a group
export async function groupMemberMiddleware(
  req: AuthRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const groupId = req.params.groupId || req.params.id;
    const userId = req.userId;

    if (!groupId || !userId) {
      throw new AppError(400, 'Missing group or user ID');
    }

    const membership = await prisma.groupMember.findUnique({
      where: {
        userId_groupId: { userId, groupId },
      },
    });

    if (!membership) {
      throw new AppError(403, 'Not a member of this group');
    }

    next();
  } catch (error) {
    next(error);
  }
}
