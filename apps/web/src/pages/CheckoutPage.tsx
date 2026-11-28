import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  Clock,
  CreditCard,
  ShieldCheck,
  Smartphone,
  Wallet,
} from 'lucide-react';
import { apiClient, getErrorMessage } from '../api/client';
import { useCart } from '../context/CartContext';
import { useToast } from '../context/ToastContext';
import { PaymentMethod, PickupSlot } from '../types';
import { formatCurrency } from '../utils/format';
import { MainLayout } from '../layouts/MainLayout';
import { Badge, Card, EmptyState, LoadingSkeleton } from '../components/ui/Primitives';
import { Button } from '../components/ui/Button';

export function CheckoutPage() {
  const { cart, giftCode, setGiftCode, refreshCart } = useCart();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [selectedSlotId, setSelectedSlotId] = useState<string>('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('MOCK_PAYMENT');
  const [notes, setNotes] = useState('');
  const [placing, setPlacing] = useState(false);

  // Payment simulation modal state
  const [simStep, setSimStep] = useState<{
    orderId: string;
    orderNumber: string;
    tokenCode: string;
    providerOrderId: string;
    amount: number;
    demoCreds?: { providerPaymentId: string; providerSignature: string };
  } | null>(null);

  const idempotencyKey = useMemo(
    () => `idem_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`,
    []
  );

  const { data: slots = [], isLoading: slotsLoading } = useQuery<PickupSlot[]>({
    queryKey: ['pickup-slots', cart.canteenId],
    queryFn: async () =>
      (
        await apiClient.get('/menu/slots/available', {
          params: cart.canteenId ? { canteenId: cart.canteenId } : undefined,
        })
      ).data.data,
    enabled: Boolean(cart.canteenId),
  });

  const handlePlaceOrder = async () => {
    if (!cart.canteenId || cart.items.length === 0) return;
    if (slots.length > 0 && !selectedSlotId) {
      showToast('Please select a pickup time slot.', 'error');
      return;
    }

    setPlacing(true);
    try {
      const orderRes = await apiClient.post('/orders', {
        canteenId: cart.canteenId,
        pickupSlotId: selectedSlotId || null,
        paymentMethod,
        specialInstructions: notes.trim() || undefined,
        giftCode: !cart.isFirstOrder && giftCode ? giftCode : undefined,
        idempotencyKey,
      });

      const createdOrder = orderRes.data.data;
      if (giftCode) setGiftCode('');

      if (paymentMethod === 'CASH') {
        await refreshCart();
        await queryClient.invalidateQueries({ queryKey: ['orders'] });
        showToast(
          `Order Confirmed! Token ${createdOrder.token?.tokenCode}`,
          'success'
        );
        navigate(`/orders/${createdOrder.id}/track`);
        return;
      }

      // Initialize payment gateway order (Mock simulation or Razorpay-ready)
      const payRes = await apiClient.post('/payments/create', {
        orderId: createdOrder.id,
      });
      const gw = payRes.data.data;

      setSimStep({
        orderId: createdOrder.id,
        orderNumber: createdOrder.orderNumber,
        tokenCode: createdOrder.token?.tokenCode ?? '',
        providerOrderId: gw.providerOrderId,
        amount: createdOrder.totalAmount,
        demoCreds: gw.demoPaymentCredentials,
      });
    } catch (err) {
      showToast(getErrorMessage(err, 'Unable to place order.'), 'error');
    } finally {
      setPlacing(false);
    }
  };

  const handleVerifyPayment = async (simulateFailure = false) => {
    if (!simStep) return;
    setPlacing(true);
    try {
      await apiClient.post('/payments/verify', {
        orderId: simStep.orderId,
        providerOrderId: simStep.providerOrderId,
        providerPaymentId:
          simStep.demoCreds?.providerPaymentId || `pay_sim_${Date.now()}`,
        providerSignature:
          simStep.demoCreds?.providerSignature || 'invalid_sig',
        simulateFailure,
      });

      await refreshCart();
      await queryClient.invalidateQueries({ queryKey: ['orders'] });
      showToast(
        `Payment Successful! Digital Token ${simStep.tokenCode} Activated`,
        'success'
      );
      const targetId = simStep.orderId;
      setSimStep(null);
      navigate(`/orders/${targetId}/track`);
    } catch (err) {
      showToast(getErrorMessage(err, 'Payment failed.'), 'error');
    } finally {
      setPlacing(false);
    }
  };

  if (cart.items.length === 0 && !simStep) {
    return (
      <MainLayout>
        <EmptyState
          title="No items in checkout"
          description="Add food from the menu before proceeding to checkout."
          action={<Button onClick={() => navigate('/menu')}>Go to Menu</Button>}
        />
      </MainLayout>
    );
  }

  return (
    <MainLayout>
      <div className="mx-auto max-w-4xl space-y-6">
        <h1 className="text-2xl font-extrabold text-slate-900">Checkout</h1>

        {simStep ? (
          <Card className="p-6 sm:p-8 max-w-lg mx-auto space-y-5 border-2 border-brand-200">
            <div className="flex items-center justify-between">
              <div>
                <Badge variant="brand">HACKATHON PAYMENT SIMULATION</Badge>
                <h2 className="mt-2 text-xl font-extrabold text-slate-900">
                  Complete Payment for {simStep.orderNumber}
                </h2>
              </div>
              <p className="text-2xl font-extrabold text-slate-900">
                {formatCurrency(simStep.amount)}
              </p>
            </div>
            <p className="text-xs text-slate-600 bg-slate-50 rounded-xl p-3 border border-slate-200">
              This is a simulated payment gateway for demonstration. Verification uses
              server-side HMAC signatures — never client trust alone. No card details are stored.
            </p>
            <div className="flex flex-col sm:flex-row gap-3">
              <Button
                className="flex-1"
                size="lg"
                loading={placing}
                onClick={() => void handleVerifyPayment(false)}
              >
                <CheckCircle2 className="h-4 w-4" />
                Pay {formatCurrency(simStep.amount)} (Simulate Success)
              </Button>
              <Button
                variant="outline"
                size="lg"
                loading={placing}
                onClick={() => void handleVerifyPayment(true)}
              >
                Simulate Failure
              </Button>
            </div>
          </Card>
        ) : (
          <div className="grid gap-6 lg:grid-cols-3">
            <div className="lg:col-span-2 space-y-6">
              {/* Pickup Slot */}
              <Card className="p-5 space-y-4">
                <div className="flex items-center gap-2">
                  <Clock className="h-5 w-5 text-brand-600" />
                  <h2 className="text-base font-bold text-slate-900">
                    Select Pickup Time Slot
                  </h2>
                </div>
                {slotsLoading ? (
                  <LoadingSkeleton rows={2} />
                ) : (
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    {slots.map((slot) => {
                      const active = selectedSlotId === slot.id;
                      return (
                        <button
                          key={slot.id}
                          type="button"
                          disabled={slot.isFull}
                          onClick={() => setSelectedSlotId(slot.id)}
                          className={`flex items-center justify-between rounded-xl border p-3 text-left transition-colors ${
                            slot.isFull
                              ? 'border-slate-200 bg-slate-100 text-slate-400 cursor-not-allowed'
                              : active
                              ? 'border-brand-600 bg-brand-50 text-brand-900 ring-2 ring-brand-500/20'
                              : 'border-slate-200 bg-white hover:border-slate-300'
                          }`}
                        >
                          <div>
                            <p className="text-sm font-bold">{slot.label}</p>
                            <p className="text-xs text-slate-500">
                              {slot.bookedCount} / {slot.maxCapacity} orders
                            </p>
                          </div>
                          {slot.isFull ? (
                            <Badge variant="danger">FULL</Badge>
                          ) : (
                            <Badge variant="success">{slot.availableCount} left</Badge>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </Card>

              {/* Payment Method */}
              <Card className="p-5 space-y-4">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-5 w-5 text-emerald-600" />
                  <h2 className="text-base font-bold text-slate-900">Payment Method</h2>
                </div>
                <div className="space-y-2.5">
                  {[
                    {
                      id: 'MOCK_PAYMENT' as PaymentMethod,
                      label: 'Mock Payment (Hackathon Simulation)',
                      sub: 'Instant simulated online payment & token activation',
                      icon: CreditCard,
                    },
                    {
                      id: 'CASH' as PaymentMethod,
                      label: 'Cash at Counter',
                      sub: 'Pay in cash when collecting your order at pickup counter',
                      icon: Wallet,
                    },
                    {
                      id: 'UPI' as PaymentMethod,
                      label: 'Razorpay / UPI (Sandbox)',
                      sub: 'UPI-ready payment adapter (simulated in dev mode)',
                      icon: Smartphone,
                    },
                  ].map((opt) => {
                    const Icon = opt.icon;
                    const active = paymentMethod === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setPaymentMethod(opt.id)}
                        className={`w-full flex items-center gap-3.5 rounded-xl border p-3.5 text-left transition-colors ${
                          active
                            ? 'border-brand-600 bg-brand-50/70'
                            : 'border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        <Icon className="h-5 w-5 text-brand-600 shrink-0" />
                        <div className="flex-1">
                          <p className="text-sm font-bold text-slate-900">{opt.label}</p>
                          <p className="text-xs text-slate-500">{opt.sub}</p>
                        </div>
                        <span
                          className={`h-4 w-4 rounded-full border-2 ${
                            active ? 'border-brand-600 bg-brand-600' : 'border-slate-300'
                          }`}
                        />
                      </button>
                    );
                  })}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Cooking Instructions (optional)
                  </label>
                  <input
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="e.g., Less spicy, extra chutney"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-brand-600 focus:outline-none"
                  />
                </div>
              </Card>
            </div>

            <Card className="p-5 h-fit space-y-4">
              <h2 className="text-base font-bold text-slate-900">Order Total</h2>
              <div className="space-y-2 text-xs text-slate-600">
                {cart.items.map((item) => (
                  <div key={item.id} className="flex justify-between">
                    <span>
                      {item.quantity} × {item.name}
                    </span>
                    <span className="font-semibold text-slate-900">
                      {formatCurrency(item.lineTotal)}
                    </span>
                  </div>
                ))}
              </div>
              <div className="border-t border-slate-100 pt-3 space-y-1.5 text-sm">
                <div className="flex justify-between text-slate-600">
                  <span>Subtotal</span>
                  <span>{formatCurrency(cart.subtotal)}</span>
                </div>
                {(cart.discountAmount ?? 0) > 0 && (
                  <div className="flex justify-between text-emerald-700 font-semibold">
                    <span>
                      {cart.isFirstOrder
                        ? 'First-Order Discount'
                        : `Gift Discount (${cart.promoCodeApplied})`}
                    </span>
                    <span>-{formatCurrency(cart.discountAmount!)}</span>
                  </div>
                )}
                <div className="flex justify-between text-slate-600">
                  <span>Taxes (5%)</span>
                  <span>{formatCurrency(cart.taxAmount)}</span>
                </div>
                <div className="flex justify-between text-base font-extrabold text-slate-900 pt-1">
                  <span>Payable</span>
                  <span>{formatCurrency(cart.totalAmount)}</span>
                </div>
                {(cart.cashbackAmount ?? 0) > 0 && (
                  <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-1.5 flex justify-between text-xs font-bold text-amber-900">
                    <span>Cashback Earned</span>
                    <span>+{formatCurrency(cart.cashbackAmount!)}</span>
                  </div>
                )}
              </div>
              <Button
                className="w-full"
                size="lg"
                loading={placing}
                onClick={() => void handlePlaceOrder()}
              >
                {paymentMethod === 'CASH'
                  ? 'Confirm Order & Get Token'
                  : 'Place Order & Pay'}
              </Button>
            </Card>
          </div>
        )}
      </div>
    </MainLayout>
  );
}
