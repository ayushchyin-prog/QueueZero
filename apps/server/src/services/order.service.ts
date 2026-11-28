import crypto from 'crypto';
import {
  GiftRewardType,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  prisma,
} from '@smart-canteen/database';
import {
  calculateOrderPricing,
  canTransitionOrderStatus,
  splitGstAmounts,
} from '@smart-canteen/shared';
import { NowServingSnapshot } from '@smart-canteen/types';
import { AppError } from '../utils/AppError';
import {
  createQrSignature,
  formatSequentialToken,
  generateOrderNumber,
  generateQrDataUrl,
  parseQrInput,
  roundCurrency,
} from '../utils/tokenGenerator';
import {
  emitNowServingUpdate,
  emitOrderStatusEvent,
} from '../sockets';
import { createAndSendNotification } from './notification.service';
import { recordAuditLog } from './audit.service';
import { getPaymentGateway } from './payment.service';

interface CreateOrderInput {
  userId: string;
  canteenId: string;
  pickupSlotId?: string | null;
  paymentMethod: PaymentMethod;
  specialInstructions?: string;
  idempotencyKey?: string;
  giftCode?: string;
  items?: Array<{ menuItemId: string; quantity: number }>;
}

function generateGiftCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.randomBytes(4);
  let suffix = '';
  for (let i = 0; i < 4; i++) {
    suffix += chars[bytes[i] % chars.length];
  }
  return `GIFT-${suffix}`;
}

function pickRandomGiftReward(): { rewardType: GiftRewardType; rewardValue: number } {
  const pool: Array<{ rewardType: GiftRewardType; rewardValue: number }> = [
    { rewardType: GiftRewardType.DISCOUNT, rewardValue: 15 },
    { rewardType: GiftRewardType.DISCOUNT, rewardValue: 20 },
    { rewardType: GiftRewardType.DISCOUNT, rewardValue: 25 },
    { rewardType: GiftRewardType.CASHBACK, rewardValue: 15 },
    { rewardType: GiftRewardType.CASHBACK, rewardValue: 20 },
  ];
  return pool[crypto.randomInt(0, pool.length)];
}

export async function getNowServingSnapshot(canteenId?: string): Promise<NowServingSnapshot> {
  const canteen = canteenId
    ? await prisma.canteen.findUnique({ where: { id: canteenId } })
    : await prisma.canteen.findFirst({ where: { isActive: true } });

  if (!canteen) {
    throw new AppError('No active canteen found.', 404, 'NOT_FOUND');
  }

  const [readyOrders, preparingOrders] = await Promise.all([
    prisma.order.findMany({
      where: { canteenId: canteen.id, status: 'READY' },
      include: { token: true, counter: true },
      orderBy: [{ readyAt: 'desc' }, { updatedAt: 'desc' }],
      take: 16,
    }),
    prisma.order.findMany({
      where: { canteenId: canteen.id, status: 'PREPARING' },
      include: { token: true },
      orderBy: { createdAt: 'asc' },
      take: 12,
    }),
  ]);

  const readyTokens = readyOrders
    .filter((o) => o.token)
    .map((o) => ({
      orderId: o.id,
      orderNumber: o.orderNumber,
      tokenCode: o.token!.tokenCode,
      counterName: o.counter?.name ?? 'Counter 1',
      readyAt: (o.readyAt ?? o.updatedAt).toISOString(),
    }));

  const currentServing = readyTokens.length > 0 ? readyTokens[0] : null;

  const preparingTokens = preparingOrders
    .filter((o) => o.token)
    .map((o) => ({
      orderId: o.id,
      tokenCode: o.token!.tokenCode,
      estimatedReadyAt: o.estimatedReadyAt?.toISOString() ?? null,
    }));

  return {
    canteenId: canteen.id,
    canteenName: canteen.name,
    currentServing,
    readyTokens,
    preparingTokens,
  };
}

export async function broadcastNowServing(canteenId: string) {
  try {
    const snapshot = await getNowServingSnapshot(canteenId);
    emitNowServingUpdate(snapshot);
  } catch {
    // non-fatal
  }
}

