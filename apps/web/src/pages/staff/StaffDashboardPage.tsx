import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, Clock, QrCode, XCircle } from 'lucide-react';
import { apiClient, getErrorMessage } from '../../api/client';
import { useToast } from '../../context/ToastContext';
import { Order, OrderStatus } from '../../types';
import { formatCurrency, formatTime } from '../../utils/format';
import { StaffLayout } from '../../layouts/StaffLayout';
import { Badge, Card, LoadingSkeleton } from '../../components/ui/Primitives';
import { Button } from '../../components/ui/Button';

interface StaffOrdersPayload {
  orders: Order[];
  summary: {
    todayTotal: number;
    received: number;
    preparing: number;
    ready: number;
    collected: number;
    cancelled: number;
    revenue: number;
  };
}

export function StaffDashboardPage() {
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery<StaffOrdersPayload>({
    queryKey: ['staff-orders'],
    queryFn: async () => (await apiClient.get('/staff/orders')).data.data,
    refetchInterval: 10000,
  });

  const statusMutation = useMutation({
    mutationFn: async ({ orderId, status }: { orderId: string; status: OrderStatus }) =>
      apiClient.patch(`/staff/orders/${orderId}/status`, { status }),
    onSuccess: (_res, vars) => {
      showToast(`Order moved to ${vars.status}`, 'success');
      void queryClient.invalidateQueries({ queryKey: ['staff-orders'] });
      void queryClient.invalidateQueries({ queryKey: ['kitchen-queue'] });
    },
    onError: (err) => showToast(getErrorMessage(err), 'error'),
  });

  const orders = data?.orders ?? [];
  const summary = data?.summary;

  const receivedOrders = orders.filter((o) => o.status === 'RECEIVED');
  const preparingOrders = orders.filter((o) => o.status === 'PREPARING');
  const readyOrders = orders.filter((o) => o.status === 'READY');

  return (
    <StaffLayout>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold text-slate-900">Staff Order Board</h1>
            <p className="text-sm text-slate-500">
              One-click order progression synced live with students and Now Serving TV
            </p>
          </div>
          <Link to="/staff/pickup">
            <Button>
              <QrCode className="h-4 w-4" />
              Scan / Verify QR Pickup
            </Button>
          </Link>
        </div>

        {/* Summary KPI Strip */}
        {summary && (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {[
              { label: "Today's Orders", value: summary.todayTotal, tone: 'text-slate-900' },
              { label: 'Received', value: summary.received, tone: 'text-sky-600' },
              { label: 'Preparing', value: summary.preparing, tone: 'text-amber-600' },
              { label: 'Ready', value: summary.ready, tone: 'text-emerald-600' },
              { label: 'Collected', value: summary.collected, tone: 'text-slate-700' },
              { label: 'Cancelled', value: summary.cancelled, tone: 'text-rose-600' },
            ].map((kpi) => (
              <Card key={kpi.label} className="p-3.5">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  {kpi.label}
                </p>
                <p className={`mt-1 text-2xl font-extrabold ${kpi.tone}`}>{kpi.value}</p>
              </Card>
            ))}
          </div>
        )}

        {isLoading ? (
          <LoadingSkeleton rows={4} />
        ) : (
          <div className="grid gap-5 lg:grid-cols-3">
            {/* RECEIVED */}
            <div className="rounded-2xl border border-slate-200 bg-slate-100/70 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-extrabold uppercase tracking-wider text-slate-700">
                  RECEIVED ({receivedOrders.length})
                </h2>
                <Badge variant="info">Incoming</Badge>
              </div>
              {receivedOrders.length === 0 && (
                <p className="text-xs text-slate-500 py-4 text-center">No new orders</p>
              )}
              {receivedOrders.map((order) => (
                <Card key={order.id} className="p-4 space-y-3">
                  <div className="flex items-start justify-between">
                    <div>
                      <p className="font-mono text-xl font-extrabold text-brand-600">
                        TOKEN {order.token?.tokenCode}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {order.user?.name} • {formatCurrency(order.totalAmount)}
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-600">
                      <Clock className="h-3.5 w-3.5" />
                      {order.pickupSlot?.label || formatTime(order.createdAt)}
                    </span>
                  </div>
                  <ul className="text-sm font-medium text-slate-800 space-y-0.5">
                    {order.items.map((item) => (
                      <li key={item.id}>
                        {item.quantity} × {item.itemName}
                      </li>
                    ))}
                  </ul>
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      className="flex-1"
                      loading={statusMutation.isPending}
                      onClick={() =>
                        statusMutation.mutate({ orderId: order.id, status: 'PREPARING' })
                      }
                    >
                      START PREPARING
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label="Cancel order"
                      onClick={() =>
                        statusMutation.mutate({ orderId: order.id, status: 'CANCELLED' })
                      }
                    >
                      <XCircle className="h-4 w-4 text-rose-500" />
                    </Button>
                  </div>
                </Card>
              ))}
            </div>

            {/* PREPARING */}
            <div className="rounded-2xl border border-amber-200 bg-amber-50/40 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-extrabold uppercase tracking-wider text-amber-900">
                  PREPARING ({preparingOrders.length})
                </h2>
                <Badge variant="warning">In Kitchen</Badge>
              </div>
              {preparingOrders.length === 0 && (
                <p className="text-xs text-slate-500 py-4 text-center">Nothing cooking</p>
              )}
              {preparingOrders.map((order) => (
                <Card key={order.id} className="p-4 space-y-3 border-amber-200">
                  <div className="flex items-start justify-between">
                    <div>
                      <p className="font-mono text-xl font-extrabold text-amber-700">
                        TOKEN {order.token?.tokenCode}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {order.counter?.name || 'Counter 1'}
                      </p>
                    </div>
                    <span className="text-xs font-medium text-slate-600">
                      {order.pickupSlot?.label || formatTime(order.createdAt)}
                    </span>
                  </div>
                  <ul className="text-sm font-medium text-slate-800 space-y-0.5">
                    {order.items.map((item) => (
                      <li key={item.id}>
                        {item.quantity} × {item.itemName}
                      </li>
                    ))}
                  </ul>
                  <Button
                    size="sm"
                    variant="secondary"
                    className="w-full"
                    loading={statusMutation.isPending}
                    onClick={() =>
                      statusMutation.mutate({ orderId: order.id, status: 'READY' })
                    }
                  >
                    MARK READY FOR PICKUP
                  </Button>
                </Card>
              ))}
            </div>

            {/* READY */}
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/40 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-extrabold uppercase tracking-wider text-emerald-900">
                  READY ({readyOrders.length})
                </h2>
                <Badge variant="success">At Counter</Badge>
              </div>
              {readyOrders.length === 0 && (
                <p className="text-xs text-slate-500 py-4 text-center">No pending pickups</p>
              )}
              {readyOrders.map((order) => (
                <Card key={order.id} className="p-4 space-y-3 border-emerald-200">
                  <div className="flex items-start justify-between">
                    <div>
                      <p className="font-mono text-xl font-extrabold text-emerald-700">
                        TOKEN {order.token?.tokenCode}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {order.counter?.name || 'Counter 1'} • {order.payment?.method}
                      </p>
                    </div>
                    <Badge variant="success">READY</Badge>
                  </div>
                  <ul className="text-sm font-medium text-slate-800 space-y-0.5">
                    {order.items.map((item) => (
                      <li key={item.id}>
                        {item.quantity} × {item.itemName}
                      </li>
                    ))}
                  </ul>
                  <Link to={`/staff/pickup?token=${order.token?.tokenCode}`} className="block">
                    <Button size="sm" variant="outline" className="w-full">
                      <QrCode className="h-3.5 w-3.5" />
                      Verify & Collect
                    </Button>
                  </Link>
                </Card>
              ))}
            </div>
          </div>
        )}
      </div>
    </StaffLayout>
  );
}
