import React from 'react';
import { useLocation } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { Navbar } from '../components/layout/Navbar';
import { MobileBottomNav } from '../components/layout/MobileBottomNav';
import { OfflineBanner } from '../components/pwa/OfflineBanner';
import { BackButton } from '../components/ui/BackButton';

function getFallbackRoute(pathname: string): string {
  if (pathname.startsWith('/checkout')) return '/cart';
  if (pathname.startsWith('/cart')) return '/menu';
  if (pathname.startsWith('/orders/')) return '/orders';
  if (pathname.startsWith('/orders')) return '/dashboard';
  if (pathname.startsWith('/staff/')) return '/staff';
  if (pathname.startsWith('/analytics')) return '/staff';
  return '/';
}

export function MainLayout({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const location = useLocation();
  const showBackButton = location.pathname !== '/';

  const { data: notifData } = useQuery({
    queryKey: ['notifications'],
    queryFn: async () => (await apiClient.get('/notifications')).data.data,
    enabled: Boolean(user),
    refetchInterval: 7000,
    refetchIntervalInBackground: false,
  });

  const unreadCount = notifData?.unreadCount ?? 0;

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <OfflineBanner />
      <Navbar unreadCount={unreadCount} />
      <main className="flex-1 mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 pb-24 md:pb-10">
        {showBackButton && (
          <div className="mb-4">
            <BackButton fallbackTo={getFallbackRoute(location.pathname)} />
          </div>
        )}
        {children}
      </main>
      {user?.role === 'STUDENT' && <MobileBottomNav />}
    </div>
  );
}