export async function calculateDynamicQueueEstimate(
  canteenId: string,
  orderCreatedAt: Date,
  status: OrderStatus,
  ownPrepMins = 6
) {
  if (['READY', 'COLLECTED', 'CANCELLED'].includes(status)) {
    return {
      ordersAhead: 0,
      queuePosition: 0,
      avgPrepMinutes: 0,
      estimatedWaitMinutes: 0,
      estimatedReadyAt: null,
      isEstimate: true,
    };
  }

  const aheadOrders = await prisma.order.findMany({
    where: {
      canteenId,
      status: { in: ['RECEIVED', 'PREPARING'] },
      createdAt: { lt: orderCreatedAt },
    },
    include: {
      items: {
        include: { menuItem: { select: { prepTimeMins: true } } },
      },
    },
  });

  const ordersAhead = aheadOrders.length;

  // Dynamic kitchen average prep time based on active queue items (falls back to own items)
  let totalPrepSample = 0;
  let sampleCount = 0;
  for (const o of aheadOrders) {
    const orderMaxPrep = Math.max(
      ...o.items.map((i) => i.menuItem.prepTimeMins),
      4
    );
    // Parallel kitchen stations reduce marginal time per queued order
    totalPrepSample += Math.max(2, Math.round(orderMaxPrep * 0.45));
    sampleCount += 1;
  }

  const avgPrepMinutes =
    sampleCount > 0 ? Math.max(2, Math.round(totalPrepSample / sampleCount)) : 3;

  const ownRemaining =
    status === 'PREPARING' ? Math.max(2, Math.ceil(ownPrepMins * 0.5)) : ownPrepMins;

  const estimatedWaitMinutes = Math.max(
    2,
    ordersAhead * avgPrepMinutes + ownRemaining
  );
  const estimatedReadyAt = new Date(
    Date.now() + estimatedWaitMinutes * 60 * 1000
  ).toISOString();

  return {
    ordersAhead,
    queuePosition: ordersAhead + 1,
    avgPrepMinutes,
    estimatedWaitMinutes,
    estimatedReadyAt,
    isEstimate: true,
  };
}

