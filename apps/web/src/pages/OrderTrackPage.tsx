import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Clock, Star, XCircle } from 'lucide-react';
import { apiClient, getErrorMessage } from '../api/client';
import { useToast } from '../context/ToastContext';
import { Order } from '../types';
import { formatCurrency, formatTime, ORDER_STATUS_META } from '../utils/format';
import { MainLayout } from '../layouts/MainLayout';
import { StatusTimeline } from '../components/orders/StatusTimeline';
import { QRCodeCard } from '../components/orders/QRCodeCard';
import { GiftScratchCardWidget } from '../components/orders/GiftScratchCardWidget';
import { Badge, Card, ErrorState, LoadingSkeleton } from '../components/ui/Primitives';
import { Button } from '../components/ui/Button';

export function OrderTrackPage() {
  const { id } = useParams<{ id: string }>();
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');

  const { data: order, isLoading, isError, refetch } = useQuery<Order>({
    queryKey: ['order', id],
    queryFn: async () => (await apiClient.get(`/orders/${id}`)).data.data,
    enabled: Boolean(id),
    refetchInterval: 7000, // Fallback sync alongside live Socket.IO
  });

  const cancelMutation = useMutation({
    mutationFn: async () => apiClient.post(`/orders/${id}/cancel`, { reason: 'Cancelled by student' }),
    onSuccess: () => {
      showToast('Order cancelled', 'info');
      void queryClient.invalidateQueries({ queryKey: ['order', id] });
      void queryClient.invalidateQueries({ queryKey: ['orders'] });
    },
    onError: (err) => showToast(getErrorMessage(err), 'error'),
  });

  const reviewMutation = useMutation({
    mutationFn: async () =>
      apiClient.post('/reviews', { orderId: id, rating, comment: comment.trim() || undefined }),
    onSuccess: () => {
      showToast('Thank you for your feedback!', 'success');
      void queryClient.invalidateQueries({ queryKey: ['order', id] });
    },
    onError: (err) => showToast(getErrorMessage(err), 'error'),
  });

  return (
    <MainLayout>
      {isLoading && <LoadingSkeleton rows={4} />}
      {isError && (
        <ErrorState message="Unable to load order tracking." onRetry={() => void refetch()} />
      )}
      {order && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2.5">
                <h1 className="text-2xl font-extrabold text-slate-900">
                  Order {order.orderNumber}
                </h1>
                <Badge variant={ORDER_STATUS_META[order.status].variant}>
                  {ORDER_STATUS_META[order.status].label}
                </Badge>
              </div>
              <p className="text-sm text-slate-500">
                {order.canteen?.name} • Live updates enabled
              </p>
            </div>

            {['PLACED', 'RECEIVED', 'PREPARING'].includes(order.status) && (
              <Button
                variant="outline"
                size="sm"
                loading={cancelMutation.isPending}
                onClick={() => void cancelMutation.mutate()}
              >
                <XCircle className="h-4 w-4 text-rose-500" />
                Cancel Order
              </Button>
            )}
          </div>

          <div className="grid gap-6 lg:grid-cols-3">
            <div className="lg:col-span-2 space-y-6">
              {/* Dynamic Queue & Waiting Time Card */}
              {order.queueInfo && ['PLACED', 'RECEIVED', 'PREPARING'].includes(order.status) && (
                <Card className="p-5 bg-slate-900 text-white">
                  <div className="grid gap-4 sm:grid-cols-3">
                    <div>
                      <p className="text-xs text-slate-400">Order Token</p>
                      <p className="font-mono text-2xl font-extrabold text-brand-400">
                        {order.token?.tokenCode}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-400">Orders Ahead</p>
                      <p className="text-2xl font-extrabold">
                        {order.queueInfo.ordersAhead}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-400 flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5 text-brand-400" />
                        Estimated Wait
                      </p>
                      <p className="text-2xl font-extrabold text-emerald-400">
                        ~{order.queueInfo.estimatedWaitMinutes} min
                      </p>
                      {order.queueInfo.estimatedReadyAt && (
                        <p className="text-[11px] text-slate-300">
                          Est. Ready: ~{formatTime(order.queueInfo.estimatedReadyAt)}
                        </p>
                      )}
                    </div>
                  </div>
                  <p className="mt-3 text-[11px] text-slate-400">
                    Estimate calculated dynamically from {order.queueInfo.ordersAhead} queued
                    order(s) × ~{order.queueInfo.avgPrepMinutes} min kitchen pace.
                  </p>
                </Card>
              )}

              <Card className="p-5 sm:p-6">
                <h2 className="text-base font-bold text-slate-900 mb-5">
                  Live Order Timeline
                </h2>
                <StatusTimeline status={order.status} />
              </Card>

              <Card className="p-5">
                <h2 className="text-base font-bold text-slate-900 mb-3">Ordered Items</h2>
                <div className="space-y-2 text-sm">
                  {order.items.map((item) => (
                    <div key={item.id} className="flex justify-between">
                      <span className="text-slate-700">
                        {item.quantity} × {item.itemName}
                      </span>
                      <span className="font-semibold text-slate-900">
                        {formatCurrency(item.totalPrice)}
                      </span>
                    </div>
                  ))}
                  {(order.discountAmount ?? 0) > 0 && (
                    <div className="flex justify-between text-emerald-700 font-semibold">
                      <span>First-Order Discount ({order.promoCodeApplied || 'FIRST20'})</span>
                      <span>-{formatCurrency(order.discountAmount!)}</span>
                    </div>
                  )}
                  {(order.taxAmount ?? 0) > 0 && (
                    <>
                      <div className="flex justify-between text-slate-500 text-xs pt-1">
                        <span>CGST (2.5%)</span>
                        <span>{formatCurrency(order.cgstAmount ?? order.taxAmount / 2)}</span>
                      </div>
                      <div className="flex justify-between text-slate-500 text-xs">
                        <span>SGST (2.5%)</span>
                        <span>{formatCurrency(order.sgstAmount ?? order.taxAmount / 2)}</span>
                      </div>
                    </>
                  )}
                  <div className="border-t border-slate-100 pt-2 flex justify-between font-bold text-slate-900">
                    <span>Total Paid ({order.payment?.method})</span>
                    <span>{formatCurrency(order.totalAmount)}</span>
                  </div>
                  {(order.cashbackAmount ?? 0) > 0 && (
                    <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-1.5 flex justify-between text-xs font-bold text-amber-900">
                      <span>First-Order Cashback Reward</span>
                      <span>+{formatCurrency(order.cashbackAmount!)}</span>
                    </div>
                  )}
                </div>
              </Card>

              {order.status === 'COLLECTED' && !order.review && (
                <Card className="p-5 space-y-3">
                  <h2 className="text-base font-bold text-slate-900">
                    How was your order?
                  </h2>
                  <div className="flex items-center gap-1.5">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type="button"
                        onClick={() => setRating(star)}
                        className="p-1"
                        aria-label={`Rate ${star} stars`}
                      >
                        <Star
                          className={`h-6 w-6 ${
                            star <= rating
                              ? 'fill-amber-400 text-amber-400'
                              : 'text-slate-300'
                          }`}
                        />
                      </button>
                    ))}
                  </div>
                  <input
                    type="text"
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    placeholder="Share feedback on food quality or pickup speed..."
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                  />
                  <Button
                    size="sm"
                    loading={reviewMutation.isPending}
                    onClick={() => void reviewMutation.mutate()}
                  >
                    Submit Feedback
                  </Button>
                </Card>
              )}
            </div>

            <div className="space-y-6">
              {order.token && (
                <QRCodeCard
                  tokenCode={order.token.tokenCode}
                  qrSignature={order.token.qrSignature}
                  orderNumber={order.orderNumber}
                  counterName={order.counter?.name}
                  pickupLabel={order.pickupSlot?.label}
                  isCollected={order.token.isCollected}
                />
              )}
              {order.earnedGiftCard && (
                <GiftScratchCardWidget
                  card={order.earnedGiftCard}
                  onScratched={() => void queryClient.invalidateQueries({ queryKey: ['order', id] })}
                />
              )}
            </div>
          </div>
        </div>
      )}
    </MainLayout>
  );
}
