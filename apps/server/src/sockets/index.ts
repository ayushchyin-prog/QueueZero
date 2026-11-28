import { Server as HttpServer } from 'http';
import { Server as SocketIOServer, Socket } from 'socket.io';
import jwt from 'jsonwebtoken';
import { prisma } from '@smart-canteen/database';
import { NowServingSnapshot, RoleName } from '@smart-canteen/types';
import { SOCKET_EVENTS } from '@smart-canteen/shared';
import { env } from '../config/env';
import { logger } from '../config/logger';

let io: SocketIOServer | null = null;

interface SocketUser {
  id: string;
  role: RoleName;
  canteenId?: string | null;
}

export function initSocketServer(httpServer: HttpServer): SocketIOServer {
  io = new SocketIOServer(httpServer, {
    cors: {
      origin: env.CLIENT_URL.split(',').map((s) => s.trim()),
      credentials: true,
    },
  });

  io.use(async (socket: Socket, next) => {
    try {
      const displayMode = socket.handshake.auth?.display === 'now_serving';
      if (displayMode) {
        // Public Now Serving TV/Kiosk display only receives sanitized token codes & counters
        (socket.data as { isDisplay: boolean }).isDisplay = true;
        return next();
      }

      const token =
        (socket.handshake.auth?.token as string | undefined) ||
        socket.handshake.headers.authorization?.replace('Bearer ', '');

      if (!token) {
        return next(new Error('Unauthorized socket connection'));
      }

      const decoded = jwt.verify(token, env.JWT_SECRET) as { sub: string };
      const user = await prisma.user.findUnique({
        where: { id: decoded.sub },
        include: { staffProfile: { select: { canteenId: true } } },
      });

      if (!user || !user.isActive) {
        return next(new Error('Unauthorized user'));
      }

      (socket.data as { user: SocketUser }).user = {
        id: user.id,
        role: user.role as RoleName,
        canteenId: user.staffProfile?.canteenId ?? null,
      };
      next();
    } catch {
      next(new Error('Invalid authentication token'));
    }
  });

  io.on('connection', (socket) => {
    const data = socket.data as { user?: SocketUser; isDisplay?: boolean };
    if (data.isDisplay) {
      socket.join('now_serving');
      logger.debug('Now Serving display connected');
      return;
    }

    const user = data.user;
    if (!user) return;

    socket.join(`user:${user.id}`);
    if (user.role === 'ADMIN') {
      socket.join('canteen:all');
    } else if (user.canteenId && (user.role === 'STAFF' || user.role === 'MANAGER')) {
      socket.join(`canteen:${user.canteenId}`);
    }

    socket.on('disconnect', () => {
      logger.debug('Socket disconnected', { userId: user.id });
    });
  });

  return io;
}

export function emitOrderStatusEvent(payload: {
  orderId: string;
  orderNumber: string;
  canteenId: string;
  userId: string;
  status: string;
  tokenCode?: string;
  counterName?: string;
  estimatedReadyAt?: string;
  updatedAt: string;
}): void {
  if (!io) return;
  io.to(`user:${payload.userId}`).emit(SOCKET_EVENTS.ORDER_UPDATED, payload);
  io.to(`canteen:${payload.canteenId}`).emit(SOCKET_EVENTS.ORDER_UPDATED, payload);
  io.to('canteen:all').emit(SOCKET_EVENTS.ORDER_UPDATED, payload);

  if (payload.status === 'READY') {
    io.to(`user:${payload.userId}`).emit(SOCKET_EVENTS.ORDER_READY, payload);
  }
}

export function emitNowServingUpdate(snapshot: NowServingSnapshot): void {
  if (!io) return;
  io.to('now_serving').emit(SOCKET_EVENTS.NOW_SERVING_UPDATED, snapshot);
  io.to(`canteen:${snapshot.canteenId}`).emit(SOCKET_EVENTS.NOW_SERVING_UPDATED, snapshot);
}

export function emitMenuAvailabilityEvent(
  canteenId: string,
  menuItemId: string,
  isAvailable: boolean
): void {
  if (!io) return;
  io.emit(SOCKET_EVENTS.MENU_AVAILABILITY_UPDATED, {
    canteenId,
    menuItemId,
    isAvailable,
    updatedAt: new Date().toISOString(),
  });
}

export function emitInventoryEvent(canteenId: string, item: unknown): void {
  if (!io) return;
  io.to(`canteen:${canteenId}`).emit(SOCKET_EVENTS.INVENTORY_UPDATED, item);
  io.to('canteen:all').emit(SOCKET_EVENTS.INVENTORY_UPDATED, item);
}

export function emitNotificationEvent(userId: string, notification: unknown): void {
  if (!io) return;
  io.to(`user:${userId}`).emit(SOCKET_EVENTS.NOTIFICATION_NEW, notification);
}
