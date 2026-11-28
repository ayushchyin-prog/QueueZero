import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  AreaChart,
  Area,
} from 'recharts';
import { Sparkles } from 'lucide-react';
import { apiClient } from '../api/client';
import { formatCurrency } from '../utils/format';
import { StaffLayout } from '../layouts/StaffLayout';
import { Badge, Card, LoadingSkeleton } from '../components/ui/Primitives';

interface SalesData {
  today: { orders: number; revenue: number; completed: number; cancelled: number };
  monthRevenue: number;
  totalOrders30d: number;
  popularItems: Array<{ name: string; quantity: number; revenue: number }>;
  dailyTrend: Array<{ date: string; revenue: number; orders: number }>;
}

interface PeakData {
  hourly: Array<{ hour: string; orders: number }>;
  slots: Array<{ slot: string; orders: number }>;
}

interface ForecastData {
  targetDate: string;
  mealWindow: string;
  expectedTotalOrders: number;
  dataSufficient: boolean;
  source: string;
  disclaimer: string;
  items: Array<{
    menuItemId: string;
    menuItemName: string;
    categoryName: string;
    expectedQuantity: number;
    recommendedPrepQuantity: number;
    confidence: 'LOW' | 'MEDIUM' | 'HIGH';
  }>;
}

export function AnalyticsPage() {
  const [mealWindow, setMealWindow] = useState<'BREAKFAST' | 'LUNCH' | 'SNACKS'>('LUNCH');

  const { data: sales, isLoading: salesLoading } = useQuery<SalesData>({
    queryKey: ['analytics', 'sales'],
    queryFn: async () => (await apiClient.get('/analytics/sales')).data.data,
  });

  const { data: peak } = useQuery<PeakData>({
    queryKey: ['analytics', 'peak-hours'],
    queryFn: async () => (await apiClient.get('/analytics/peak-hours')).data.data,
  });

  const { data: forecast } = useQuery<ForecastData>({
    queryKey: ['analytics', 'forecast', mealWindow],
    queryFn: async () =>
      (await apiClient.get('/analytics/forecast', { params: { mealWindow } })).data.data,
  });

  return (
    <StaffLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">
            Sales Analytics & AI Demand Forecast
          </h1>
          <p className="text-sm text-slate-500">
            Live database metrics: daily sales, popular items, peak hours, and prep planning
          </p>
        </div>

        {salesLoading ? (
          <LoadingSkeleton rows={4} />
        ) : (
          sales && (
            <>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <Card className="p-4">
                  <p className="text-xs text-slate-500">Today&apos;s Orders</p>
                  <p className="mt-1 text-2xl font-extrabold text-slate-900">
                    {sales.today.orders}
                  </p>
                </Card>
                <Card className="p-4">
                  <p className="text-xs text-slate-500">Today&apos;s Revenue</p>
                  <p className="mt-1 text-2xl font-extrabold text-emerald-600">
                    {formatCurrency(sales.today.revenue)}
                  </p>
                </Card>
                <Card className="p-4">
                  <p className="text-xs text-slate-500">Completed Today</p>
                  <p className="mt-1 text-2xl font-extrabold text-slate-900">
                    {sales.today.completed}
                  </p>
                </Card>
                <Card className="p-4">
                  <p className="text-xs text-slate-500">Cancelled Today</p>
                  <p className="mt-1 text-2xl font-extrabold text-rose-600">
                    {sales.today.cancelled}
                  </p>
                </Card>
              </div>

              <div className="grid gap-6 lg:grid-cols-2">
                <Card className="p-5">
                  <h2 className="text-base font-bold text-slate-900 mb-4">
                    7-Day Revenue Trend
                  </h2>
                  <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height={256} minWidth={0}>
                      <AreaChart data={sales.dailyTrend}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                        <XAxis dataKey="date" tick={{ fontSize: 12 }} />
                        <YAxis tick={{ fontSize: 12 }} />
                        <Tooltip />
                        <Area
                          type="monotone"
                          dataKey="revenue"
                          stroke="#ea580c"
                          fill="#ffedd5"
                          strokeWidth={2}
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </Card>

                <Card className="p-5">
                  <h2 className="text-base font-bold text-slate-900 mb-4">
                    Peak Hours Demand
                  </h2>
                  <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height={256} minWidth={0}>
                      <BarChart data={peak?.hourly ?? []}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                        <XAxis dataKey="hour" tick={{ fontSize: 11 }} />
                        <YAxis tick={{ fontSize: 12 }} allowDecimals={false} />
                        <Tooltip />
                        <Bar dataKey="orders" fill="#0f172a" radius={[6, 6, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </Card>
              </div>

              {/* Popular Foods & AI Demand Forecast */}
              <div className="grid gap-6 lg:grid-cols-2">
                <Card className="p-5">
                  <h2 className="text-base font-bold text-slate-900 mb-4">
                    Top Popular Food Items
                  </h2>
                  <div className="space-y-2.5">
                    {sales.popularItems.map((item, idx) => (
                      <div
                        key={item.name}
                        className="flex items-center justify-between rounded-xl bg-slate-50 px-3.5 py-2.5 text-sm"
                      >
                        <div className="flex items-center gap-3">
                          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-slate-900 text-xs font-bold text-white">
                            {idx + 1}
                          </span>
                          <span className="font-semibold text-slate-900">{item.name}</span>
                        </div>
                        <div className="text-right">
                          <span className="font-bold text-slate-900">{item.quantity} sold</span>
                          <span className="ml-2 text-xs text-slate-500">
                            ({formatCurrency(item.revenue)})
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </Card>

                <Card className="p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                        <Sparkles className="h-4 w-4 text-brand-600" />
                        Tomorrow {mealWindow} Forecast (AI)
                      </h2>
                      <p className="text-xs text-slate-500">
                        Expected Orders: <strong>{forecast?.expectedTotalOrders ?? 0}</strong>
                      </p>
                    </div>
                    <select
                      value={mealWindow}
                      onChange={(e) =>
                        setMealWindow(e.target.value as 'BREAKFAST' | 'LUNCH' | 'SNACKS')
                      }
                      className="rounded-xl border border-slate-300 px-3 py-1.5 text-xs font-semibold"
                    >
                      <option value="BREAKFAST">Breakfast</option>
                      <option value="LUNCH">Lunch</option>
                      <option value="SNACKS">Snacks</option>
                    </select>
                  </div>

                  {forecast && (
                    <>
                      <p className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-900">
                        {forecast.disclaimer}
                      </p>
                      <div className="space-y-2">
                        {forecast.items.slice(0, 6).map((item) => (
                          <div
                            key={item.menuItemId}
                            className="flex items-center justify-between rounded-xl border border-slate-100 px-3 py-2 text-sm"
                          >
                            <span className="font-medium text-slate-900">
                              {item.menuItemName}
                            </span>
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-brand-700">
                                Prep: {item.recommendedPrepQuantity}
                              </span>
                              <Badge
                                variant={
                                  item.confidence === 'HIGH'
                                    ? 'success'
                                    : item.confidence === 'MEDIUM'
                                    ? 'warning'
                                    : 'neutral'
                                }
                              >
                                {item.confidence}
                              </Badge>
                            </div>
                          </div>
                        ))}
                      </div>
                    </>
                  )}
                </Card>
              </div>
            </>
          )
        )}
      </div>
    </StaffLayout>
  );
}