export async function createOrder(input: CreateOrderInput) {
  if (input.idempotencyKey) {
    const existing = await prisma.order.findUnique({
      where: { idempotencyKey: input.idempotencyKey },
      include: {
        items: true,
        payment: true,
        token: true,
        pickupSlot: true,
        counter: true,
        canteen: true,
      },
    });
    if (existing) {
      const qrDataUrl = existing.token
        ? await generateQrDataUrl(existing.token.tokenCode, existing.token.qrSignature)
        : null;
      const gst = splitGstAmounts(existing.taxAmount ?? 0);
      return { ...existing, ...gst, qrDataUrl, deduplicated: true };
    }
  }

  const createdOrder = await prisma.$transaction(async (tx) => {
    const canteen = await tx.canteen.findUnique({
      where: { id: input.canteenId },
      include: { counters: { where: { isActive: true }, orderBy: { code: 'asc' } } },
    });
    if (!canteen || !canteen.isActive) {
      throw new AppError('Selected canteen is unavailable.', 400, 'CANTEEN_UNAVAILABLE');
    }

    if (input.paymentMethod === 'CASH' && !canteen.acceptsCash) {
      throw new AppError('Cash at counter is disabled for this canteen.', 400, 'CASH_DISABLED');
    }

    let itemsToOrder = input.items;
    if (!itemsToOrder || itemsToOrder.length === 0) {
      const cart = await tx.cart.findUnique({
        where: { userId_canteenId: { userId: input.userId, canteenId: input.canteenId } },
        include: { items: true },
      });
      if (!cart || cart.items.length === 0) {
        throw new AppError('Your cart is empty. Add items before ordering.', 400, 'EMPTY_CART');
      }
      itemsToOrder = cart.items.map((ci) => ({
        menuItemId: ci.menuItemId,
        quantity: ci.quantity,
      }));
    }

    const menuItemIds = itemsToOrder.map((i) => i.menuItemId);
    const dbItems = await tx.menuItem.findMany({
      where: { id: { in: menuItemIds }, canteenId: input.canteenId },
    });
    const menuMap = new Map(dbItems.map((m) => [m.id, m]));

    // Recalculate prices server-side only (never trust frontend prices)
    let subtotal = 0;
    let maxPrepTime = 4;
    const orderItemsData: Array<{
      menuItemId: string;
      itemName: string;
      unitPrice: number;
      quantity: number;
      totalPrice: number;
    }> = [];

    for (const reqItem of itemsToOrder) {
      const dbItem = menuMap.get(reqItem.menuItemId);
      if (!dbItem) {
        throw new AppError('Menu item not found.', 400, 'ITEM_NOT_FOUND');
      }
      if (!dbItem.isAvailable) {
        throw new AppError(`${dbItem.name} is currently out of stock.`, 400, 'ITEM_OUT_OF_STOCK');
      }
      const lineTotal = roundCurrency(dbItem.price * reqItem.quantity);
      subtotal = roundCurrency(subtotal + lineTotal);
      if (dbItem.prepTimeMins > maxPrepTime) maxPrepTime = dbItem.prepTimeMins;

      orderItemsData.push({
        menuItemId: dbItem.id,
        itemName: dbItem.name,
        unitPrice: dbItem.price,
        quantity: reqItem.quantity,
        totalPrice: lineTotal,
      });
    }

    // Reserve pickup slot capacity atomically if a slot was selected
    if (input.pickupSlotId) {
      const slot = await tx.pickupSlot.findUnique({ where: { id: input.pickupSlotId } });
      if (!slot || slot.canteenId !== input.canteenId || !slot.isActive) {
        throw new AppError('Invalid pickup slot selected.', 400, 'INVALID_SLOT');
      }
      const reserved = await tx.pickupSlot.updateMany({
        where: {
          id: slot.id,
          isActive: true,
          bookedCount: { lt: slot.maxCapacity },
        },
        data: { bookedCount: { increment: 1 } },
      });
      if (reserved.count === 0) {
        throw new AppError('Pickup slot is full. Please choose another time.', 409, 'SLOT_FULL');
      }
    }

    const priorOrdersCount = await tx.order.count({
      where: { userId: input.userId, status: { not: 'CANCELLED' } },
    });
    const isFirstOrder = priorOrdersCount === 0;

    let redeemedCard: {
      id: string;
      code: string;
      rewardType: GiftRewardType;
      rewardValue: number;
      scratchedAt: Date | null;
    } | null = null;

    if (input.giftCode && input.giftCode.trim()) {
      if (isFirstOrder) {
        throw new AppError(
          'First order already includes automatic 20% discount & 10% cashback. Save gift codes for your next order!',
          400,
          'GIFT_NOT_NEEDED_FIRST_ORDER'
        );
      }
      const normalizedCode = input.giftCode.trim().toUpperCase();
      const card = await tx.giftScratchCard.findUnique({ where: { code: normalizedCode } });
      if (!card || card.userId !== input.userId) {
        throw new AppError('Invalid gift code for your account.', 400, 'INVALID_GIFT_CODE');
      }
      if (card.isRedeemed) {
        throw new AppError('This gift code has already been redeemed.', 409, 'GIFT_ALREADY_REDEEMED');
      }
      if (card.expiresAt < new Date()) {
        throw new AppError('This gift code has expired.', 400, 'GIFT_EXPIRED');
      }
      if (subtotal < card.minOrderAmount) {
        throw new AppError(
          `Minimum order of ₹${card.minOrderAmount} required to apply gift code ${card.code}.`,
          400,
          'GIFT_MIN_ORDER_NOT_MET'
        );
      }
      redeemedCard = card;
    }

    const pricing = calculateOrderPricing(
      subtotal,
      isFirstOrder,
      redeemedCard
        ? {
          code: redeemedCard.code,
          rewardType: redeemedCard.rewardType,
          rewardValue: redeemedCard.rewardValue,
        }
        : null
    );

    const activeAhead = await tx.order.count({
      where: {
        canteenId: input.canteenId,
        status: { in: ['RECEIVED', 'PREPARING'] },
      },
    });
    const estimatedWaitMins = Math.max(3, activeAhead * 3 + maxPrepTime);
    const estimatedReadyAt = new Date(Date.now() + estimatedWaitMins * 60 * 1000);

    const isCash = input.paymentMethod === 'CASH';
    const initialStatus: OrderStatus = isCash ? 'RECEIVED' : 'PLACED';
    const counterId =
      canteen.counters.length > 0
        ? canteen.counters[activeAhead % canteen.counters.length].id
        : null;

    const orderNumber = generateOrderNumber();

    const order = await tx.order.create({
      data: {
        orderNumber,
        idempotencyKey: input.idempotencyKey ?? null,
        userId: input.userId,
        canteenId: input.canteenId,
        counterId,
        pickupSlotId: input.pickupSlotId ?? null,
        status: initialStatus,
        subtotal: pricing.subtotal,
        discountAmount: pricing.discountAmount,
        cashbackAmount: pricing.cashbackAmount,
        promoCodeApplied: pricing.promoCodeApplied,
        taxAmount: pricing.taxAmount,
        totalAmount: pricing.totalAmount,
        specialInstructions: input.specialInstructions ?? null,
        estimatedReadyAt,
        receivedAt: isCash ? new Date() : null,
        items: { create: orderItemsData },
        statusHistory: {
          create: isCash
            ? [
              { toStatus: 'PLACED', changedById: input.userId, note: 'Order placed' },
              {
                fromStatus: 'PLACED',
                toStatus: 'RECEIVED',
                changedById: input.userId,
                note: 'Cash at counter selected — sent to kitchen queue',
              },
            ]
            : [{ toStatus: 'PLACED', changedById: input.userId, note: 'Awaiting payment verification' }],
        },
        payment: {
          create: {
            method: input.paymentMethod,
            status: PaymentStatus.PENDING,
            amount: pricing.totalAmount,
            provider: isCash ? 'cash' : getPaymentGateway().providerName,
          },
        },
      },
    });

    // Generate unique sequential human-readable token (e.g. A106, A107...)
    const tokenCount = await tx.token.count();
    let tokenCode = formatSequentialToken(tokenCount + 1);
    const collision = await tx.token.findUnique({ where: { tokenCode } });
    if (collision) {
      tokenCode = `A${100 + tokenCount + Math.floor(Math.random() * 800) + 10}`;
    }

    const qrSignature = createQrSignature(order.id, tokenCode);
    await tx.token.create({
      data: {
        orderId: order.id,
        tokenCode,
        qrSignature,
        expiresAt: new Date(Date.now() + 8 * 3600 * 1000),
      },
    });

    if (redeemedCard) {
      const now = new Date();
      const locked = await tx.giftScratchCard.updateMany({
        where: { id: redeemedCard.id, isRedeemed: false },
        data: {
          isRedeemed: true,
          redeemedAt: now,
          isScratched: true,
          scratchedAt: redeemedCard.scratchedAt ?? now,
          usedOrderId: order.id,
        },
      });
      if (locked.count === 0) {
        throw new AppError('Gift code was already redeemed.', 409, 'GIFT_ALREADY_REDEEMED');
      }
    }

    // Issue a new Gift Scratch Card for every placed order (for orders after the first order!)
    const reward = pickRandomGiftReward();
    let giftCode = generateGiftCode();
    if (await tx.giftScratchCard.findUnique({ where: { code: giftCode } })) {
      giftCode = generateGiftCode();
    }
    await tx.giftScratchCard.create({
      data: {
        userId: input.userId,
        sourceOrderId: order.id,
        code: giftCode,
        rewardType: reward.rewardType,
        rewardValue: reward.rewardValue,
        minOrderAmount: 50,
        expiresAt: new Date(Date.now() + 14 * 24 * 3600 * 1000),
      },
    });

    await tx.cart.deleteMany({
      where: { userId: input.userId, canteenId: input.canteenId },
    });

    return tx.order.findUniqueOrThrow({
      where: { id: order.id },
      include: {
        items: true,
        payment: true,
        token: true,
        pickupSlot: true,
        counter: true,
        canteen: true,
        earnedGiftCard: true,
        statusHistory: { orderBy: { createdAt: 'asc' } },
      },
    });
  });

  const qrDataUrl = createdOrder.token
    ? await generateQrDataUrl(createdOrder.token.tokenCode, createdOrder.token.qrSignature)
    : null;

  emitOrderStatusEvent({
    orderId: createdOrder.id,
    orderNumber: createdOrder.orderNumber,
    canteenId: createdOrder.canteenId,
    userId: createdOrder.userId,
    status: createdOrder.status,
    tokenCode: createdOrder.token?.tokenCode,
    counterName: createdOrder.counter?.name,
    estimatedReadyAt: createdOrder.estimatedReadyAt?.toISOString(),
    updatedAt: createdOrder.updatedAt.toISOString(),
  });

  await createAndSendNotification({
    userId: createdOrder.userId,
    type: createdOrder.status === 'RECEIVED' ? 'ORDER_RECEIVED' : 'ORDER_PLACED',
    title:
      createdOrder.status === 'RECEIVED'
        ? `Order received successfully (Token ${createdOrder.token?.tokenCode ?? ''})`
        : `Order ${createdOrder.orderNumber} placed`,
    message:
      createdOrder.status === 'RECEIVED'
        ? `Token ${createdOrder.token?.tokenCode ?? ''} is in the kitchen queue at ${createdOrder.canteen.name}.`
        : 'Complete payment to confirm your token.',
    data: { orderId: createdOrder.id, tokenCode: createdOrder.token?.tokenCode },
  });

  return {
    ...createdOrder,
    cgstAmount: splitGstAmounts(createdOrder.taxAmount).cgstAmount,
    sgstAmount: splitGstAmounts(createdOrder.taxAmount).sgstAmount,
    qrDataUrl,
    deduplicated: false,
  };
}

