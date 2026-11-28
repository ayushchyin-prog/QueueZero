import { OrderStatus, RoleName } from '@smart-canteen/types';

export const ALLOWED_ORDER_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  PLACED: ['RECEIVED', 'CANCELLED'],
  RECEIVED: ['PREPARING', 'CANCELLED'],
  PREPARING: ['READY', 'CANCELLED'],
  READY: ['COLLECTED', 'CANCELLED'],
  COLLECTED: [],
  CANCELLED: [],
};

export function canTransitionOrderStatus(
  from: OrderStatus,
  to: OrderStatus
): boolean {
  return ALLOWED_ORDER_TRANSITIONS[from]?.includes(to) ?? false;
}

export const ROLE_HIERARCHY: Record<RoleName, number> = {
  STUDENT: 1,
  STAFF: 2,
  MANAGER: 3,
  ADMIN: 4,
};

export function hasMinimumRole(userRole: RoleName, requiredRole: RoleName): boolean {
  return ROLE_HIERARCHY[userRole] >= ROLE_HIERARCHY[requiredRole];
}

export const SOCKET_EVENTS = {
  ORDER_CREATED: 'order:created',
  ORDER_UPDATED: 'order:updated',
  ORDER_READY: 'order:ready',
  ORDER_COLLECTED: 'order:collected',
  ORDER_CANCELLED: 'order:cancelled',
  NOW_SERVING_UPDATED: 'now_serving:updated',
  MENU_AVAILABILITY_UPDATED: 'menu:availability_updated',
  INVENTORY_UPDATED: 'inventory:updated',
  NOTIFICATION_NEW: 'notification:new',
} as const;

export const ORDER_TIMELINE_STEPS: Array<{
  key: OrderStatus;
  label: string;
  description: string;
}> = [
  { key: 'PLACED', label: 'Order Placed', description: 'Submitted to canteen' },
  { key: 'RECEIVED', label: 'Received', description: 'Confirmed in kitchen queue' },
  { key: 'PREPARING', label: 'Preparing', description: 'Chef is preparing your meal' },
  { key: 'READY', label: 'Ready', description: 'Ready for pickup at counter' },
  { key: 'COLLECTED', label: 'Collected', description: 'Picked up with QR token' },
];

export function formatCurrency(amount: number): string {
  const rounded = Math.round(amount * 100) / 100;
  return `₹${rounded.toLocaleString('en-IN', {
    minimumFractionDigits: rounded % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

export interface GiftRewardInput {
  code: string;
  rewardType: 'DISCOUNT' | 'CASHBACK';
  rewardValue: number;
}

export function splitGstAmounts(taxAmount: number) {
  const round2 = (n: number) => Math.round(n * 100) / 100;
  const totalGst = round2(Math.max(0, taxAmount));
  const cgstAmount = round2(totalGst / 2);
  const sgstAmount = round2(totalGst - cgstAmount);
  return { cgstAmount, sgstAmount, taxAmount: totalGst };
}

export function calculateOrderPricing(
  subtotal: number,
  isFirstOrder: boolean,
  giftReward?: GiftRewardInput | null
) {
  const round2 = (n: number) => Math.round(n * 100) / 100;
  const cleanSubtotal = round2(Math.max(0, subtotal));

  let discountAmount = 0;
  let cashbackAmount = 0;
  let promoCodeApplied: string | null = null;

  if (isFirstOrder && cleanSubtotal > 0) {
    discountAmount = round2(Math.min(40, cleanSubtotal * 0.2));
    cashbackAmount = round2(Math.min(25, cleanSubtotal * 0.1));
    promoCodeApplied = 'FIRST20';
  } else if (!isFirstOrder && giftReward && cleanSubtotal > 0) {
    promoCodeApplied = giftReward.code;
    if (giftReward.rewardType === 'DISCOUNT') {
      discountAmount = round2(Math.min(cleanSubtotal, giftReward.rewardValue));
    } else {
      cashbackAmount = round2(giftReward.rewardValue);
    }
  }

  const discountedSubtotal = round2(Math.max(0, cleanSubtotal - discountAmount));
  const cgstAmount = round2(discountedSubtotal * 0.025);
  const sgstAmount = round2(discountedSubtotal * 0.025);
  const taxAmount = round2(cgstAmount + sgstAmount);
  const totalAmount = round2(discountedSubtotal + taxAmount);

  return {
    subtotal: cleanSubtotal,
    isFirstOrder,
    discountAmount,
    cashbackAmount,
    promoCodeApplied,
    cgstAmount,
    sgstAmount,
    taxAmount,
    totalAmount,
  };
}
