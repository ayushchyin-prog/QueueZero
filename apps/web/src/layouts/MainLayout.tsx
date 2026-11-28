import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { Navbar } from '../components/layout/Navbar';
import { MobileBottomNav } from '../components/layout/MobileBottomNav';
import { OfflineBanner } from '../components/pwa/OfflineBanner';

export function MainLayout({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();

  const { data: notifData } = useQuery({
    queryKey: ['notifications'],
    queryFn: async () => (await apiClient.get('/notifications')).data.data,
    enabled: Boolean(user),
    staleTime: 15000,
  });

  const unreadCount = notifData?.unreadCount ?? 0;

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <OfflineBanner />
      <Navbar unreadCount={unreadCount} />
      <main className="flex-1 mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 pb-24 md:pb-10">
        {children}
      </main>
      {user?.role === 'STUDENT' && <MobileBottomNav />}
    </div>
  );
}
