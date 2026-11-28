import { Link, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, Clock, Gift, Heart, UtensilsCrossed } from 'lucide-react';
import { apiClient, getErrorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { useToast } from '../context/ToastContext';
import { GiftScratchCard, MenuItem, Order } from '../types';
import { formatCurrency, formatTime, ORDER_STATUS_META } from '../utils/format';
import { MainLayout } from '../layouts/MainLayout';
import { Badge, Card, EmptyState, LoadingSkeleton } from '../components/ui/Primitives';
import { Button } from '../components/ui/Button';
import { OrderCard } from '../components/orders/OrderCard';
import { GiftScratchCardWidget } from '../components/orders/GiftScratchCardWidget';

export function StudentDashboardPage() {
  const { user } = useAuth();
  const { addToCart, setGiftCode } = useCart();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const { data: orders = [], isLoading: ordersLoading } = useQuery<Order[]>({
    queryKey: ['orders'],
    queryFn: async () => (await apiClient.get('/orders/my-orders')).data.data,
  });

  const { data: menuItems = [] } = useQuery<MenuItem[]>({
    queryKey: ['menu', 'popular'],
    queryFn: async () =>
      (await apiClient.get('/menu', { params: { available: 'true' } })).data.data,
  });

  const { data: favorites = [] } = useQuery<Array<{ id: string; menuItem: MenuItem }>>({
    queryKey: ['favorites'],
    queryFn: async () => (await apiClient.get('/favorites')).data.data,
  });

  const { data: giftCards = [] } = useQuery<GiftScratchCard[]>({
    queryKey: ['gift-cards'],
    queryFn: async () => (await apiClient.get('/orders/gifts/my')).data.data,
  });

  const activeOrders = orders.filter((o) =>
    ['PLACED', 'RECEIVED', 'PREPARING', 'READY'].includes(o.status)
  );
  const recentOrders = orders
    .filter((o) => ['COLLECTED', 'CANCELLED'].includes(o.status))
    .slice(0, 4);

  const handleReorder = async (order: Order) => {
    try {
      for (const item of order.items) {
        await addToCart(order.canteenId, item.menuItemId, item.quantity);
      }
      navigate('/cart');
    } catch (err) {
      showToast(getErrorMessage(err), 'error');
    }
  };

  return (
    <MainLayout>
      <div className="space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900">
              Welcome back, {user?.name.split(' ')[0]}!
            </h1>
            <p className="text-sm text-slate-500">
              {user?.studentProfile
                ? `${user.studentProfile.rollNumber} • ${user.studentProfile.department}`
                : 'Ready to skip the break-time queue?'}
            </p>
          </div>
          <Link to="/menu">
            <Button>
              <UtensilsCrossed className="h-4 w-4" />
              Order Food Now
            </Button>
          </Link>
        </div>

        {/* Active Orders */}
        <section className="space-y-3">
          <h2 className="text-lg font-bold text-slate-900">Active Orders</h2>
          {ordersLoading ? (
            <LoadingSkeleton rows={2} />
          ) : activeOrders.length === 0 ? (
            <EmptyState
              title="No active orders right now"
              description="Pre-order your meal before leaving class to get an instant digital token."
              action={
                <Link to="/menu">
                  <Button size="sm">Browse Menu</Button>
                </Link>
              }
            />
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {activeOrders.map((order) => {
                const meta = ORDER_STATUS_META[order.status];
                return (
                  <Card
                    key={order.id}
                    className="p-5 border-2 border-brand-200 bg-gradient-to-br from-white to-brand-50/40"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                          Order Token
                        </p>
                        <p className="font-mono text-3xl font-extrabold text-brand-600">
                          {order.token?.tokenCode || '—'}
                        </p>
                      </div>
                      <Badge variant={meta.variant}>{meta.label}</Badge>
                    </div>

                    <div className="mt-3 text-xs text-slate-700">
                      {order.items.map((i) => `${i.quantity} × ${i.itemName}`).join(', ')}
                    </div>

                    {order.queueInfo && order.status !== 'READY' && (
                      <div className="mt-4 grid grid-cols-2 gap-3 rounded-xl bg-white p-3 border border-slate-200/80 text-xs">
                        <div>
                          <p className="text-slate-500">Queue Position</p>
                          <p className="text-sm font-bold text-slate-900">
                            #{order.queueInfo.queuePosition} ({order.queueInfo.ordersAhead} ahead)
                          </p>
                        </div>
                        <div>
                          <p className="text-slate-500 flex items-center gap-1">
                            <Clock className="h-3.5 w-3.5 text-brand-600" />
                            Estimated Wait
                          </p>
                          <p className="text-sm font-bold text-brand-700">
                            ~{order.queueInfo.estimatedWaitMinutes} min
                            {order.queueInfo.estimatedReadyAt
                              ? ` (${formatTime(order.queueInfo.estimatedReadyAt)})`
                              : ''}
                          </p>
                        </div>
                      </div>
                    )}

                    {order.status === 'READY' && (
                      <div className="mt-4 rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs font-semibold text-emerald-800">
                        Ready for pickup at {order.counter?.name ?? 'Counter 1'}! Show your QR code.
                      </div>
                    )}

                    <div className="mt-4 flex justify-end">
                      <Link to={`/orders/${order.id}/track`}>
                        <Button size="sm">
                          Track Order & QR
                          <ArrowRight className="h-3.5 w-3.5" />
                        </Button>
                      </Link>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </section>

        {/* Gift Scratch Cards */}
        {giftCards.filter((g) => !g.isRedeemed).length > 0 && (
          <section className="space-y-3">
            <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <Gift className="h-5 w-5 text-brand-600" />
              Your Gift Scratch Cards (Redeem After First Order)
            </h2>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {giftCards
                .filter((g) => !g.isRedeemed)
                .slice(0, 6)
                .map((card) => (
                  <GiftScratchCardWidget
                    key={card.id}
                    card={card}
                    onScratched={() => void queryClient.invalidateQueries({ queryKey: ['gift-cards'] })}
                    onApplyCode={(code) => {
                      setGiftCode(code);
                      showToast(`Gift code ${code} selected!`, 'success');
                      navigate('/cart');
                    }}
                  />
                ))}
            </div>
          </section>
        )}

        {/* Favorites / Quick Order */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <Heart className="h-5 w-5 text-rose-500" />
              Popular & Favorite Items
            </h2>
            <Link to="/menu" className="text-xs font-semibold text-brand-600 hover:underline">
              Full Menu →
            </Link>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {(favorites.length > 0
              ? favorites.map((f) => f.menuItem)
              : menuItems.slice(0, 4)
            )
              .slice(0, 4)
              .map((item) => (
                <Card key={item.id} className="p-4 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-slate-900 truncate">{item.name}</p>
                    <p className="text-xs text-slate-500">
                      {formatCurrency(item.price)} • {item.prepTimeMins} min
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={!item.isAvailable}
                    onClick={() => void addToCart(item.canteenId, item.id, 1)}
                  >
                    + Add
                  </Button>
                </Card>
              ))}
          </div>
        </section>

        {/* Recent Orders */}
        {recentOrders.length > 0 && (
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">Recent Orders</h2>
              <Link to="/orders" className="text-xs font-semibold text-brand-600 hover:underline">
                View All →
              </Link>
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              {recentOrders.map((order) => (
                <OrderCard
                  key={order.id}
                  order={order}
                  onReorder={(o) => void handleReorder(o)}
                />
              ))}
            </div>
          </section>
        )}
      </div>
    </MainLayout>
  );
}
