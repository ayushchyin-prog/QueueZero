import React, { createContext, useContext, useEffect, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import { useQueryClient } from '@tanstack/react-query';
import { getAccessToken } from '../api/client';
import { useAuth } from './AuthContext';
import { useToast } from './ToastContext';

const SocketContext = createContext<{ socket: Socket | null; connected: boolean }>({
  socket: null,
  connected: false,
});

export function SocketProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const [socket, setSocket] = useState<Socket | null>(null);
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    if (!user) {
      setSocket((prev) => {
        prev?.disconnect();
        return null;
      });
      setConnected(false);
      return;
    }

    const explicitSocketUrl = import.meta.env.VITE_SOCKET_URL as string | undefined;
    const isServerlessOrigin =
      !explicitSocketUrl && window.location.hostname.endsWith('.vercel.app');
    if (isServerlessOrigin) {
      setSocket(null);
      setConnected(false);
      return;
    }

    const token = getAccessToken();
    const url = explicitSocketUrl || window.location.origin;
    const s = io(url, { auth: { token }, transports: ['websocket', 'polling'] });

    s.on('connect', () => setConnected(true));
    s.on('disconnect', () => setConnected(false));

    s.on('order:updated', (payload: { orderId: string }) => {
      void queryClient.invalidateQueries({ queryKey: ['orders'] });
      void queryClient.invalidateQueries({ queryKey: ['order', payload.orderId] });
      void queryClient.invalidateQueries({ queryKey: ['staff-orders'] });
      void queryClient.invalidateQueries({ queryKey: ['kitchen-queue'] });
      void queryClient.invalidateQueries({ queryKey: ['analytics'] });
    });

    s.on('order:ready', (payload: { tokenCode?: string; counterName?: string }) => {
      if (user.role === 'STUDENT') {
        showToast(
          `Order ${payload.tokenCode ?? ''} is Ready!`,
          'success',
          `Please collect it at ${payload.counterName ?? 'Counter 1'}.`
        );
      }
    });

    s.on('menu:availability_updated', () => {
      void queryClient.invalidateQueries({ queryKey: ['menu'] });
    });

    s.on('inventory:updated', () => {
      void queryClient.invalidateQueries({ queryKey: ['inventory'] });
    });

    s.on('notification:new', () => {
      void queryClient.invalidateQueries({ queryKey: ['notifications'] });
    });

    setSocket(s);

    return () => {
      s.disconnect();
      setConnected(false);
    };
  }, [user, queryClient, showToast]);

  return (
    <SocketContext.Provider value={{ socket, connected }}>
      {children}
    </SocketContext.Provider>
  );
}

export function useSocket() {
  return useContext(SocketContext);
}
