import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { apiClient, getErrorMessage } from '../api/client';
import { useCart } from '../context/CartContext';
import { useToast } from '../context/ToastContext';
import { Order } from '../types';
import { MainLayout } from '../layouts/MainLayout';
import { OrderCard } from '../components/orders/OrderCard';
import { EmptyState, ErrorState, LoadingSkeleton } from '../components/ui/Primitives';
import { Button } from '../components/ui/Button';

export function OrdersPage() {
  const { addToCart } = useCart();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const { data: orders = [], isLoading, isError, refetch } = useQuery<Order[]>({
    queryKey: ['orders'],
    queryFn: async () => (await apiClient.get('/orders/my-orders')).data.data,
  });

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
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">Order History</h1>
          <p className="text-sm text-slate-500">
            Track active tokens or reorder your previous canteen meals in one tap
          </p>
        </div>

        {isLoading && <LoadingSkeleton rows={4} />}
        {isError && (
          <ErrorState message="Could not load your orders." onRetry={() => void refetch()} />
        )}
        {!isLoading && !isError && orders.length === 0 && (
          <EmptyState
            title="No orders yet"
            description="Place your first pre-order to receive a digital token."
            action={<Button onClick={() => navigate('/menu')}>Browse Menu</Button>}
          />
        )}
        {!isLoading && !isError && orders.length > 0 && (
          <div className="grid gap-4 md:grid-cols-2">
            {orders.map((order) => (
              <OrderCard
                key={order.id}
                order={order}
                onReorder={(o) => void handleReorder(o)}
              />
            ))}
          </div>
        )}
      </div>
    </MainLayout>
  );
}
