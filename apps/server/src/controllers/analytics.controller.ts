import { Request, Response } from 'express';
import { prisma } from '@smart-canteen/database';
import { generateDemandForecast } from '../services/forecast.service';
import { AppError } from '../utils/AppError';
import { sendSuccess } from '../utils/apiResponse';
import { asyncHandler } from '../utils/asyncHandler';

export const getSalesAnalytics = asyncHandler(async (req: Request, res: Response) => {
  const canteenId =
    req.user!.role === 'MANAGER'
      ? req.user!.canteenId ?? undefined
      : req.query.canteenId
      ? String(req.query.canteenId)
      : undefined;

  const now = new Date();
  const startOfToday = new Date(now);
  startOfToday.setHours(0, 0, 0, 0);
  const startOfMonth = new Date(startOfToday);
  startOfMonth.setDate(startOfToday.getDate() - 29);

  const orders = await prisma.order.findMany({
    where: {
      ...(canteenId ? { canteenId } : {}),
      createdAt: { gte: startOfMonth },
    },
    include: { items: true },
  });

  const nonCancelled = orders.filter((o) => o.status !== 'CANCELLED');
  const todayAll = orders.filter((o) => o.createdAt >= startOfToday);
  const todayNonCancelled = todayAll.filter((o) => o.status !== 'CANCELLED');

  const todaySummary = {
    orders: todayAll.length,
    revenue: Math.round(todayNonCancelled.reduce((s, o) => s + o.totalAmount, 0) * 100) / 100,
    completed: todayAll.filter((o) => o.status === 'COLLECTED').length,
    cancelled: todayAll.filter((o) => o.status === 'CANCELLED').length,
  };

  const monthRevenue =
    Math.round(nonCancelled.reduce((s, o) => s + o.totalAmount, 0) * 100) / 100;

  const popularMap = new Map<string, { name: string; quantity: number; revenue: number }>();
  for (const o of nonCancelled) {
    for (const item of o.items) {
      const prev = popularMap.get(item.itemName) ?? {
        name: item.itemName,
        quantity: 0,
        revenue: 0,
      };
      prev.quantity += item.quantity;
      prev.revenue = Math.round((prev.revenue + item.totalPrice) * 100) / 100;
      popularMap.set(item.itemName, prev);
    }
  }
  const popularItems = Array.from(popularMap.values())
    .sort((a, b) => b.quantity - a.quantity)
    .slice(0, 8);

  const dailyTrend: Array<{ date: string; revenue: number; orders: number }> = [];
  for (let d = 6; d >= 0; d--) {
    const day = new Date(startOfToday);
    day.setDate(startOfToday.getDate() - d);
    const key = day.toISOString().slice(0, 10);
    const dayOrders = nonCancelled.filter(
      (o) => o.createdAt.toISOString().slice(0, 10) === key
    );
    dailyTrend.push({
      date: day.toLocaleDateString('en-IN', { month: 'short', day: 'numeric' }),
      revenue: Math.round(dayOrders.reduce((s, o) => s + o.totalAmount, 0) * 100) / 100,
      orders: dayOrders.length,
    });
  }

  return sendSuccess(
    res,
    {
      today: todaySummary,
      monthRevenue,
      totalOrders30d: orders.length,
      popularItems,
      dailyTrend,
    },
    'Sales analytics fetched'
  );
});

