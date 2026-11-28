import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { RoleName } from '@smart-canteen/types';
import { prisma } from '@smart-canteen/database';
import { env } from '../config/env';
import { AppError } from '../utils/AppError';

export interface AuthenticatedUser {
  id: string;
  email: string;
  name: string;
  role: RoleName;
  canteenId?: string | null;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}

export async function authenticate(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    const token =
      authHeader && authHeader.startsWith('Bearer ')
        ? authHeader.slice(7)
        : (req.cookies?.accessToken as string | undefined);

    if (!token) {
      throw new AppError('Authentication required.', 401, 'UNAUTHORIZED');
    }

    let decoded: { sub: string };
    try {
      decoded = jwt.verify(token, env.JWT_SECRET) as { sub: string };
    } catch {
      throw new AppError('Invalid or expired access token.', 401, 'TOKEN_EXPIRED');
    }

    const user = await prisma.user.findUnique({
      where: { id: decoded.sub },
      include: { staffProfile: { select: { canteenId: true } } },
    });

    if (!user || !user.isActive) {
      throw new AppError('User account is inactive or not found.', 401, 'UNAUTHORIZED');
    }

    req.user = {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role as RoleName,
      canteenId: user.staffProfile?.canteenId ?? null,
    };

    next();
  } catch (err) {
    next(err);
  }
}

export function requireRole(...allowedRoles: RoleName[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new AppError('Authentication required.', 401, 'UNAUTHORIZED'));
      return;
    }
    if (!allowedRoles.includes(req.user.role)) {
      next(new AppError('You do not have permission to perform this action.', 403, 'FORBIDDEN'));
      return;
    }
    next();
  };
}