export async function getOrderDetails(
  orderId: string,
  requester: { id: string; role: string; canteenId?: string | null }
) {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: {
      items: { include: { menuItem: { select: { prepTimeMins: true } } } },
      payment: true,
      token: true,
      pickupSlot: true,
      counter: true,
      canteen: true,
      review: true,
      earnedGiftCard: true,
      statusHistory: { orderBy: { createdAt: 'asc' } },
      user: {
        select: {
          id: true,
          name: true,
          email: true,
          studentProfile: { select: { rollNumber: true } },
        },
      },
    },
  });

  if (!order) {
    throw new AppError('Order not found.', 404, 'NOT_FOUND');
  }

  if (requester.role === 'STUDENT' && order.userId !== requester.id) {
    throw new AppError('You are not authorized to access this order.', 403, 'FORBIDDEN');
  }
  if (
    (requester.role === 'STAFF' || requester.role === 'MANAGER') &&
    requester.canteenId &&
    order.canteenId !== requester.canteenId
  ) {
    throw new AppError('Order belongs to another canteen.', 403, 'FORBIDDEN');
  }

  const ownMaxPrep = Math.max(...order.items.map((i) => i.menuItem.prepTimeMins), 5);
  const queueInfo = await calculateDynamicQueueEstimate(
    order.canteenId,
    order.createdAt,
    order.status,
    ownMaxPrep
  );

  const qrDataUrl = order.token
    ? await generateQrDataUrl(order.token.tokenCode, order.token.qrSignature)
    : null;

  const gst = splitGstAmounts(order.taxAmount);

  return { ...order, ...gst, qrDataUrl, queueInfo };
}

