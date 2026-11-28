import { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  ShieldCheck,
  Smartphone,
  Wallet,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { apiClient, getErrorMessage } from '../api/client';
import { useCart } from '../context/CartContext';
import { useToast } from '../context/ToastContext';
import { PaymentMethod, PickupSlot } from '../types';
import { formatCurrency } from '../utils/format';
import { MainLayout } from '../layouts/MainLayout';
import { Badge, Card, EmptyState, LoadingSkeleton } from '../components/ui/Primitives';
import { Button } from '../components/ui/Button';
import { Order } from '../types';
import { buildUpiPaymentUri, findRecoverableUpiOrder } from '../utils/payment';

const UPI_ID = '8709227563-6@ybl';

export function CheckoutPage() {
  const { cart, giftCode, setGiftCode, refreshCart } = useCart();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();

  const [selectedSlotId, setSelectedSlotId] = useState<string>('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('MOCK_PAYMENT');
  const [notes, setNotes] = useState('');
  const [placing, setPlacing] = useState(false);

  // UPI QR scan state: shown after order is placed with UPI method
  const [upiStep, setUpiStep] = useState<{
    orderId: string;
    orderNumber: string;
    tokenCode: string;
    amount: number;
  } | null>(null);
  const [utrNumber, setUtrNumber] = useState('');
  const [upiSubmitting, setUpiSubmitting] = useState(false);

  // Payment simulation modal state (for MOCK_PAYMENT)
  const [simStep, setSimStep] = useState<{
    orderId: string;
    orderNumber: string;
    tokenCode: string;
    providerOrderId: string;
    amount: number;
    demoCreds?: { providerPaymentId: string; providerSignature: string };
  } | null>(null);

  const paymentOrderId = location.hash.startsWith('#payment=')
    ? location.hash.slice('#payment='.length)
    : null;
  const isPaymentHash = location.hash === '#payment' || Boolean(paymentOrderId);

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

  const {
    data: paymentOrder,
    isLoading: paymentOrderLoading,
    isError: paymentOrderError,
  } = useQuery<Order | null>({
    queryKey: ['checkout-payment-order', paymentOrderId ?? 'latest-upi'],
    queryFn: async () => {
      if (paymentOrderId) {
        return (await apiClient.get(`/orders/${encodeURIComponent(paymentOrderId)}`)).data
          .data as Order;
      }

      const response = await apiClient.get('/orders/my-orders', { params: { limit: 50 } });
      return findRecoverableUpiOrder(response.data.data as Order[]);
    },
    enabled: isPaymentHash && !upiStep && !simStep,
  });

  useEffect(() => {
    if (isPaymentHash && paymentOrder) {
      if (upiStep?.orderId === paymentOrder.id) {
        if (!paymentOrderId) {
          navigate(`/checkout#payment=${encodeURIComponent(paymentOrder.id)}`, { replace: true });
        }
        return;
      }

      if (paymentOrder.payment?.method !== 'UPI' || paymentOrder.status === 'CANCELLED') {
        showToast('No pending UPI payment was found for this order.', 'error');
        navigate('/orders', { replace: true });
        return;
      }
      if (paymentOrder.payment.status === 'SUCCESS') {
        navigate(`/orders/${paymentOrder.id}/track`, { replace: true });
        return;
      }

      setUpiStep({
        orderId: paymentOrder.id,
        orderNumber: paymentOrder.orderNumber,
        tokenCode: paymentOrder.token?.tokenCode ?? '',
        amount: paymentOrder.totalAmount,
      });
      setUtrNumber(paymentOrder.payment.utrNumber ?? '');
      if (!paymentOrderId) {
        navigate(`/checkout#payment=${encodeURIComponent(paymentOrder.id)}`, { replace: true });
      }
      return;
    }

    if (!isPaymentHash && (upiStep || simStep)) {
      setUpiStep(null);
      setSimStep(null);
    }
  }, [isPaymentHash, navigate, paymentOrder, paymentOrderId, showToast, simStep, upiStep]);

  useEffect(() => {
    if (selectedSlotId && slots.some((slot) => slot.id === selectedSlotId && !slot.isFull)) {
      return;
    }

    setSelectedSlotId(slots.find((slot) => !slot.isFull)?.id ?? '');
  }, [selectedSlotId, slots]);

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

      if (paymentMethod === 'UPI') {
        // Show UPI QR code for the customer to scan and pay
        setUpiStep({
          orderId: createdOrder.id,
          orderNumber: createdOrder.orderNumber,
          tokenCode: createdOrder.token?.tokenCode ?? '',
          amount: createdOrder.totalAmount,
        });
        navigate(`/checkout#payment=${encodeURIComponent(createdOrder.id)}`);
        return;
      }

      // MOCK_PAYMENT: Initialize payment gateway simulation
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
      navigate('/checkout#payment');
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

  const handleUpiSubmit = async () => {
    if (!upiStep) return;
    setUpiSubmitting(true);
    try {
      await apiClient.post('/payments/upi/submit', {
        orderId: upiStep.orderId,
        utrNumber: utrNumber.trim() || undefined,
      });

      await refreshCart();
      await queryClient.invalidateQueries({ queryKey: ['orders'] });
      showToast(
        `Payment submitted! Token ${upiStep.tokenCode} will activate once verified.`,
        'success'
      );
      const targetId = upiStep.orderId;
      setUpiStep(null);
      navigate(`/orders/${targetId}/track`);
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to submit UPI payment.'), 'error');
    } finally {
      setUpiSubmitting(false);
    }
  };

  const handleCopyUpiId = () => {
    navigator.clipboard.writeText(UPI_ID).then(
      () => showToast('UPI ID copied to clipboard!', 'success'),
      () => showToast('Could not copy. Please copy manually.', 'error')
    );
  };

  if (cart.items.length === 0 && !simStep && !upiStep && !isPaymentHash) {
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

        {/* ───── UPI QR Code Scan & Pay Step ───── */}
        {isPaymentHash && !upiStep && !simStep ? (
          <Card className="p-6 sm:p-8 max-w-lg mx-auto space-y-4">
            <h2 className="text-lg font-bold text-slate-900">
              {paymentOrderLoading
                ? 'Restoring your payment...'
                : paymentOrderError
                ? 'Could not load this payment'
                : paymentOrder
                ? 'Restoring your payment...'
                : 'No pending UPI payment found'}
            </h2>
            <p className="text-sm text-slate-600">
              {paymentOrderLoading || paymentOrder
                ? 'Please wait while we load your order details.'
                : 'Your order may already be paid, cancelled, or unavailable. Check your orders for its latest status.'}
            </p>
            {!paymentOrderLoading && !paymentOrder && (
              <Button onClick={() => navigate('/orders')}>View Orders</Button>
            )}
          </Card>
        ) : upiStep ? (
          <Card className="p-6 sm:p-8 max-w-lg mx-auto space-y-5 border-2 border-brand-200">
            <div className="text-center space-y-1">
              <Badge variant="brand">Pay via UPI / Scan &amp; Pay</Badge>
              <h2 className="mt-2 text-xl font-extrabold text-slate-900">
                Complete Payment for {upiStep.orderNumber}
              </h2>
            </div>

            {/* Amount */}
            <div className="rounded-xl bg-brand-50 border border-brand-200 px-4 py-3 text-center">
              <p className="text-xs font-semibold text-brand-700 uppercase tracking-wide">
                Total Payable Amount
              </p>
              <p className="text-3xl font-extrabold text-slate-900 mt-0.5">
                {formatCurrency(upiStep.amount)}
              </p>
            </div>

            {/* Instruction */}
            <p className="text-xs text-slate-600 bg-slate-50 rounded-xl p-3 border border-slate-200 text-center leading-relaxed">
              Scan this order-specific QR code using PhonePe, Google Pay, Paytm, or any
              supported UPI application to pay the amount shown.
            </p>

            {/* Order-specific UPI payment QR */}
            <div className="flex justify-center">
              <div className="rounded-2xl border-2 border-slate-200 bg-white p-3 shadow-sm inline-block">
                <QRCodeSVG
                  value={buildUpiPaymentUri({
                    payeeAddress: UPI_ID,
                    payeeName: 'Ayush Raj',
                    amount: upiStep.amount,
                    orderId: upiStep.orderId,
                    orderNumber: upiStep.orderNumber,
                  })}
                  size={224}
                  level="M"
                  title={`UPI payment QR for order ${upiStep.orderNumber}`}
                />
              </div>
            </div>

            {/* UPI ID + Copy */}
            <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 flex items-center justify-between gap-3">
              <div>
                <p className="text-[11px] text-slate-500 font-medium">UPI ID</p>
                <p className="text-sm font-bold text-slate-900 select-all">{UPI_ID}</p>
              </div>
              <button
                type="button"
                onClick={handleCopyUpiId}
                className="inline-flex items-center gap-1.5 rounded-lg border border-brand-300 bg-brand-50 px-3 py-1.5 text-xs font-semibold text-brand-700 hover:bg-brand-100 transition-colors shrink-0"
              >
                <Copy className="h-3.5 w-3.5" />
                Copy UPI ID
              </button>
            </div>

            {/* Optional UTR */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                UPI Transaction Reference / UTR Number{' '}
                <span className="font-normal text-slate-400">(optional)</span>
              </label>
              <input
                type="text"
                value={utrNumber}
                onChange={(e) => setUtrNumber(e.target.value)}
                placeholder="e.g., 123456789012"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-brand-600 focus:outline-none"
              />
              <p className="mt-1 text-[11px] text-slate-400">
                Providing the UTR helps our team verify your payment faster.
              </p>
            </div>

            {/* Note about verification */}
            <p className="text-xs text-amber-700 bg-amber-50 rounded-xl px-3 py-2.5 border border-amber-200 leading-relaxed">
              <strong>Note:</strong> Clicking the button below marks your payment
              as <em>pending verification</em>. Your order token will be
              activated once our team confirms the payment — usually within a
              few minutes.
            </p>

            <Button
              className="w-full"
              size="lg"
              loading={upiSubmitting}
              onClick={() => void handleUpiSubmit()}
            >
              <CheckCircle2 className="h-4 w-4" />
              I Have Completed Payment
            </Button>

            <button
              type="button"
              className="w-full text-xs text-slate-400 hover:text-slate-600 transition-colors"
              onClick={() => {
                setUpiStep(null);
                navigate('/cart');
              }}
            >
              Cancel and return to cart
            </button>
          </Card>
        ) : simStep ? (
          /* ───── Mock Payment Simulation Step ───── */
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
          /* ───── Main Checkout Form ───── */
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
                <p className="text-xs text-slate-500">
                  Your earliest available time is selected automatically. You can choose another slot below.
                </p>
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
                      label: 'Pay via UPI / Scan & Pay',
                      sub: 'Scan PhonePe QR code — works with Google Pay, Paytm & all UPI apps',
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

            {/* Order Total */}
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
                <div className="flex justify-between text-slate-500 text-xs">
                  <span>CGST (2.5%)</span>
                  <span>{formatCurrency(cart.cgstAmount ?? cart.taxAmount / 2)}</span>
                </div>
                <div className="flex justify-between text-slate-500 text-xs">
                  <span>SGST (2.5%)</span>
                  <span>{formatCurrency(cart.sgstAmount ?? cart.taxAmount / 2)}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Total GST (5%)</span>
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
                disabled={slotsLoading || (slots.length > 0 && !selectedSlotId)}
                onClick={() => void handlePlaceOrder()}
              >
                {paymentMethod === 'CASH'
                  ? 'Confirm Order & Get Token'
                  : paymentMethod === 'UPI'
                  ? 'Place Order & Scan QR to Pay'
                  : 'Place Order & Pay'}
              </Button>
            </Card>
          </div>
        )}
      </div>
    </MainLayout>
  );
}