export const getPeakHours = asyncHandler(async (req: Request, res: Response) => {
  const canteenId =
    req.user!.role === 'MANAGER'
      ? req.user!.canteenId ?? undefined
      : req.query.canteenId
      ? String(req.query.canteenId)
      : undefined;

  const orders = await prisma.order.findMany({
    where: {
      ...(canteenId ? { canteenId } : {}),
      status: { not: 'CANCELLED' },
    },
    select: { createdAt: true, pickupSlot: { select: { label: true } } },
  });

  const hourCounts = new Map<number, number>();
  for (let h = 8; h <= 20; h++) hourCounts.set(h, 0);
  const slotCounts = new Map<string, number>();

  for (const o of orders) {
    const h = o.createdAt.getHours();
    if (hourCounts.has(h)) hourCounts.set(h, (hourCounts.get(h) ?? 0) + 1);
    if (o.pickupSlot?.label) {
      slotCounts.set(o.pickupSlot.label, (slotCounts.get(o.pickupSlot.label) ?? 0) + 1);
    }
  }

  const hourly = Array.from(hourCounts.entries()).map(([h, count]) => ({
    hour: `${String(h).padStart(2, '0')}:00`,
    orders: count,
  }));

  const slots = Array.from(slotCounts.entries())
    .map(([slot, count]) => ({ slot, orders: count }))
    .sort((a, b) => b.orders - a.orders);

  return sendSuccess(res, { hourly, slots }, 'Peak hours analytics fetched');
});

export const getForecast = asyncHandler(async (req: Request, res: Response) => {
  let canteenId = req.query.canteenId ? String(req.query.canteenId) : '';
  if (!canteenId) {
    const c = await prisma.canteen.findFirst({ where: { isActive: true } });
    if (!c) throw new AppError('No active canteen found.', 404, 'NOT_FOUND');
    canteenId = c.id;
  }
  const mealWindow = (req.query.mealWindow ? String(req.query.mealWindow) : 'LUNCH') as
    | 'BREAKFAST'
    | 'LUNCH'
    | 'SNACKS'
    | 'ALL_DAY';
  const forecast = await generateDemandForecast(canteenId, mealWindow);
  return sendSuccess(res, forecast, 'Demand forecast generated');
});

export const getAuditLogs = asyncHandler(async (_req: Request, res: Response) => {
  const logs = await prisma.auditLog.findMany({
    include: { actor: { select: { name: true, email: true, role: true } } },
    orderBy: { createdAt: 'desc' },
    take: 60,
  });
  return sendSuccess(res, logs, 'Audit logs fetched');
});

export const getAdminOverview = asyncHandler(async (_req: Request, res: Response) => {
  const [students, staff, canteens, menuCount, lowStockItems, recentLogs, pendingUpiPayments] =
    await Promise.all([
      prisma.user.findMany({
        where: { role: 'STUDENT' },
        select: {
          id: true,
          name: true,
          email: true,
          phone: true,
          isActive: true,
          createdAt: true,
          studentProfile: { select: { rollNumber: true, department: true, year: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 50,
      }),
      prisma.user.findMany({
        where: { role: { in: ['STAFF', 'MANAGER'] } },
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          isActive: true,
          staffProfile: { select: { employeeCode: true, designation: true } },
        },
        orderBy: { createdAt: 'asc' },
      }),
      prisma.canteen.findMany({
        include: { counters: true },
      }),
      prisma.menuItem.count(),
      prisma.inventoryItem.findMany({
        orderBy: { currentStock: 'asc' },
      }),
      prisma.auditLog.findMany({
        include: { actor: { select: { name: true, role: true } } },
        orderBy: { createdAt: 'desc' },
        take: 25,
      }),
      prisma.payment.findMany({
        where: {
          method: 'UPI',
          status: { in: ['PENDING', 'PENDING_VERIFICATION'] },
          order: { status: { not: 'CANCELLED' } },
        },
        include: {
          order: {
            select: {
              id: true,
              orderNumber: true,
              totalAmount: true,
              status: true,
              createdAt: true,
              user: { select: { id: true, name: true, email: true } },
              token: { select: { tokenCode: true } },
            },
          },
        },
        orderBy: { updatedAt: 'desc' },
        take: 30,
      }),
    ]);

  const lowStockCount = lowStockItems.filter((i) => i.currentStock <= i.minStock).length;

  return sendSuccess(
    res,
    {
      counts: {
        students: students.length,
        staff: staff.length,
        menuItems: menuCount,
        lowStock: lowStockCount,
        pendingUpi: pendingUpiPayments.length,
      },
      students,
      staff,
      canteens,
      recentLogs,
      pendingUpiPayments,
    },
    'Admin overview fetched'
  );
});