export async function transitionOrderStatus(params: {
  orderId: string;
  targetStatus: OrderStatus;
  actorId: string;
  actorRole: string;
  actorCanteenId?: string | null;
  note?: string;
}) {
  const order = await prisma.order.findUnique({
    where: { id: params.orderId },
    include: { token: true, counter: true, canteen: true, payment: true },
  });

  if (!order) throw new AppError('Order not found.', 404, 'NOT_FOUND');

  if (
    (params.actorRole === 'STAFF' || params.actorRole === 'MANAGER') &&
    params.actorCanteenId &&
    order.canteenId !== params.actorCanteenId
  ) {
    throw new AppError('Cannot modify orders for another canteen.', 403, 'FORBIDDEN');
  }

  if (order.status === 'CANCELLED') {
    throw new AppError('Cancelled orders cannot be updated.', 400, 'ORDER_CANCELLED');
  }

  if (!canTransitionOrderStatus(order.status, params.targetStatus)) {
    throw new AppError(
      `Invalid status transition from ${order.status} to ${params.targetStatus}.`,
      400,
      'INVALID_TRANSITION'
    );
  }

  const now = new Date();
  const timeUpdates: Record<string, Date> = {};
  if (params.targetStatus === 'RECEIVED') timeUpdates.receivedAt = now;
  if (params.targetStatus === 'PREPARING') timeUpdates.preparingAt = now;
  if (params.targetStatus === 'READY') timeUpdates.readyAt = now;
  if (params.targetStatus === 'COLLECTED') timeUpdates.collectedAt = now;
  if (params.targetStatus === 'CANCELLED') timeUpdates.cancelledAt = now;

  const updated = await prisma.$transaction(async (tx) => {
    const res = await tx.order.update({
      where: { id: order.id },
      data: {
        status: params.targetStatus,
        ...timeUpdates,
        ...(params.targetStatus === 'CANCELLED' && params.note
          ? { cancellationReason: params.note }
          : {}),
        statusHistory: {
          create: {
            fromStatus: order.status,
            toStatus: params.targetStatus,
            changedById: params.actorId,
            note: params.note ?? `Updated to ${params.targetStatus}`,
          },
        },
      },
      include: {
        items: true,
        payment: true,
        token: true,
        pickupSlot: true,
        counter: true,
        canteen: true,
        statusHistory: { orderBy: { createdAt: 'asc' } },
      },
    });

    if (params.targetStatus === 'CANCELLED' && order.pickupSlotId) {
      await tx.pickupSlot.updateMany({
        where: { id: order.pickupSlotId, bookedCount: { gt: 0 } },
        data: { bookedCount: { decrement: 1 } },
      });
      if (order.payment?.status === 'SUCCESS') {
        await tx.payment.update({
          where: { id: order.payment.id },
          data: { status: PaymentStatus.REFUNDED, refundedAt: now },
        });
      }
    }

    return res;
  });

  await recordAuditLog({
    actorId: params.actorId,
    action: 'ORDER_STATUS_CHANGED',
    entity: 'Order',
    entityId: order.id,
    oldValue: { status: order.status },
    newValue: { status: params.targetStatus, tokenCode: order.token?.tokenCode },
  });

  emitOrderStatusEvent({
    orderId: updated.id,
    orderNumber: updated.orderNumber,
    canteenId: updated.canteenId,
    userId: updated.userId,
    status: updated.status,
    tokenCode: updated.token?.tokenCode,
    counterName: updated.counter?.name,
    estimatedReadyAt: updated.estimatedReadyAt?.toISOString(),
    updatedAt: updated.updatedAt.toISOString(),
  });

  await broadcastNowServing(updated.canteenId);

  const tokenLabel = updated.token?.tokenCode ?? updated.orderNumber;
  if (params.targetStatus === 'PREPARING') {
    await createAndSendNotification({
      userId: updated.userId,
      type: 'ORDER_PREPARING',
      title: `Your order ${tokenLabel} is being prepared`,
      message: 'Our kitchen has started preparing your order.',
      data: { orderId: updated.id, tokenCode: tokenLabel },
    });
  } else if (params.targetStatus === 'READY') {
    await createAndSendNotification({
      userId: updated.userId,
      type: 'ORDER_READY',
      title: `Your order ${tokenLabel} is ready!`,
      message: `Please collect it at ${updated.counter?.name ?? 'Counter 1'}.`,
      data: { orderId: updated.id, tokenCode: tokenLabel },
    });
  } else if (params.targetStatus === 'CANCELLED') {
    await createAndSendNotification({
      userId: updated.userId,
      type: 'ORDER_CANCELLED',
      title: `Order ${tokenLabel} cancelled`,
      message: params.note || 'Your order was cancelled.',
      data: { orderId: updated.id },
    });
  }

  return updated;
}

