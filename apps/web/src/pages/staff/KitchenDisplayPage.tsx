import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, ChefHat, Clock } from 'lucide-react';
import { apiClient, getErrorMessage } from '../../api/client';
import { useToast } from '../../context/ToastContext';
import { Order, OrderStatus } from '../../types';
import { formatTime } from '../../utils/format';
import { StaffLayout } from '../../layouts/StaffLayout';
import { Badge, Card, EmptyState, LoadingSkeleton } from '../../components/ui/Primitives';
import { Button } from '../../components/ui/Button';

interface KitchenOrder extends Order {
  ageMins: number;
  maxPrepMins: number;
  isUrgent: boolean;
  priorityScore: number;
}

export function KitchenDisplayPage() {
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const { data: queue = [], isLoading } = useQuery<KitchenOrder[]>({
    queryKey: ['kitchen-queue'],
    queryFn: async () => (await apiClient.get('/staff/kitchen')).data.data,
    refetchInterval: 8000,
  });

  const statusMutation = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: OrderStatus }) =>
      apiClient.patch(`/staff/orders/${id}/status`, { status }),
    onSuccess: (_res, vars) => {
      showToast(`Token updated to ${vars.status}`, 'success');
      void queryClient.invalidateQueries({ queryKey: ['kitchen-queue'] });
      void queryClient.invalidateQueries({ queryKey: ['staff-orders'] });
    },
    onError: (err) => showToast(getErrorMessage(err), 'error'),
  });

  return (
    <StaffLayout>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-extrabold text-slate-900 flex items-center gap-2">
              <ChefHat className="h-6 w-6 text-brand-600" />
              Kitchen Display System (KDS)
            </h1>
            <p className="text-sm text-slate-500">
              Prioritized automatically by pickup slot, order age, and prep time
            </p>
          </div>
          <Badge variant="brand">{queue.length} Active Tickets</Badge>
        </div>

        {isLoading && <LoadingSkeleton rows={3} />}
        {!isLoading && queue.length === 0 && (
          <EmptyState
            title="Kitchen queue is empty"
            description="New incoming student orders will appear here automatically."
          />
        )}

        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {queue.map((order) => (
            <Card
              key={order.id}
              className={`p-5 flex flex-col justify-between border-2 ${
                order.isUrgent
                  ? 'border-rose-400 bg-rose-50/30'
                  : order.status === 'PREPARING'
                  ? 'border-amber-300'
                  : 'border-slate-200'
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    {order.isUrgent && (
                      <Badge variant="danger" className="mb-1.5">
                        <AlertTriangle className="h-3 w-3" />
                        URGENT
                      </Badge>
                    )}
                    <p className="font-mono text-3xl font-black text-slate-900">
                      TOKEN {order.token?.tokenCode}
                    </p>
                  </div>
                  <Badge
                    variant={
                      order.status === 'READY'
                        ? 'success'
                        : order.status === 'PREPARING'
                        ? 'warning'
                        : 'info'
                    }
                  >
                    {order.status}
                  </Badge>
                </div>

                <ul className="mt-4 space-y-1.5 border-y border-slate-200/80 py-3 text-base font-bold text-slate-900">
                  {order.items.map((item) => (
                    <li key={item.id}>
                      {item.quantity} × {item.itemName}
                    </li>
                  ))}
                </ul>

                {order.specialInstructions && (
                  <p className="mt-2 rounded-lg bg-amber-50 px-2.5 py-1.5 text-xs font-medium text-amber-900">
                    Note: {order.specialInstructions}
                  </p>
                )}

                <div className="mt-3 flex items-center justify-between text-xs text-slate-600">
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3.5 w-3.5" />
                    Pickup: {order.pickupSlot?.label || formatTime(order.createdAt)}
                  </span>
                  <span>Age: {order.ageMins} min</span>
                </div>
              </div>

              <div className="mt-5">
                {order.status === 'RECEIVED' && (
                  <Button
                    size="lg"
                    className="w-full"
                    loading={statusMutation.isPending}
                    onClick={() =>
                      statusMutation.mutate({ id: order.id, status: 'PREPARING' })
                    }
                  >
                    START PREPARING
                  </Button>
                )}
                {order.status === 'PREPARING' && (
                  <Button
                    size="lg"
                    variant="secondary"
                    className="w-full"
                    loading={statusMutation.isPending}
                    onClick={() =>
                      statusMutation.mutate({ id: order.id, status: 'READY' })
                    }
                  >
                    MARK READY
                  </Button>
                )}
                {order.status === 'READY' && (
                  <div className="rounded-xl bg-emerald-50 border border-emerald-200 py-2.5 text-center text-xs font-bold text-emerald-700">
                    Ready at {order.counter?.name || 'Counter 1'} — Awaiting QR Scan
                  </div>
                )}
              </div>
            </Card>
          ))}
        </div>
      </div>
    </StaffLayout>
  );
}
