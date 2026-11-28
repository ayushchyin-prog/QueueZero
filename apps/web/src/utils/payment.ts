interface UpiPaymentDetails {
  payeeAddress: string;
  payeeName: string;
  amount: number;
  orderId: string;
  orderNumber: string;
}

export function findRecoverableUpiOrder<T extends {
  status: string;
  payment?: { method: string; status: string } | null;
}>(orders: T[]): T | null {
  return (
    orders.find(
      (order) =>
        order.status !== 'CANCELLED' &&
        order.payment?.method === 'UPI' &&
        order.payment.status !== 'SUCCESS'
    ) ?? null
  );
}

export function buildUpiPaymentUri({
  payeeAddress,
  payeeName,
  amount,
  orderId,
  orderNumber,
}: UpiPaymentDetails): string {
  const params = new URLSearchParams({
    pa: payeeAddress,
    pn: payeeName,
    am: amount.toFixed(2),
    cu: 'INR',
    tr: orderId,
    tn: `Order ${orderNumber}`,
  });

  return `upi://pay?${params.toString()}`;
}
