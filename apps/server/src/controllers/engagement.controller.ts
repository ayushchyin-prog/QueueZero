import { Request, Response } from 'express';
import { prisma } from '@smart-canteen/database';
import { AppError } from '../utils/AppError';
import { sendSuccess } from '../utils/apiResponse';
import { asyncHandler } from '../utils/asyncHandler';

export const listNotifications = asyncHandler(async (req: Request, res: Response) => {
  const notifications = await prisma.notification.findMany({
    where: { userId: req.user!.id },
    orderBy: { createdAt: 'desc' },
    take: 50,
  });
  const unreadCount = await prisma.notification.count({
    where: { userId: req.user!.id, isRead: false },
  });
  return sendSuccess(res, { notifications, unreadCount }, 'Notifications fetched');
});

export const markNotificationRead = asyncHandler(async (req: Request, res: Response) => {
  const id = String(req.params.id);
  if (id === 'all') {
    await prisma.notification.updateMany({
      where: { userId: req.user!.id, isRead: false },
      data: { isRead: true },
    });
  } else {
    await prisma.notification.updateMany({
      where: { id, userId: req.user!.id },
      data: { isRead: true },
    });
  }
  return sendSuccess(res, null, 'Notifications updated');
});

export const listFavorites = asyncHandler(async (req: Request, res: Response) => {
  const favs = await prisma.favoriteItem.findMany({
    where: { userId: req.user!.id },
    include: { menuItem: { include: { category: true } } },
    orderBy: { createdAt: 'desc' },
  });
  return sendSuccess(res, favs, 'Favorites fetched');
});

export const toggleFavorite = asyncHandler(async (req: Request, res: Response) => {
  const menuItemId = String(req.params.menuItemId);
  const existing = await prisma.favoriteItem.findUnique({
    where: { userId_menuItemId: { userId: req.user!.id, menuItemId } },
  });
  if (existing) {
    await prisma.favoriteItem.delete({ where: { id: existing.id } });
    return sendSuccess(res, { favorited: false }, 'Removed from favorites');
  }
  await prisma.favoriteItem.create({
    data: { userId: req.user!.id, menuItemId },
  });
  return sendSuccess(res, { favorited: true }, 'Added to favorites', 201);
});

export const createReview = asyncHandler(async (req: Request, res: Response) => {
  const { orderId, rating, comment } = req.body;
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: { items: true, review: true },
  });

  if (!order || order.userId !== req.user!.id) {
    throw new AppError('Order not found.', 404, 'NOT_FOUND');
  }
  if (order.status !== 'COLLECTED') {
    throw new AppError('You can review an order after collecting it.', 400, 'ORDER_NOT_COLLECTED');
  }
  if (order.review) {
    throw new AppError('Review already submitted for this order.', 409, 'DUPLICATE_REVIEW');
  }

  const review = await prisma.$transaction(async (tx) => {
    const created = await tx.review.create({
      data: {
        orderId,
        userId: req.user!.id,
        rating,
        comment: comment ?? null,
      },
    });
    for (const item of order.items) {
      const m = await tx.menuItem.findUnique({ where: { id: item.menuItemId } });
      if (m) {
        const nextCount = m.ratingCount + 1;
        const nextAvg = Math.round(((m.ratingAvg * m.ratingCount + rating) / nextCount) * 10) / 10;
        await tx.menuItem.update({
          where: { id: m.id },
          data: { ratingAvg: nextAvg, ratingCount: nextCount },
        });
      }
    }
    return created;
  });

  return sendSuccess(res, review, 'Feedback submitted', 201);
});
