import { Request, Response } from 'express';
import { env } from '../config/env';
import {
  getUserProfile,
  loginAdminUser,
  loginUser,
  refreshAuthTokens,
  registerStudent,
  revokeRefreshToken,
} from '../services/auth.service';
import { AppError } from '../utils/AppError';
import { sendSuccess } from '../utils/apiResponse';
import { asyncHandler } from '../utils/asyncHandler';

const REFRESH_COOKIE_OPTIONS = {
  httpOnly: true,
  sameSite: 'lax' as const,
  secure: env.NODE_ENV === 'production',
  maxAge: 7 * 24 * 60 * 60 * 1000,
};

export const register = asyncHandler(async (req: Request, res: Response) => {
  const result = await registerStudent(req.body);
  res.cookie('refreshToken', result.refreshToken, REFRESH_COOKIE_OPTIONS);
  return sendSuccess(res, result, 'Registration successful', 201);
});

export const login = asyncHandler(async (req: Request, res: Response) => {
  const result = await loginUser(req.body.email, req.body.password);
  res.cookie('refreshToken', result.refreshToken, REFRESH_COOKIE_OPTIONS);
  return sendSuccess(res, result, 'Login successful');
});

export const adminLogin = asyncHandler(async (req: Request, res: Response) => {
  const result = await loginAdminUser(req.body.username, req.body.password);
  res.cookie('refreshToken', result.refreshToken, REFRESH_COOKIE_OPTIONS);
  return sendSuccess(res, result, 'Admin login successful');
});

export const refresh = asyncHandler(async (req: Request, res: Response) => {
  const rawToken =
    (req.body?.refreshToken as string | undefined) ||
    (req.cookies?.refreshToken as string | undefined);
  if (!rawToken) throw new AppError('Refresh token required.', 401, 'MISSING_REFRESH_TOKEN');
  const result = await refreshAuthTokens(rawToken);
  res.cookie('refreshToken', result.refreshToken, REFRESH_COOKIE_OPTIONS);
  return sendSuccess(res, result, 'Token refreshed');
});

export const logout = asyncHandler(async (req: Request, res: Response) => {
  const rawToken =
    (req.body?.refreshToken as string | undefined) ||
    (req.cookies?.refreshToken as string | undefined);
  if (rawToken) await revokeRefreshToken(rawToken);
  res.clearCookie('refreshToken');
  return sendSuccess(res, null, 'Logged out successfully');
});

export const me = asyncHandler(async (req: Request, res: Response) => {
  const profile = await getUserProfile(req.user!.id);
  return sendSuccess(res, profile, 'Profile retrieved');
});
