import { prisma } from '@smart-canteen/database';
import { DemandForecastItem, DemandForecastResult } from '@smart-canteen/types';
import { env } from '../config/env';

function getMealHours(window: 'BREAKFAST' | 'LUNCH' | 'SNACKS' | 'ALL_DAY') {
  switch (window) {
    case 'BREAKFAST':
      return { start: 7, end: 11 };
    case 'LUNCH':
      return { start: 11, end: 15 };
    case 'SNACKS':
      return { start: 15, end: 22 };
    default:
      return { start: 0, end: 24 };
  }
}

export async function generateDemandForecast(
  canteenId: string,
  mealWindow: 'BREAKFAST' | 'LUNCH' | 'SNACKS' | 'ALL_DAY' = 'LUNCH',
  targetDateStr?: string
): Promise<DemandForecastResult> {
  const targetDate = targetDateStr ? new Date(targetDateStr) : new Date(Date.now() + 86400000);
  const lookbackStart = new Date();
  lookbackStart.setDate(lookbackStart.getDate() - 30);

  const orders = await prisma.order.findMany({
    where: {
      canteenId,
      status: { not: 'CANCELLED' },
      createdAt: { gte: lookbackStart },
    },
    include: {
      items: { include: { menuItem: { include: { category: true } } } },
    },
  });

  const hours = getMealHours(mealWindow);
  const distinctDays = new Set<string>();
  const windowOrders = orders.filter((o) => {
    distinctDays.add(o.createdAt.toISOString().slice(0, 10));
    const h = o.createdAt.getHours();
    return h >= hours.start && h < hours.end;
  });

  // Optional Python FastAPI ML microservice delegation if running
  if (env.AI_SERVICE_URL) {
    try {
      const resp = await fetch(new URL('predict', env.AI_SERVICE_URL), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          canteenId,
          mealWindow,
          targetDate: targetDate.toISOString().slice(0, 10),
          distinctDaysCount: distinctDays.size,
          historicalOrders: windowOrders.map((o) => ({
            createdAt: o.createdAt.toISOString(),
            items: o.items.map((i) => ({
              menuItemId: i.menuItemId,
              menuItemName: i.itemName,
              categoryName: i.menuItem.category.name,
              quantity: i.quantity,
            })),
          })),
        }),
        signal: AbortSignal.timeout(2500),
      });
      if (resp.ok) {
        const mlData = (await resp.json()) as DemandForecastResult;
        return { ...mlData, source: 'python-fastapi' };
      }
    } catch {
      // Fallback cleanly to built-in statistical model when FastAPI sidecar is not started
    }
  }

  const activeDays = Math.max(distinctDays.size, 1);
  const dataSufficient = distinctDays.size >= 7;
  const sevenDaysAgo = Date.now() - 7 * 86400000;

  const itemAgg = new Map<
    string,
    { name: string; categoryName: string; weightedQty: number; samples: number }
  >();

  for (const order of windowOrders) {
    const recencyWeight = order.createdAt.getTime() >= sevenDaysAgo ? 1.4 : 1.0;
    for (const item of order.items) {
      const prev = itemAgg.get(item.menuItemId) ?? {
        name: item.itemName,
        categoryName: item.menuItem.category.name,
        weightedQty: 0,
        samples: 0,
      };
      prev.weightedQty += item.quantity * recencyWeight;
      prev.samples += 1;
      itemAgg.set(item.menuItemId, prev);
    }
  }

  const dayOfWeek = targetDate.getDay();
  const weekdayFactor = dayOfWeek === 0 || dayOfWeek === 6 ? 0.65 : 1.05;

  const items: DemandForecastItem[] = Array.from(itemAgg.entries())
    .map(([menuItemId, stat]) => {
      const expectedQuantity = Math.max(
        1,
        Math.round((stat.weightedQty / activeDays) * weekdayFactor)
      );
      const recommendedPrepQuantity = Math.max(1, Math.round(expectedQuantity * 1.05));
      const confidence: 'LOW' | 'MEDIUM' | 'HIGH' =
        !dataSufficient || stat.samples < 3
          ? 'LOW'
          : stat.samples >= 10
          ? 'HIGH'
          : 'MEDIUM';

      return {
        menuItemId,
        menuItemName: stat.name,
        categoryName: stat.categoryName,
        expectedQuantity,
        recommendedPrepQuantity,
        confidence,
        historicalSamples: stat.samples,
      };
    })
    .sort((a, b) => b.expectedQuantity - a.expectedQuantity)
    .slice(0, 10);

  return {
    canteenId,
    targetDate: targetDate.toISOString().slice(0, 10),
    mealWindow,
    expectedTotalOrders: Math.round((windowOrders.length / activeDays) * weekdayFactor),
    dataSufficient,
    source: 'node-statistical-fallback',
    disclaimer: dataSufficient
      ? `Based on ${distinctDays.size} days of historical order data.`
      : `Prediction is based on limited data (${distinctDays.size} distinct day(s) recorded; 7+ days recommended for reliable forecasting).`,
    items,
  };
}
