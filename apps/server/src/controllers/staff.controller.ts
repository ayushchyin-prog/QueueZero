import { Request, Response } from 'express';
import { OrderStatus, prisma } from '@smart-canteen/database';
import { transitionOrderStatus, verifyAndCollectPickup } from '../services/order.service';
import { AppError } from '../utils/AppError';
import { sendSuccess } from '../utils/apiResponse';
import { asyncHandler } from '../utils/asyncHandler';
import { recordAuditLog } from '../services/audit.service';

function getScopedCanteenId(req: Request): string | undefined {
  const queryCanteen = req.query.canteenId ? String(req.query.canteenId) : undefined;
  if (req.user!.role === 'ADMIN') return queryCanteen;
  return req.user!.canteenId ?? queryCanteen;
}

export const getStaffOrders = asyncHandler(async (req: Request, res: Response) => {
  const canteenId = getScopedCanteenId(req);
  const statusFilter = req.query.status ? String(req.query.status) : undefined;

  const orders = await prisma.order.findMany({
    where: {
      ...(canteenId ? { canteenId } : {}),
      ...(statusFilter ? { status: statusFilter as OrderStatus } : {}),
    },
    include: {
      items: { include: { menuItem: { select: { prepTimeMins: true } } } },
      payment: true,
      token: true,
      pickupSlot: true,
      counter: true,
      canteen: true,
      user: {
        select: {
          id: true,
          name: true,
          studentProfile: { select: { rollNumber: true } },
        },
      },
    },
    orderBy: [{ createdAt: 'asc' }],
    take: 150,
  });

  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);
  const todayOrders = await prisma.order.findMany({
    where: {
      ...(canteenId ? { canteenId } : {}),
      createdAt: { gte: startOfDay },
    },
    select: { status: true, totalAmount: true },
  });

  const summary = {
    todayTotal: todayOrders.length,
    received: todayOrders.filter((o) => o.status === 'RECEIVED' || o.status === 'PLACED').length,
    preparing: todayOrders.filter((o) => o.status === 'PREPARING').length,
    ready: todayOrders.filter((o) => o.status === 'READY').length,
    collected: todayOrders.filter((o) => o.status === 'COLLECTED').length,
    cancelled: todayOrders.filter((o) => o.status === 'CANCELLED').length,
    revenue:
      Math.round(
        todayOrders
          .filter((o) => o.status !== 'CANCELLED')
          .reduce((s, o) => s + o.totalAmount, 0) * 100
      ) / 100,
  };

  return sendSuccess(res, { orders, summary }, 'Staff orders fetched');
});

export const getKitchenDisplayOrders = asyncHandler(async (req: Request, res: Response) => {
  const canteenId = getScopedCanteenId(req);

  const orders = await prisma.order.findMany({
    where: {
      ...(canteenId ? { canteenId } : {}),
      status: { in: ['RECEIVED', 'PREPARING', 'READY'] },
    },
    include: {
      items: { include: { menuItem: { select: { prepTimeMins: true } } } },
      token: true,
      pickupSlot: true,
      counter: true,
      payment: { select: { method: true, status: true } },
    },
    orderBy: { createdAt: 'asc' },
  });

  const now = Date.now();
  const sorted = orders
    .map((o) => {
      const ageMins = Math.floor((now - o.createdAt.getTime()) / 60000);
      const maxPrepMins = Math.max(...o.items.map((i) => i.menuItem.prepTimeMins), 4);
      const isUrgent = ageMins >= 10 || (o.estimatedReadyAt && o.estimatedReadyAt.getTime() <= now + 3 * 60000);
      const priorityScore = (isUrgent ? 100 : 0) + ageMins * 2 + maxPrepMins;
      return { ...o, ageMins, maxPrepMins, isUrgent, priorityScore };
    })
    .sort((a, b) => b.priorityScore - a.priorityScore);

  return sendSuccess(res, sorted, 'Kitchen queue fetched');
});

export const updateOrderStatus = asyncHandler(async (req: Request, res: Response) => {
  const updated = await transitionOrderStatus({
    orderId: String(req.params.id),
    targetStatus: req.body.status,
    actorId: req.user!.id,
    actorRole: req.user!.role,
    actorCanteenId: req.user!.canteenId,
    note: req.body.note,
  });
  return sendSuccess(res, updated, `Order status updated to ${updated.status}`);
});

export const verifyPickup = asyncHandler(async (req: Request, res: Response) => {
  const result = await verifyAndCollectPickup({
    qrPayload: req.body.qrPayload,
    tokenCode: req.body.tokenCode,
    confirmCollection: req.body.confirmCollection ?? true,
    collectCash: req.body.collectCash,
    staffId: req.user!.id,
    staffRole: req.user!.role,
    staffCanteenId: req.user!.canteenId,
  });
  return sendSuccess(
    res,
    result,
    result.collected ? 'Order collected successfully' : 'Token verified and ready for pickup'
  );
});

export const listWasteRecords = asyncHandler(async (req: Request, res: Response) => {
  const canteenId = getScopedCanteenId(req);
  const records = await prisma.wasteRecord.findMany({
    where: canteenId ? { canteenId } : undefined,
    include: { canteen: { select: { name: true } } },
    orderBy: { recordedDate: 'desc' },
    take: 100,
  });

  const totals = records.reduce(
    (acc, r) => {
      acc.prepared += r.preparedQty;
      acc.sold += r.soldQty;
      acc.wasted += r.wastedQty;
      return acc;
    },
    { prepared: 0, sold: 0, wasted: 0 }
  );
  const wasteRatePercent =
    totals.prepared > 0 ? Math.round((totals.wasted / totals.prepared) * 10000) / 100 : 0;

  return sendSuccess(res, { records, summary: { ...totals, wasteRatePercent } }, 'Waste records fetched');
});

export const createWasteRecord = asyncHandler(async (req: Request, res: Response) => {
  const { canteenId, menuItemId, itemName, preparedQty, soldQty, wastedQty, reason, notes } = req.body;
  if (
    (req.user!.role === 'STAFF' || req.user!.role === 'MANAGER') &&
    req.user!.canteenId &&
    req.user!.canteenId !== canteenId
  ) {
    throw new AppError('Cannot record waste for another canteen.', 403, 'FORBIDDEN');
  }

  const wastePct = Math.round((wastedQty / preparedQty) * 10000) / 100;
  const record = await prisma.wasteRecord.create({
    data: {
      canteenId,
      menuItemId: menuItemId ?? null,
      itemName,
      preparedQty,
      soldQty,
      wastedQty,
      wastePct,
      reason,
      notes: notes ?? null,
      recordedById: req.user!.id,
    },
  });

  await recordAuditLog({
    actorId: req.user!.id,
    action: 'WASTE_RECORDED',
    entity: 'WasteRecord',
    entityId: record.id,
    newValue: { itemName, wastedQty, wastePct, reason },
  });

  return sendSuccess(res, record, 'Waste record saved', 201);
});
