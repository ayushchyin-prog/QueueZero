export type RoleName = 'STUDENT' | 'STAFF' | 'MANAGER' | 'ADMIN';

export type OrderStatus =
  | 'PLACED'
  | 'RECEIVED'
  | 'PREPARING'
  | 'READY'
  | 'COLLECTED'
  | 'CANCELLED';

export type PaymentMethod = 'MOCK_PAYMENT' | 'CASH' | 'UPI';
export type PaymentStatus =
  | 'PENDING'
  | 'PENDING_VERIFICATION'
  | 'SUCCESS'
  | 'FAILED'
  | 'REFUNDED';

export interface User {
  id: string;
  email: string;
  name: string;
  phone?: string | null;
  role: RoleName;
  studentProfile?: {
    rollNumber: string;
    department: string;
    year: number;
  } | null;
  staffProfile?: {
    employeeCode: string;
    designation: string;
    canteenId: string;
    canteenName?: string;
  } | null;
}

export interface Canteen {
  id: string;
  name: string;
  code: string;
  location: string;
  description?: string | null;
  openingTime: string;
  closingTime: string;
  acceptsCash: boolean;
  counters?: Array<{ id: string; name: string; code: string }>;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  sortOrder: number;
}

export interface MenuItem {
  id: string;
  canteenId: string;
  name: string;
  slug: string;
  description: string;
  price: number;
  imageUrl?: string | null;
  prepTimeMins: number;
  isVeg: boolean;
  isAvailable: boolean;
  ratingAvg: number;
  ratingCount: number;
  tags: string[];
  category: Category;
}

export interface GiftScratchCard {
  id: string;
  code: string;
  rewardType: 'DISCOUNT' | 'CASHBACK';
  rewardValue: number;
  minOrderAmount: number;
  isScratched: boolean;
  isRedeemed: boolean;
  expiresAt: string;
  createdAt: string;
}

export interface CartSummary {
  id?: string;
  canteenId?: string;
  canteen?: Canteen;
  items: Array<{
    id: string;
    menuItemId: string;
    name: string;
    imageUrl?: string | null;
    isVeg: boolean;
    prepTimeMins: number;
    unitPrice: number;
    quantity: number;
    lineTotal: number;
    isAvailable: boolean;
  }>;
  subtotal: number;
  isFirstOrder?: boolean;
  discountAmount?: number;
  cashbackAmount?: number;
  promoCodeApplied?: string | null;
  availableGiftCards?: GiftScratchCard[];
  appliedGiftCard?: GiftScratchCard | null;
  giftCodeError?: string | null;
  cgstAmount?: number;
  sgstAmount?: number;
  taxAmount: number;
  totalAmount: number;
}

export interface PickupSlot {
  id: string;
  canteenId: string;
  label: string;
  startTime: string;
  endTime: string;
  maxCapacity: number;
  bookedCount: number;
  availableCount: number;
  isFull: boolean;
}

export interface QueueInfo {
  ordersAhead: number;
  queuePosition: number;
  avgPrepMinutes: number;
  estimatedWaitMinutes: number;
  estimatedReadyAt: string | null;
  isEstimate: boolean;
}

export interface Order {
  id: string;
  orderNumber: string;
  userId: string;
  canteenId: string;
  status: OrderStatus;
  subtotal: number;
  discountAmount?: number;
  cashbackAmount?: number;
  promoCodeApplied?: string | null;
  cgstAmount?: number;
  sgstAmount?: number;
  taxAmount: number;
  totalAmount: number;
  specialInstructions?: string | null;
  estimatedReadyAt?: string | null;
  createdAt: string;
  updatedAt: string;
  canteen?: { id: string; name: string; location: string };
  counter?: { id: string; name: string; code: string } | null;
  pickupSlot?: { id: string; label: string; startTime: string; endTime: string } | null;
  items: Array<{
    id: string;
    menuItemId: string;
    itemName: string;
    unitPrice: number;
    quantity: number;
    totalPrice: number;
  }>;
  payment?: {
    id: string;
    method: PaymentMethod;
    status: PaymentStatus;
    amount: number;
    provider?: string | null;
    providerOrderId?: string | null;
    providerPaymentId?: string | null;
    utrNumber?: string | null;
    upiSubmittedAt?: string | null;
    failureReason?: string | null;
  } | null;
  token?: {
    id: string;
    tokenCode: string;
    qrSignature: string;
    expiresAt: string;
    isCollected: boolean;
    collectedAt?: string | null;
  } | null;
  qrDataUrl?: string | null;
  queueInfo?: QueueInfo;
  review?: { id: string; rating: number; comment?: string | null } | null;
  earnedGiftCard?: GiftScratchCard | null;
  statusHistory?: Array<{
    id: string;
    fromStatus?: OrderStatus | null;
    toStatus: OrderStatus;
    note?: string | null;
    createdAt: string;
  }>;
  user?: {
    id: string;
    name: string;
    studentProfile?: { rollNumber: string } | null;
  };
}

export interface NowServingSnapshot {
  canteenId: string;
  canteenName: string;
  currentServing: {
    orderId: string;
    orderNumber: string;
    tokenCode: string;
    counterName: string;
    readyAt: string;
  } | null;
  readyTokens: Array<{
    orderId: string;
    tokenCode: string;
    counterName: string;
    readyAt: string;
  }>;
  preparingTokens: Array<{
    orderId: string;
    tokenCode: string;
    estimatedReadyAt?: string | null;
  }>;
}

export interface AppNotification {
  id: string;
  type: string;
  title: string;
  message: string;
  isRead: boolean;
  createdAt: string;
}

export interface InventoryItem {
  id: string;
  canteenId: string;
  name: string;
  sku: string;
  currentStock: number;
  minStock: number;
  unit: string;
  status: 'HEALTHY' | 'LOW' | 'OUT_OF_STOCK';
  isLowStock: boolean;
  updatedAt: string;
  linkedMenus?: Array<{ id: string; name: string; isAvailable: boolean }>;
  transactions?: Array<{
    id: string;
    type: string;
    quantityDelta: number;
    previousStock: number;
    newStock: number;
    reason?: string | null;
    createdAt: string;
    createdBy?: { name: string } | null;
  }>;
}
