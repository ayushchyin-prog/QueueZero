import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { prisma, RoleType } from '@smart-canteen/database';
import { AuthUserDTO } from '@smart-canteen/types';
import { env } from '../config/env';
import { AppError } from '../utils/AppError';
import { recordAuditLog } from './audit.service';

function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function signAccessToken(userId: string, email: string, role: RoleType): string {
  return jwt.sign({ sub: userId, email, role }, env.JWT_SECRET, {
    expiresIn: env.JWT_EXPIRES_IN as jwt.SignOptions['expiresIn'],
  });
}

function signRefreshToken(userId: string): string {
  return jwt.sign({ sub: userId, jti: crypto.randomUUID() }, env.JWT_REFRESH_SECRET, {
    expiresIn: env.JWT_REFRESH_EXPIRES_IN as jwt.SignOptions['expiresIn'],
  });
}

export function formatUserDTO(user: {
  id: string;
  email: string;
  name: string;
  phone: string | null;
  role: RoleType;
  studentProfile?: { rollNumber: string; department: string; year: number } | null;
  staffProfile?: {
    employeeCode: string;
    designation: string;
    canteenId: string;
    canteen?: { name: string } | null;
  } | null;
}): AuthUserDTO {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    phone: user.phone,
    role: user.role,
    studentProfile: user.studentProfile ?? null,
    staffProfile: user.staffProfile
      ? {
          employeeCode: user.staffProfile.employeeCode,
          designation: user.staffProfile.designation,
          canteenId: user.staffProfile.canteenId,
          canteenName: user.staffProfile.canteen?.name,
        }
      : null,
  };
}

async function issueTokenPair(user: { id: string; email: string; role: RoleType }) {
  const accessToken = signAccessToken(user.id, user.email, user.role);
  const refreshToken = signRefreshToken(user.id);
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

  await prisma.refreshToken.create({
    data: {
      tokenHash: hashToken(refreshToken),
      userId: user.id,
      expiresAt,
    },
  });

  return { accessToken, refreshToken };
}

export async function registerStudent(input: {
  name: string;
  email: string;
  password: string;
  phone?: string;
  rollNumber: string;
  department: string;
  year: number;
}) {
  const existingEmail = await prisma.user.findUnique({ where: { email: input.email } });
  if (existingEmail) {
    throw new AppError('An account with this email already exists.', 409, 'EMAIL_EXISTS');
  }

  const existingRoll = await prisma.studentProfile.findUnique({
    where: { rollNumber: input.rollNumber },
  });
  if (existingRoll) {
    throw new AppError('This roll number is already registered.', 409, 'ROLL_EXISTS');
  }

  const passwordHash = await bcrypt.hash(input.password, 10);
  const user = await prisma.user.create({
    data: {
      email: input.email,
      passwordHash,
      name: input.name,
      phone: input.phone ?? null,
      role: RoleType.STUDENT,
      studentProfile: {
        create: {
          rollNumber: input.rollNumber,
          department: input.department,
          year: input.year,
        },
      },
    },
    include: {
      studentProfile: true,
      staffProfile: { include: { canteen: true } },
    },
  });

  const tokens = await issueTokenPair(user);
  await recordAuditLog({
    actorId: user.id,
    action: 'USER_REGISTERED',
    entity: 'User',
    entityId: user.id,
    newValue: { email: user.email, role: 'STUDENT' },
  });

  return { user: formatUserDTO(user), ...tokens };
}

export async function loginUser(email: string, password: string) {
  const user = await prisma.user.findUnique({
    where: { email: email.toLowerCase() },
    include: {
      studentProfile: true,
      staffProfile: { include: { canteen: true } },
    },
  });

  if (!user || !user.isActive) {
    throw new AppError('Invalid email or password.', 401, 'INVALID_CREDENTIALS');
  }

  const valid = await bcrypt.compare(password, user.passwordHash);
  if (!valid) {
    throw new AppError('Invalid email or password.', 401, 'INVALID_CREDENTIALS');
  }

  const tokens = await issueTokenPair(user);
  return { user: formatUserDTO(user), ...tokens };
}

export async function loginAdminUser(username: string, password: string) {
  const normalized = username.trim();
  const user = await prisma.user.findFirst({
    where: {
      isActive: true,
      role: { in: [RoleType.ADMIN, RoleType.MANAGER] },
      OR: [
        { name: { equals: normalized, mode: 'insensitive' } },
        { email: { equals: normalized.toLowerCase(), mode: 'insensitive' } },
      ],
    },
    include: {
      studentProfile: true,
      staffProfile: { include: { canteen: true } },
    },
  });

  if (!user) {
    throw new AppError('Invalid admin username or password.', 401, 'INVALID_ADMIN_CREDENTIALS');
  }

  const valid = await bcrypt.compare(password, user.passwordHash);
  if (!valid) {
    throw new AppError('Invalid admin username or password.', 401, 'INVALID_ADMIN_CREDENTIALS');
  }

  const tokens = await issueTokenPair(user);
  await recordAuditLog({
    actorId: user.id,
    action: 'ADMIN_LOGIN',
    entity: 'User',
    entityId: user.id,
    newValue: { username: user.name, role: user.role },
  });

  return { user: formatUserDTO(user), ...tokens };
}

export async function refreshAuthTokens(rawRefreshToken: string) {
  let decoded: { sub: string };
  try {
    decoded = jwt.verify(rawRefreshToken, env.JWT_REFRESH_SECRET) as { sub: string };
  } catch {
    throw new AppError('Invalid or expired refresh token.', 401, 'INVALID_REFRESH_TOKEN');
  }

  const tokenHash = hashToken(rawRefreshToken);
  const stored = await prisma.refreshToken.findUnique({
    where: { tokenHash },
    include: {
      user: {
        include: {
          studentProfile: true,
          staffProfile: { include: { canteen: true } },
        },
      },
    },
  });

  if (!stored || stored.revokedAt || stored.expiresAt < new Date() || !stored.user.isActive) {
    throw new AppError('Refresh token expired or revoked.', 401, 'INVALID_REFRESH_TOKEN');
  }

  if (stored.userId !== decoded.sub) {
    throw new AppError('Token mismatch.', 401, 'INVALID_REFRESH_TOKEN');
  }

  await prisma.refreshToken.update({
    where: { id: stored.id },
    data: { revokedAt: new Date() },
  });

  const tokens = await issueTokenPair(stored.user);
  return { user: formatUserDTO(stored.user), ...tokens };
}

export async function revokeRefreshToken(rawRefreshToken: string) {
  if (!rawRefreshToken) return;
  await prisma.refreshToken.updateMany({
    where: { tokenHash: hashToken(rawRefreshToken), revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

export async function getUserProfile(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: {
      studentProfile: true,
      staffProfile: { include: { canteen: true } },
    },
  });
  if (!user) throw new AppError('User not found.', 404, 'NOT_FOUND');
  return formatUserDTO(user);
}