export async function verifyAndCollectPickup(params: {
  orderIdParam?: string;
  qrPayload?: string;
  tokenCode?: string;
  confirmCollection: boolean;
  collectCash?: boolean;
  staffId: string;
  staffRole: string;
  staffCanteenId?: string | null;
}) {
  const parsed = params.qrPayload
    ? parseQrInput(params.qrPayload)
    : { tokenCode: params.tokenCode?.trim().toUpperCase() };

  if (!parsed.tokenCode && !parsed.qrSignature && !params.orderIdParam) {
    throw new AppError('Invalid QR code or token format.', 400, 'INVALID_TOKEN_FORMAT');
  }

  const tokenRecord = await prisma.token.findFirst({
    where: parsed.qrSignature
      ? { qrSignature: parsed.qrSignature }
      : parsed.tokenCode
        ? { tokenCode: parsed.tokenCode }
        : { orderId: params.orderIdParam },
    include: {
      order: {
        include: {
          items: true,
          payment: true,
          counter: true,
          canteen: true,
          pickupSlot: true,
          user: { select: { id: true, name: true } },
        },
      },
    },
  });

  if (!tokenRecord) {
    throw new AppError('Token not found or invalid QR code.', 404, 'INVALID_TOKEN');
  }

  const order = tokenRecord.order;

  if (
    (params.staffRole === 'STAFF' || params.staffRole === 'MANAGER') &&
    params.staffCanteenId &&
    order.canteenId !== params.staffCanteenId
  ) {
    throw new AppError('Unauthorized canteen access for this token.', 403, 'FORBIDDEN');
  }

  if (order.status === 'CANCELLED') {
    throw new AppError('This order was cancelled and cannot be collected.', 400, 'ORDER_CANCELLED');
  }

  if (tokenRecord.isCollected || order.status === 'COLLECTED') {
    throw new AppError('Token has already been used. Duplicate pickup blocked.', 409, 'ALREADY_COLLECTED');
  }

  if (tokenRecord.expiresAt < new Date()) {
    throw new AppError('This pickup token has expired.', 400, 'TOKEN_EXPIRED');
  }

  if (order.status !== 'READY') {
    throw new AppError(
      `Order is currently ${order.status}. Only READY orders can be verified for pickup.`,
      400,
      'ORDER_NOT_READY'
    );
  }

  const payment = order.payment;
  if (!payment) {
    throw new AppError('Payment record missing.', 400, 'PAYMENT_MISSING');
  }

  if (payment.method !== 'CASH' && payment.status !== 'SUCCESS') {
    throw new AppError('Payment has not been verified yet.', 400, 'PAYMENT_PENDING');
  }

  if (!params.confirmCollection) {
    return {
      verified: true,
      collected: false,
      token: { tokenCode: tokenRecord.tokenCode, expiresAt: tokenRecord.expiresAt },
      order,
    };
  }

  if (payment.method === 'CASH' && payment.status === 'PENDING' && !params.collectCash) {
    throw new AppError('Confirm cash collection at counter before handover.', 400, 'CASH_NOT_COLLECTED');
  }

  const now = new Date();
  const updatedOrder = await prisma.$transaction(async (tx) => {
    const lock = await tx.token.updateMany({
      where: { id: tokenRecord.id, isCollected: false },
      data: { isCollected: true, collectedAt: now, verifiedById: params.staffId },
    });
    if (lock.count === 0) {
      throw new AppError('Token has already been used.', 409, 'ALREADY_COLLECTED');
    }

    if (payment.method === 'CASH' && payment.status === 'PENDING') {
      await tx.payment.update({
        where: { id: payment.id },
        data: { status: PaymentStatus.SUCCESS, paidAt: now },
      });
    }

    return tx.order.update({
      where: { id: order.id },
      data: {
        status: 'COLLECTED',
        collectedAt: now,
        statusHistory: {
          create: {
            fromStatus: order.status,
            toStatus: 'COLLECTED',
            changedById: params.staffId,
            note: 'QR verified and collected at counter',
          },
        },
      },
      include: {
        items: true,
        payment: true,
        token: true,
        counter: true,
        canteen: true,
        pickupSlot: true,
      },
    });
  });

  await recordAuditLog({
    actorId: params.staffId,
    action: 'ORDER_COLLECTED',
    entity: 'Order',
    entityId: order.id,
    oldValue: { status: order.status, isCollected: false },
    newValue: { status: 'COLLECTED', isCollected: true, tokenCode: tokenRecord.tokenCode },
  });

  emitOrderStatusEvent({
    orderId: updatedOrder.id,
    orderNumber: updatedOrder.orderNumber,
    canteenId: updatedOrder.canteenId,
    userId: updatedOrder.userId,
    status: 'COLLECTED',
    tokenCode: tokenRecord.tokenCode,
    counterName: updatedOrder.counter?.name,
    updatedAt: updatedOrder.updatedAt.toISOString(),
  });

  await broadcastNowServing(updatedOrder.canteenId);

  await createAndSendNotification({
    userId: updatedOrder.userId,
    type: 'ORDER_COLLECTED',
    title: `Order ${tokenRecord.tokenCode} Collected`,
    message: 'Enjoy your meal! Leave a quick rating from your order history.',
    data: { orderId: updatedOrder.id },
  });

  return {
    verified: true,
    collected: true,
    token: { tokenCode: tokenRecord.tokenCode, collectedAt: now },
    order: updatedOrder,
  };
}

export async function listMyGiftCards(userId: string) {
  return prisma.giftScratchCard.findMany({
    where: { userId },
    orderBy: { createdAt: 'desc' },
    take: 30,
  });
}

export async function scratchGiftCard(userId: string, cardId: string) {
  const card = await prisma.giftScratchCard.findUnique({ where: { id: cardId } });
  if (!card || card.userId !== userId) {
    throw new AppError('Gift scratch card not found.', 404, 'NOT_FOUND');
  }
  if (card.isScratched) return card;
  return prisma.giftScratchCard.update({
    where: { id: card.id },
    data: { isScratched: true, scratchedAt: new Date() },
  });
}
