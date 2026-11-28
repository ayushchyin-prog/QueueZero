import { describe, it, expect, vi, beforeEach } from 'vitest';
import { PassThrough } from 'stream';
import http from 'http';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { calculateOrderPricing, canTransitionOrderStatus } from '@smart-canteen/shared';

const { mockPrisma } = vi.hoisted(() => ({
  mockPrisma: {
    user: { findUnique: vi.fn(), findFirst: vi.fn(), create: vi.fn() },
    studentProfile: { findUnique: vi.fn() },
    refreshToken: { create: vi.fn(), findUnique: vi.fn(), update: vi.fn(), updateMany: vi.fn() },
    canteen: { findUnique: vi.fn(), findFirst: vi.fn() },
    menuItem: { findMany: vi.fn(), findUnique: vi.fn() },
    pickupSlot: { findUnique: vi.fn(), findMany: vi.fn(), updateMany: vi.fn() },
    cart: { findUnique: vi.fn(), deleteMany: vi.fn() },
    order: {
      findUnique: vi.fn(),
      findUniqueOrThrow: vi.fn(),
      findMany: vi.fn(),
      count: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
    token: { findFirst: vi.fn(), findUnique: vi.fn(), count: vi.fn(), create: vi.fn(), updateMany: vi.fn() },
    giftScratchCard: { findUnique: vi.fn(), create: vi.fn(), updateMany: vi.fn(), findMany: vi.fn(), update: vi.fn() },
    payment: { update: vi.fn() },
    notification: { create: vi.fn() },
    auditLog: { create: vi.fn() },
    $transaction: vi.fn(),
  },
}));

vi.mock('@smart-canteen/database', () => ({
  prisma: mockPrisma,
  RoleType: { STUDENT: 'STUDENT', STAFF: 'STAFF', MANAGER: 'MANAGER', ADMIN: 'ADMIN' },
  GiftRewardType: { DISCOUNT: 'DISCOUNT', CASHBACK: 'CASHBACK' },
  OrderStatus: {
    PLACED: 'PLACED',
    RECEIVED: 'RECEIVED',
    PREPARING: 'PREPARING',
    READY: 'READY',
    COLLECTED: 'COLLECTED',
    CANCELLED: 'CANCELLED',
  },
  PaymentStatus: {
    PENDING: 'PENDING',
    PENDING_VERIFICATION: 'PENDING_VERIFICATION',
    SUCCESS: 'SUCCESS',
    FAILED: 'FAILED',
    REFUNDED: 'REFUNDED',
  },
  Prisma: { PrismaClientKnownRequestError: class extends Error {} },
}));

import { createApp } from '../src/app';
import { env } from '../src/config/env';
import { buildQrPayloadString, parseQrInput } from '../src/utils/tokenGenerator';
import { getPaymentGateway } from '../src/services/payment.service';

const app = createApp();

// In-process Express request invoker (exercises full middleware, validation, auth & routes without binding a TCP port)
async function invokeApp(opts: {
  method: string;
  url: string;
  headers?: Record<string, string>;
  body?: unknown;
}): Promise<{ status: number; body: any }> {
  return new Promise((resolve, reject) => {
    const socket = new PassThrough() as unknown as http.IncomingMessage['socket'];
    (socket as unknown as { remoteAddress: string }).remoteAddress = '127.0.0.1';

    const payloadStr = opts.body !== undefined ? JSON.stringify(opts.body) : undefined;
    const req = new http.IncomingMessage(socket);
    req.method = opts.method.toUpperCase();
    req.url = opts.url;
    req.headers = {
      host: 'localhost',
      ...(payloadStr !== undefined
        ? {
            'content-type': 'application/json',
            'content-length': String(Buffer.byteLength(payloadStr)),
          }
        : {}),
      ...(opts.headers ?? {}),
    };

    const res = new http.ServerResponse(req);
    const chunks: Buffer[] = [];
    const origWrite = res.write.bind(res);
    const origEnd = res.end.bind(res);

    res.write = ((chunk: unknown, ...args: unknown[]) => {
      if (chunk) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
      return origWrite(chunk as never, ...(args as []));
    }) as typeof res.write;

    res.end = ((chunk?: unknown, ...args: unknown[]) => {
      if (chunk && typeof chunk !== 'function') {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
      }
      const raw = Buffer.concat(chunks).toString('utf8');
      let parsed: unknown = raw;
      try {
        parsed = raw ? JSON.parse(raw) : null;
      } catch {
        // leave as string
      }
      resolve({ status: res.statusCode, body: parsed });
      return origEnd(chunk as never, ...(args as []));
    }) as typeof res.end;

    app(req as never, res as never, (err?: unknown) => {
      if (err) reject(err);
    });

    if (payloadStr !== undefined) {
      req.push(payloadStr);
    }
    req.push(null);
  });
}

function makeToken(userId: string, role: string) {
  return jwt.sign({ sub: userId, email: `${role.toLowerCase()}@campus.edu`, role }, env.JWT_SECRET, {
    expiresIn: '15m',
  });
}

describe('Smart Canteen API & Business Rules', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockPrisma.$transaction.mockImplementation(async (cb: (tx: typeof mockPrisma) => unknown) =>
      cb(mockPrisma)
    );
    mockPrisma.auditLog.create.mockResolvedValue({});
    mockPrisma.notification.create.mockResolvedValue({ id: 'n1' });
  });

  it('GET /health returns ok', async () => {
    const res = await invokeApp({ method: 'GET', url: '/health' });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });
  });

  it('only returns pickup slots that have not started yet', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 0, 15, 12, 0));
    const slotDate = new Date(2026, 0, 15);
    mockPrisma.pickupSlot.findMany.mockResolvedValue([
      {
        id: 'past',
        slotDate,
        startTime: '11:45',
        maxCapacity: 25,
        bookedCount: 0,
      },
      {
        id: 'future',
        slotDate,
        startTime: '12:15',
        maxCapacity: 25,
        bookedCount: 0,
      },
    ]);

    try {
      const res = await invokeApp({
        method: 'GET',
        url: '/api/menu/slots/available',
      });

      expect(res.status).toBe(200);
      expect(res.body.data.map((slot: { id: string }) => slot.id)).toEqual(['future']);
    } finally {
      vi.useRealTimers();
    }
  });

  it('enforces valid order status transitions and blocks cancelled orders from becoming READY', () => {
    expect(canTransitionOrderStatus('RECEIVED', 'PREPARING')).toBe(true);
    expect(canTransitionOrderStatus('PREPARING', 'READY')).toBe(true);
    expect(canTransitionOrderStatus('READY', 'COLLECTED')).toBe(true);
    expect(canTransitionOrderStatus('CANCELLED', 'READY')).toBe(false);
    expect(canTransitionOrderStatus('COLLECTED', 'READY')).toBe(false);
  });

  it('QR payload excludes sensitive personal info and parses cleanly', () => {
    const sig = 'a'.repeat(64);
    const payload = buildQrPayloadString('A102', sig);
    expect(payload).not.toContain('email');
    expect(payload).not.toContain('rollNumber');
    expect(payload).not.toContain('phone');
    expect(parseQrInput(payload)).toEqual({ tokenCode: 'A102', qrSignature: sig });
  });

  it('payment gateway verifies valid HMAC signatures and rejects tampered ones', async () => {
    const gw = getPaymentGateway();
    const order = await gw.createOrder(120, 'INR', 'SC-2026-00102');
    expect(order.demoPaymentCredentials).toBeDefined();
    expect(
      gw.verifySignature({
        providerOrderId: order.providerOrderId,
        providerPaymentId: order.demoPaymentCredentials!.providerPaymentId,
        providerSignature: order.demoPaymentCredentials!.providerSignature,
      })
    ).toBe(true);
    expect(
      gw.verifySignature({
        providerOrderId: order.providerOrderId,
        providerPaymentId: order.demoPaymentCredentials!.providerPaymentId,
        providerSignature: 'tampered_signature',
      })
    ).toBe(false);
  });

  it('blocks unauthenticated access and forbids STUDENT from staff endpoints', async () => {
    const unauth = await invokeApp({ method: 'GET', url: '/api/staff/orders' });
    expect(unauth.status).toBe(401);

    mockPrisma.user.findUnique.mockResolvedValue({
      id: 'stu-1',
      email: 'student1@campus.edu',
      name: 'Aarav',
      role: 'STUDENT',
      isActive: true,
      staffProfile: null,
    });
    const token = makeToken('stu-1', 'STUDENT');
    const forbidden = await invokeApp({
      method: 'GET',
      url: '/api/staff/orders',
      headers: { authorization: `Bearer ${token}` },
    });
    expect(forbidden.status).toBe(403);
  });

  it('blocks student from viewing another student order (IDOR protection)', async () => {
    mockPrisma.user.findUnique.mockResolvedValue({
      id: 'stu-1',
      email: 'student1@campus.edu',
      name: 'Aarav',
      role: 'STUDENT',
      isActive: true,
      staffProfile: null,
    });
    mockPrisma.order.findUnique.mockResolvedValue({
      id: 'ord-99',
      userId: 'stu-2',
      canteenId: 'c1',
      status: 'PREPARING',
      items: [],
      createdAt: new Date(),
    });

    const token = makeToken('stu-1', 'STUDENT');
    const res = await invokeApp({
      method: 'GET',
      url: '/api/orders/ord-99',
      headers: { authorization: `Bearer ${token}` },
    });
    expect(res.status).toBe(403);
  });

  it('rejects ordering out-of-stock food item', async () => {
    mockPrisma.user.findUnique.mockResolvedValue({
      id: 'stu-1',
      email: 'student1@campus.edu',
      name: 'Aarav',
      role: 'STUDENT',
      isActive: true,
      staffProfile: null,
    });
    mockPrisma.canteen.findUnique.mockResolvedValue({
      id: '11111111-1111-4111-8111-111111111111',
      isActive: true,
      acceptsCash: true,
      counters: [],
    });
    mockPrisma.menuItem.findMany.mockResolvedValue([
      {
        id: '22222222-2222-4222-8222-222222222222',
        name: 'Chole Bhature',
        price: 95,
        prepTimeMins: 10,
        isAvailable: false,
      },
    ]);

    const token = makeToken('stu-1', 'STUDENT');
    const res = await invokeApp({
      method: 'POST',
      url: '/api/orders',
      headers: { authorization: `Bearer ${token}` },
      body: {
        canteenId: '11111111-1111-4111-8111-111111111111',
        paymentMethod: 'MOCK_PAYMENT',
        items: [{ menuItemId: '22222222-2222-4222-8222-222222222222', quantity: 1 }],
      },
    });

    expect(res.status).toBe(400);
    expect(res.body.code).toBe('ITEM_OUT_OF_STOCK');
  });

  it('prevents pickup slot overbooking when capacity is full', async () => {
    mockPrisma.user.findUnique.mockResolvedValue({
      id: 'stu-1',
      email: 'student1@campus.edu',
      name: 'Aarav',
      role: 'STUDENT',
      isActive: true,
      staffProfile: null,
    });
    mockPrisma.canteen.findUnique.mockResolvedValue({
      id: '11111111-1111-4111-8111-111111111111',
      isActive: true,
      acceptsCash: true,
      counters: [],
    });
    mockPrisma.menuItem.findMany.mockResolvedValue([
      {
        id: '22222222-2222-4222-8222-222222222222',
        name: 'Masala Dosa',
        price: 60,
        prepTimeMins: 8,
        isAvailable: true,
      },
    ]);
    mockPrisma.pickupSlot.findUnique.mockResolvedValue({
      id: '33333333-3333-4333-8333-333333333333',
      canteenId: '11111111-1111-4111-8111-111111111111',
      isActive: true,
      maxCapacity: 25,
      bookedCount: 25,
    });
    mockPrisma.pickupSlot.updateMany.mockResolvedValue({ count: 0 });

    const token = makeToken('stu-1', 'STUDENT');
    const res = await invokeApp({
      method: 'POST',
      url: '/api/orders',
      headers: { authorization: `Bearer ${token}` },
      body: {
        canteenId: '11111111-1111-4111-8111-111111111111',
        pickupSlotId: '33333333-3333-4333-8333-333333333333',
        paymentMethod: 'MOCK_PAYMENT',
        items: [{ menuItemId: '22222222-2222-4222-8222-222222222222', quantity: 2 }],
      },
    });

    expect(res.status).toBe(409);
    expect(res.body.code).toBe('SLOT_FULL');
  });

  it('deduplicates repeated order submission with same idempotencyKey', async () => {
    mockPrisma.user.findUnique.mockResolvedValue({
      id: 'stu-1',
      email: 'student1@campus.edu',
      name: 'Aarav',
      role: 'STUDENT',
      isActive: true,
      staffProfile: null,
    });
    mockPrisma.order.findUnique.mockResolvedValue({
      id: 'ord-existing',
      orderNumber: 'SC-2026-00102',
      status: 'RECEIVED',
      token: { tokenCode: 'A102', qrSignature: 'b'.repeat(64) },
      items: [],
    });

    const token = makeToken('stu-1', 'STUDENT');
    const res = await invokeApp({
      method: 'POST',
      url: '/api/orders',
      headers: { authorization: `Bearer ${token}` },
      body: {
        canteenId: '11111111-1111-4111-8111-111111111111',
        paymentMethod: 'MOCK_PAYMENT',
        idempotencyKey: 'idem_duplicate_key_123',
      },
    });

    expect(res.status).toBe(200);
    expect(res.body.data.deduplicated).toBe(true);
  });

  it('blocks invalid QR token and already-collected duplicate pickup', async () => {
    mockPrisma.user.findUnique.mockResolvedValue({
      id: 'stf-1',
      email: 'staff1@campus.edu',
      name: 'Suresh',
      role: 'STAFF',
      isActive: true,
      staffProfile: { canteenId: 'c1' },
    });
    const staffToken = makeToken('stf-1', 'STAFF');

    mockPrisma.token.findFirst.mockResolvedValueOnce(null);
    const invalidRes = await invokeApp({
      method: 'POST',
      url: '/api/staff/orders/verify-pickup',
      headers: { authorization: `Bearer ${staffToken}` },
      body: { tokenCode: 'NOPE99', confirmCollection: true },
    });
    expect(invalidRes.status).toBe(404);
    expect(invalidRes.body.code).toBe('INVALID_TOKEN');

    mockPrisma.token.findFirst.mockResolvedValueOnce({
      id: 'tok-1',
      tokenCode: 'A102',
      isCollected: true,
      expiresAt: new Date(Date.now() + 3600000),
      order: {
        id: 'ord-1',
        canteenId: 'c1',
        status: 'COLLECTED',
        payment: { method: 'MOCK_PAYMENT', status: 'SUCCESS' },
      },
    });
    const dupRes = await invokeApp({
      method: 'POST',
      url: '/api/staff/orders/verify-pickup',
      headers: { authorization: `Bearer ${staffToken}` },
      body: { tokenCode: 'A102', confirmCollection: true },
    });
    expect(dupRes.status).toBe(409);
    expect(dupRes.body.code).toBe('ALREADY_COLLECTED');
  });

  it('allows valid admin login and blocks unauthorized/student access to admin portal APIs', async () => {
    const adminHash = await bcrypt.hash('SecretAdmin!1', 10);
    mockPrisma.user.findFirst.mockResolvedValueOnce({
      id: 'adm-1',
      email: 'ankit@campus.edu',
      name: 'Ankit',
      phone: null,
      role: 'ADMIN',
      passwordHash: adminHash,
      isActive: true,
      studentProfile: null,
      staffProfile: null,
    });
    mockPrisma.refreshToken.create.mockResolvedValueOnce({});

    const okRes = await invokeApp({
      method: 'POST',
      url: '/api/auth/admin-login',
      body: { username: 'Ankit', password: 'SecretAdmin!1' },
    });
    expect(okRes.status).toBe(200);
    expect(okRes.body.data.user.role).toBe('ADMIN');

    mockPrisma.user.findFirst.mockResolvedValueOnce(null);
    const badRes = await invokeApp({
      method: 'POST',
      url: '/api/auth/admin-login',
      body: { username: 'student1@campus.edu', password: 'wrong' },
    });
    expect(badRes.status).toBe(401);

    mockPrisma.user.findUnique.mockResolvedValue({
      id: 'stu-1',
      email: 'student1@campus.edu',
      name: 'Aarav',
      role: 'STUDENT',
      isActive: true,
      staffProfile: null,
    });
    const stuToken = makeToken('stu-1', 'STUDENT');
    const overviewForbidden = await invokeApp({
      method: 'GET',
      url: '/api/analytics/admin-overview',
      headers: { authorization: `Bearer ${stuToken}` },
    });
    expect(overviewForbidden.status).toBe(403);
  });

  it('applies 20% instant discount (up to ₹40) and 10% cashback (up to ₹25) and splits GST into CGST (2.5%) + SGST (2.5%)', () => {
    const first = calculateOrderPricing(150, true);
    expect(first.isFirstOrder).toBe(true);
    expect(first.discountAmount).toBe(30);
    expect(first.cashbackAmount).toBe(15);
    expect(first.promoCodeApplied).toBe('FIRST20');
    expect(first.cgstAmount).toBe(3);
    expect(first.sgstAmount).toBe(3);
    expect(first.taxAmount).toBe(6); // 5% of (150 - 30 = 120)
    expect(first.totalAmount).toBe(126);

    const exactSplit = calculateOrderPricing(200, false);
    expect(exactSplit.cgstAmount).toBe(5);
    expect(exactSplit.sgstAmount).toBe(5);
    expect(exactSplit.taxAmount).toBe(10);
    expect(exactSplit.totalAmount).toBe(210);

    const capped = calculateOrderPricing(400, true);
    expect(capped.discountAmount).toBe(40);
    expect(capped.cashbackAmount).toBe(25);

    const repeat = calculateOrderPricing(150, false);
    expect(repeat.isFirstOrder).toBe(false);
    expect(repeat.discountAmount).toBe(0);
    expect(repeat.cashbackAmount).toBe(0);
    expect(repeat.promoCodeApplied).toBeNull();
    expect(repeat.cgstAmount).toBe(3.75);
    expect(repeat.sgstAmount).toBe(3.75);
    expect(repeat.totalAmount).toBe(157.5);

    const repeatDiscountGift = calculateOrderPricing(150, false, {
      code: 'GIFT-TEST1',
      rewardType: 'DISCOUNT',
      rewardValue: 20,
    });
    expect(repeatDiscountGift.discountAmount).toBe(20);
    expect(repeatDiscountGift.cashbackAmount).toBe(0);
    expect(repeatDiscountGift.promoCodeApplied).toBe('GIFT-TEST1');
    expect(repeatDiscountGift.cgstAmount).toBe(3.25);
    expect(repeatDiscountGift.sgstAmount).toBe(3.25);
    expect(repeatDiscountGift.taxAmount).toBe(6.5);
    expect(repeatDiscountGift.totalAmount).toBe(136.5);

    const repeatCashbackGift = calculateOrderPricing(150, false, {
      code: 'GIFT-CASH1',
      rewardType: 'CASHBACK',
      rewardValue: 18,
    });
    expect(repeatCashbackGift.discountAmount).toBe(0);
    expect(repeatCashbackGift.cashbackAmount).toBe(18);
    expect(repeatCashbackGift.promoCodeApplied).toBe('GIFT-CASH1');
    expect(repeatCashbackGift.totalAmount).toBe(157.5);
  });

  it('rejects RAZORPAY payment method and supports UPI submit leaving status PENDING_VERIFICATION', async () => {
    mockPrisma.user.findUnique.mockResolvedValue({
      id: 'stu-1',
      email: 'student1@campus.edu',
      name: 'Aarav',
      role: 'STUDENT',
      isActive: true,
      staffProfile: null,
    });
    const stuToken = makeToken('stu-1', 'STUDENT');

    const rzpRes = await invokeApp({
      method: 'POST',
      url: '/api/orders',
      headers: { authorization: `Bearer ${stuToken}` },
      body: {
        canteenId: '11111111-1111-4111-8111-111111111111',
        paymentMethod: 'RAZORPAY',
        items: [{ menuItemId: '22222222-2222-4222-8222-222222222222', quantity: 1 }],
      },
    });
    expect(rzpRes.status).toBe(400);

    mockPrisma.order.findUnique.mockResolvedValueOnce({
      id: '44444444-4444-4444-8444-444444444444',
      userId: 'stu-1',
      status: 'PLACED',
      payment: { id: 'pay-1', method: 'UPI', status: 'PENDING' },
    });
    mockPrisma.payment.update.mockResolvedValueOnce({
      id: 'pay-1',
      status: 'PENDING_VERIFICATION',
    });
    mockPrisma.order.findUniqueOrThrow.mockResolvedValueOnce({
      id: '44444444-4444-4444-8444-444444444444',
      status: 'PLACED',
      payment: { id: 'pay-1', method: 'UPI', status: 'PENDING_VERIFICATION', utrNumber: 'UTR123456' },
      items: [],
    });

    const upiRes = await invokeApp({
      method: 'POST',
      url: '/api/payments/upi/submit',
      headers: { authorization: `Bearer ${stuToken}` },
      body: {
        orderId: '44444444-4444-4444-8444-444444444444',
        utrNumber: 'UTR123456',
      },
    });
    expect(upiRes.status).toBe(200);
    expect(upiRes.body.data.status).toBe('PLACED');
    expect(upiRes.body.data.payment.status).toBe('PENDING_VERIFICATION');
  });
});
