import { Request, Response } from 'express';
import { prisma } from '@smart-canteen/database';
import { splitGstAmounts } from '@smart-canteen/shared';
import {
  calculateDynamicQueueEstimate,
  createOrder,
  getNowServingSnapshot,
  getOrderDetails,
  listMyGiftCards,
  scratchGiftCard,
  transitionOrderStatus,
  verifyAndCollectPickup,
} from '../services/order.service';
import { AppError } from '../utils/AppError';
import { sendSuccess } from '../utils/apiResponse';
import { asyncHandler } from '../utils/asyncHandler';

export const getNowServing = asyncHandler(async (req: Request, res: Response) => {
  const canteenId = req.query.canteenId ? String(req.query.canteenId) : undefined;
  const snapshot = await getNowServingSnapshot(canteenId);
  return sendSuccess(res, snapshot, 'Now serving snapshot fetched');
});

export const placeOrder = asyncHandler(async (req: Request, res: Response) => {
  const order = await createOrder({
    userId: req.user!.id,
    canteenId: req.body.canteenId,
    pickupSlotId: req.body.pickupSlotId,
    paymentMethod: req.body.paymentMethod,
    specialInstructions: req.body.specialInstructions,
    idempotencyKey: req.body.idempotencyKey,
    giftCode: req.body.giftCode,
    items: req.body.items,
  });

  return sendSuccess(
    res,
    order,
    order.deduplicated ? 'Order already created' : 'Order created successfully',
    order.deduplicated ? 200 : 201
  );
});

export const getMyOrders = asyncHandler(async (req: Request, res: Response) => {
  const page = Math.max(1, Number(req.query.page || 1));
  const limit = Math.min(50, Math.max(1, Number(req.query.limit || 20)));

  const [orders, total] = await Promise.all([
    prisma.order.findMany({
      where: { userId: req.user!.id },
      include: {
        items: { include: { menuItem: { select: { prepTimeMins: true } } } },
        payment: true,
        token: true,
        pickupSlot: true,
        counter: true,
        canteen: true,
        review: true,
        earnedGiftCard: true,
      },
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.order.count({ where: { userId: req.user!.id } }),
  ]);

  const enriched = await Promise.all(
    orders.map(async (o) => {
      const ownMaxPrep = Math.max(...o.items.map((i) => i.menuItem.prepTimeMins), 5);
      const queueInfo = await calculateDynamicQueueEstimate(
        o.canteenId,
        o.createdAt,
        o.status,
        ownMaxPrep
      );
      const gst = splitGstAmounts(o.taxAmount);
      return { ...o, ...gst, queueInfo };
    })
  );

  return sendSuccess(res, enriched, 'Orders fetched', 200, {
    page,
    limit,
    total,
    totalPages: Math.ceil(total / limit),
  });
});

export const getOrderById = asyncHandler(async (req: Request, res: Response) => {
  const details = await getOrderDetails(String(req.params.id), req.user!);
  return sendSuccess(res, details, 'Order details fetched');
});

export const cancelOrder = asyncHandler(async (req: Request, res: Response) => {
  const orderId = String(req.params.id);
  const order = await prisma.order.findUnique({ where: { id: orderId } });
  if (!order) throw new AppError('Order not found.', 404, 'NOT_FOUND');
  if (order.userId !== req.user!.id && req.user!.role === 'STUDENT') {
    throw new AppError('You can only cancel your own orders.', 403, 'FORBIDDEN');
  }
  if (['READY', 'COLLECTED', 'CANCELLED'].includes(order.status) && req.user!.role === 'STUDENT') {
    throw new AppError('Order cannot be cancelled at this stage.', 400, 'CANNOT_CANCEL');
  }

  const updated = await transitionOrderStatus({
    orderId: order.id,
    targetStatus: 'CANCELLED',
    actorId: req.user!.id,
    actorRole: req.user!.role,
    note: req.body?.reason || 'Cancelled by student',
  });
  return sendSuccess(res, updated, 'Order cancelled');
});

export const verifyPickupByOrderRoute = asyncHandler(async (req: Request, res: Response) => {
  const result = await verifyAndCollectPickup({
    orderIdParam: String(req.params.id),
    qrPayload: req.body.qrPayload,
    tokenCode: req.body.tokenCode,
    confirmCollection: req.body.confirmCollection ?? true,
    collectCash: req.body.collectCash,
    staffId: req.user!.id,
    staffRole: req.user!.role,
    staffCanteenId: req.user!.canteenId,
  });
  return sendSuccess(res, result, result.collected ? 'Order collected' : 'Token verified');
});

export const getMyGiftCards = asyncHandler(async (req: Request, res: Response) => {
  const cards = await listMyGiftCards(req.user!.id);
  return sendSuccess(res, cards, 'Gift scratch cards fetched');
});

export const scratchGift = asyncHandler(async (req: Request, res: Response) => {
  const card = await scratchGiftCard(req.user!.id, String(req.params.cardId));
  return sendSuccess(res, card, 'Gift scratch card revealed!');
});
