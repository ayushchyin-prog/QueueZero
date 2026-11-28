import { z } from 'zod';

export const registerSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().toLowerCase(),
  password: z.string().min(8).max(128),
  phone: z.string().trim().min(8).max(20).optional(),
  rollNumber: z.string().trim().min(3).max(30),
  department: z.string().trim().min(2).max(60),
  year: z.coerce.number().int().min(1).max(6),
});

export const loginSchema = z.object({
  email: z.string().trim().email().toLowerCase(),
  password: z.string().min(1),
});

export const adminLoginSchema = z.object({
  username: z.string().trim().min(1, 'Admin username is required'),
  password: z.string().min(1, 'Password is required'),
});

export const refreshSchema = z.object({
  refreshToken: z.string().min(10).optional(),
});

export const cartAddItemSchema = z.object({
  canteenId: z.string().uuid(),
  menuItemId: z.string().uuid(),
  quantity: z.coerce.number().int().min(1).max(20),
});

export const cartUpdateItemSchema = z.object({
  quantity: z.coerce.number().int().min(0).max(20),
});

export const createOrderSchema = z.object({
  canteenId: z.string().uuid(),
  pickupSlotId: z.string().uuid().optional().nullable(),
  paymentMethod: z.enum(['MOCK_PAYMENT', 'CASH', 'UPI']),
  specialInstructions: z.string().trim().max(300).optional(),
  idempotencyKey: z.string().trim().min(6).max(100).optional(),
  giftCode: z.string().trim().max(32).optional(),
  items: z
    .array(
      z.object({
        menuItemId: z.string().uuid(),
        quantity: z.coerce.number().int().min(1).max(20),
      })
    )
    .min(1)
    .max(30)
    .optional(),
});

export const createPaymentSchema = z.object({
  orderId: z.string().uuid(),
});

export const verifyPaymentSchema = z.object({
  orderId: z.string().uuid(),
  providerOrderId: z.string().min(3),
  providerPaymentId: z.string().min(3),
  providerSignature: z.string().min(6),
  simulateFailure: z.boolean().optional(),
});

export const submitUpiPaymentSchema = z.object({
  orderId: z.string().uuid(),
  utrNumber: z.string().trim().max(64).optional(),
});

export const adminVerifyUpiSchema = z.object({
  approved: z.boolean(),
  note: z.string().trim().max(300).optional(),
});

export const updateOrderStatusSchema = z.object({
  status: z.enum(['RECEIVED', 'PREPARING', 'READY', 'COLLECTED', 'CANCELLED']),
  note: z.string().trim().max(300).optional(),
});

export const verifyPickupSchema = z.object({
  qrPayload: z.string().trim().min(3).max(500).optional(),
  tokenCode: z.string().trim().min(3).max(20).optional(),
  confirmCollection: z.boolean().default(true),
  collectCash: z.boolean().optional(),
});

export const toggleMenuAvailabilitySchema = z.object({
  isAvailable: z.boolean(),
});

export const toggleMenuSpecialSchema = z.object({
  isSpecial: z.boolean(),
});

export const createMenuItemSchema = z.object({
  canteenId: z.string().uuid(),
  categoryId: z.string().uuid(),
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().min(5).max(500),
  price: z.coerce.number().positive().max(10000),
  prepTimeMins: z.coerce.number().int().min(1).max(120).default(8),
  isVeg: z.boolean().default(true),
  imageUrl: z.string().url().optional().nullable(),
});

export const adjustInventorySchema = z.object({
  type: z.enum(['RESTOCK', 'USAGE', 'ADJUSTMENT', 'WASTE']),
  quantityDelta: z.coerce.number().refine((n) => n !== 0, 'Quantity change cannot be zero'),
  reason: z.string().trim().max(200).optional(),
});

export const createWasteRecordSchema = z.object({
  canteenId: z.string().uuid(),
  menuItemId: z.string().uuid().optional(),
  itemName: z.string().trim().min(2).max(120),
  preparedQty: z.coerce.number().int().min(1),
  soldQty: z.coerce.number().int().min(0),
  wastedQty: z.coerce.number().int().min(0),
  reason: z.enum(['OVERPRODUCTION', 'DAMAGED', 'EXPIRED', 'CUSTOMER_CANCELLATION']),
  notes: z.string().trim().max(300).optional(),
});

export const createReviewSchema = z.object({
  orderId: z.string().uuid(),
  rating: z.coerce.number().int().min(1).max(5),
  comment: z.string().trim().max(500).optional(),
});
