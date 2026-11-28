import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, CheckCheck } from 'lucide-react';
import { apiClient } from '../api/client';
import { AppNotification } from '../types';
import { formatDateTime } from '../utils/format';
import { MainLayout } from '../layouts/MainLayout';
import { Card, EmptyState, LoadingSkeleton } from '../components/ui/Primitives';
import { Button } from '../components/ui/Button';

export function NotificationsPage() {
  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery<{
    notifications: AppNotification[];
    unreadCount: number;
  }>({
    queryKey: ['notifications'],
    queryFn: async () => (await apiClient.get('/notifications')).data.data,
  });

  const markReadMutation = useMutation({
    mutationFn: async (id: string) => apiClient.patch(`/notifications/${id}/read`),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['notifications'] }),
  });

  const notifications = data?.notifications ?? [];

  return (
    <MainLayout>
      <div className="mx-auto max-w-3xl space-y-5">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-extrabold text-slate-900">Notifications</h1>
            <p className="text-sm text-slate-500">
              Real-time order updates and counter alerts
            </p>
          </div>
          {notifications.some((n) => !n.isRead) && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => void markReadMutation.mutate('all')}
            >
              <CheckCheck className="h-4 w-4" />
              Mark All Read
            </Button>
          )}
        </div>

        {isLoading && <LoadingSkeleton rows={4} />}
        {!isLoading && notifications.length === 0 && (
          <EmptyState
            title="No notifications yet"
            description="When you place an order, real-time kitchen updates will appear here."
          />
        )}
        <div className="space-y-3">
          {notifications.map((n) => (
            <Card
              key={n.id}
              className={`p-4 flex items-start justify-between gap-3 ${
                !n.isRead ? 'border-brand-300 bg-brand-50/40' : ''
              }`}
            >
              <div className="flex items-start gap-3">
                <span className="rounded-xl bg-brand-100 p-2 text-brand-700 mt-0.5">
                  <Bell className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-sm font-bold text-slate-900">{n.title}</p>
                  <p className="text-xs text-slate-600 mt-0.5">{n.message}</p>
                  <p className="text-[11px] text-slate-400 mt-1">{formatDateTime(n.createdAt)}</p>
                </div>
              </div>
              {!n.isRead && (
                <button
                  type="button"
                  onClick={() => void markReadMutation.mutate(n.id)}
                  className="text-xs font-semibold text-brand-600 hover:underline shrink-0"
                >
                  Mark read
                </button>
              )}
            </Card>
          ))}
        </div>
      </div>
    </MainLayout>
  );
}
