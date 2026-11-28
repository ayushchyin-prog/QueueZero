import { OrderStatus } from '../types';

export function formatCurrency(amount: number): string {
  const rounded = Math.round(amount * 100) / 100;
  return `₹${rounded.toLocaleString('en-IN', {
    minimumFractionDigits: rounded % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatTime(isoOrDate: string | Date): string {
  const d = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  return d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
}

export function formatDateTime(isoOrDate: string | Date): string {
  const d = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  return d.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const ORDER_STATUS_META: Record<
  OrderStatus,
  { label: string; variant: 'neutral' | 'info' | 'warning' | 'success' | 'danger' }
> = {
  PLACED: { label: 'Awaiting Payment', variant: 'neutral' },
  RECEIVED: { label: 'Received', variant: 'info' },
  PREPARING: { label: 'Preparing', variant: 'warning' },
  READY: { label: 'Ready', variant: 'success' },
  COLLECTED: { label: 'Collected', variant: 'success' },
  CANCELLED: { label: 'Cancelled', variant: 'danger' },
};
