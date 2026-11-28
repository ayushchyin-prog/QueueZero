import { Request, Response } from 'express';
import { prisma } from '@smart-canteen/database';
import { calculateOrderPricing } from '@smart-canteen/shared';
import { AppError } from '../utils/AppError';
import { sendSuccess } from '../utils/apiResponse';
import { asyncHandler } from '../utils/asyncHandler';
import { roundCurrency } from '../utils/tokenGenerator';

async function buildCartSummary(userId: string, canteenId: string, giftCodeRaw?: string) {
  const [cart, priorOrdersCount, availableGiftCards] = await Promise.all([
    prisma.cart.findUnique({
      where: { userId_canteenId: { userId, canteenId } },
      include: {
        canteen: true,
        items: {
          include: { menuItem: { include: { category: true } } },
          orderBy: { createdAt: 'asc' },
        },
      },
    }),
    prisma.order.count({
      where: { userId, status: { not: 'CANCELLED' } },
    }),
    prisma.giftScratchCard.findMany({
      where: {
        userId,
        isRedeemed: false,
        expiresAt: { gt: new Date() },
      },
      orderBy: { createdAt: 'desc' },
    }),
  ]);

  const isFirstOrder = priorOrdersCount === 0;

  if (!cart) {
    return {
      canteenId,
      items: [],
      availableGiftCards,
      appliedGiftCard: null,
      giftCodeError: null,
      ...calculateOrderPricing(0, isFirstOrder),
    };
  }

  let subtotal = 0;
  const items = cart.items.map((ci) => {
    const lineTotal = roundCurrency(ci.menuItem.price * ci.quantity);
    subtotal = roundCurrency(subtotal + lineTotal);
    return {
      id: ci.id,
      menuItemId: ci.menuItemId,
      name: ci.menuItem.name,
      imageUrl: ci.menuItem.imageUrl,
      isVeg: ci.menuItem.isVeg,
      prepTimeMins: ci.menuItem.prepTimeMins,
      unitPrice: ci.menuItem.price,
      quantity: ci.quantity,
      lineTotal,
      isAvailable: ci.menuItem.isAvailable,
    };
  });

  let appliedGiftCard: (typeof availableGiftCards)[number] | null = null;
  let giftCodeError: string | null = null;
  const cleanCode = giftCodeRaw?.trim().toUpperCase();

  if (cleanCode) {
    if (isFirstOrder) {
      giftCodeError = 'First order already uses FIRST20 discount & cashback. Save gift codes for your next order!';
    } else {
      const match = availableGiftCards.find((g) => g.code === cleanCode);
      if (!match) {
        giftCodeError = 'Gift code is invalid, expired, or already redeemed.';
      } else if (subtotal < match.minOrderAmount) {
        giftCodeError = `Add ₹${roundCurrency(match.minOrderAmount - subtotal)} more to use gift code ${match.code} (min ₹${match.minOrderAmount}).`;
      } else {
        appliedGiftCard = match;
      }
    }
  }

  const pricing = calculateOrderPricing(
    subtotal,
    isFirstOrder,
    appliedGiftCard
      ? {
          code: appliedGiftCard.code,
          rewardType: appliedGiftCard.rewardType,
          rewardValue: appliedGiftCard.rewardValue,
        }
      : null
  );

  return {
    id: cart.id,
    canteenId,
    canteen: cart.canteen,
    items,
    availableGiftCards,
    appliedGiftCard,
    giftCodeError,
    ...pricing,
  };
}

export const getCart = asyncHandler(async (req: Request, res: Response) => {
  let canteenId = req.query.canteenId ? String(req.query.canteenId) : '';
  const giftCode = req.query.giftCode ? String(req.query.giftCode) : undefined;
  if (!canteenId) {
    const existingCart = await prisma.cart.findFirst({
      where: { userId: req.user!.id },
      orderBy: { updatedAt: 'desc' },
    });
    if (existingCart) canteenId = existingCart.canteenId;
    else {
      const firstCanteen = await prisma.canteen.findFirst({ where: { isActive: true } });
      canteenId = firstCanteen?.id ?? '';
    }
  }
  if (!canteenId) {
    return sendSuccess(res, { items: [], subtotal: 0, taxAmount: 0, totalAmount: 0, availableGiftCards: [] }, 'Cart empty');
  }
  const summary = await buildCartSummary(req.user!.id, canteenId, giftCode);
  return sendSuccess(res, summary, 'Cart fetched');
});

export const addCartItem = asyncHandler(async (req: Request, res: Response) => {
  const { canteenId, menuItemId, quantity } = req.body;
  const menuItem = await prisma.menuItem.findUnique({ where: { id: menuItemId } });
  if (!menuItem || menuItem.canteenId !== canteenId) {
    throw new AppError('Menu item not found.', 404, 'NOT_FOUND');
  }
  if (!menuItem.isAvailable) {
    throw new AppError(`${menuItem.name} is currently out of stock.`, 400, 'ITEM_OUT_OF_STOCK');
  }

  const cart = await prisma.cart.upsert({
    where: { userId_canteenId: { userId: req.user!.id, canteenId } },
    update: {},
    create: { userId: req.user!.id, canteenId },
  });

  const existingItem = await prisma.cartItem.findUnique({
    where: { cartId_menuItemId: { cartId: cart.id, menuItemId } },
  });

  if (existingItem) {
    await prisma.cartItem.update({
      where: { id: existingItem.id },
      data: { quantity: Math.min(20, existingItem.quantity + quantity) },
    });
  } else {
    await prisma.cartItem.create({
      data: { cartId: cart.id, menuItemId, quantity },
    });
  }

  const summary = await buildCartSummary(req.user!.id, canteenId);
  return sendSuccess(res, summary, 'Added to cart');
});

export const updateCartItem = asyncHandler(async (req: Request, res: Response) => {
  const itemId = String(req.params.itemId);
  const { quantity } = req.body;
  const item = await prisma.cartItem.findUnique({
    where: { id: itemId },
    include: { cart: true },
  });
  if (!item || item.cart.userId !== req.user!.id) {
    throw new AppError('Cart item not found.', 404, 'NOT_FOUND');
  }
  if (quantity <= 0) {
    await prisma.cartItem.delete({ where: { id: itemId } });
  } else {
    await prisma.cartItem.update({ where: { id: itemId }, data: { quantity } });
  }
  const summary = await buildCartSummary(req.user!.id, item.cart.canteenId);
  return sendSuccess(res, summary, 'Cart updated');
});

export const removeCartItem = asyncHandler(async (req: Request, res: Response) => {
  const itemId = String(req.params.itemId);
  const item = await prisma.cartItem.findUnique({
    where: { id: itemId },
    include: { cart: true },
  });
  if (!item || item.cart.userId !== req.user!.id) {
    throw new AppError('Cart item not found.', 404, 'NOT_FOUND');
  }
  await prisma.cartItem.delete({ where: { id: itemId } });
  const summary = await buildCartSummary(req.user!.id, item.cart.canteenId);
  return sendSuccess(res, summary, 'Item removed');
});

export const clearCart = asyncHandler(async (req: Request, res: Response) => {
  await prisma.cart.deleteMany({ where: { userId: req.user!.id } });
  return sendSuccess(res, { items: [], subtotal: 0, taxAmount: 0, totalAmount: 0 }, 'Cart cleared');
});
