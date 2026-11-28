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

export type WasteReason =
  | 'OVERPRODUCTION'
  | 'DAMAGED'
  | 'EXPIRED'
  | 'CUSTOMER_CANCELLATION';

export interface ApiResponse<T = unknown> {
  success: boolean;
  message: string;
  data: T;
  meta?: {
    page?: number;
    limit?: number;
    total?: number;
    totalPages?: number;
  };
}

export interface AuthUserDTO {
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

export interface DemandForecastItem {
  menuItemId: string;
  menuItemName: string;
  categoryName: string;
  expectedQuantity: number;
  recommendedPrepQuantity: number;
  confidence: 'LOW' | 'MEDIUM' | 'HIGH';
  historicalSamples: number;
}

export interface DemandForecastResult {
  canteenId: string;
  targetDate: string;
  mealWindow: 'BREAKFAST' | 'LUNCH' | 'SNACKS' | 'ALL_DAY';
  expectedTotalOrders: number;
  dataSufficient: boolean;
  source: 'python-fastapi' | 'node-statistical-fallback';
  disclaimer: string;
  items: DemandForecastItem[];
}
