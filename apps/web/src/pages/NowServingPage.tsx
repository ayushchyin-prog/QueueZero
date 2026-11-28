import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { io } from 'socket.io-client';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, Monitor, Volume2 } from 'lucide-react';
import { apiClient } from '../api/client';
import { NowServingSnapshot } from '../types';

export function NowServingPage() {
  const queryClient = useQueryClient();
  const [liveConnected, setLiveConnected] = useState(false);

  const { data: snapshot } = useQuery<NowServingSnapshot>({
    queryKey: ['now-serving'],
    queryFn: async () => (await apiClient.get('/orders/now-serving/live')).data.data,
    refetchInterval: 15000,
  });

  useEffect(() => {
    const url = import.meta.env.VITE_SOCKET_URL || window.location.origin;
    const socket = io(url, {
      auth: { display: 'now_serving' },
      transports: ['websocket', 'polling'],
    });

    socket.on('connect', () => setLiveConnected(true));
    socket.on('disconnect', () => setLiveConnected(false));
    socket.on('now_serving:updated', (nextSnapshot: NowServingSnapshot) => {
      queryClient.setQueryData(['now-serving'], nextSnapshot);
    });

    return () => {
      socket.disconnect();
    };
  }, [queryClient]);

  return (
    <div className="min-h-screen bg-slate-950 text-white flex flex-col justify-between p-6 sm:p-10">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-5">
        <div className="flex items-center gap-3">
          <div className="rounded-xl bg-brand-600 p-2.5">
            <Monitor className="h-6 w-6 text-white" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight">
              {snapshot?.canteenName || 'Main Campus Canteen'} — Pickup Board
            </h1>
            <p className="text-xs text-slate-400">
              Watch your token number and proceed to the assigned counter when READY
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-2 rounded-full bg-slate-900 border border-slate-700 px-3.5 py-1.5 text-xs font-semibold">
            <span
              className={`h-2.5 w-2.5 rounded-full ${
                liveConnected ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'
              }`}
            />
            {liveConnected ? 'Real-Time Sync Active' : 'Polling Mode'}
          </span>
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 px-3.5 py-1.5 text-xs font-semibold text-slate-300 hover:bg-slate-900"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Home
          </Link>
        </div>
      </header>

      <main className="my-8 grid gap-8 lg:grid-cols-5 items-stretch flex-1">
        {/* Main Spotlight */}
        <section className="lg:col-span-3 rounded-3xl border-2 border-emerald-500/40 bg-gradient-to-br from-slate-900 to-slate-900/60 p-8 sm:p-12 flex flex-col items-center justify-center text-center shadow-2xl">
          <p className="inline-flex items-center gap-2 rounded-full bg-emerald-500/20 border border-emerald-500/40 px-4 py-1.5 text-xs font-bold uppercase tracking-widest text-emerald-300">
            <Volume2 className="h-4 w-4" />
            NOW SERVING
          </p>

          <AnimatePresence mode="wait">
            {snapshot?.currentServing ? (
              <motion.div
                key={snapshot.currentServing.tokenCode}
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.9 }}
                transition={{ duration: 0.25 }}
                className="mt-6"
              >
                <p className="font-mono text-7xl sm:text-9xl font-black tracking-wider text-brand-400">
                  {snapshot.currentServing.tokenCode}
                </p>
                <p className="mt-6 text-xl sm:text-2xl text-slate-300">
                  Please collect at
                </p>
                <p className="mt-1 text-2xl sm:text-4xl font-extrabold uppercase tracking-wide text-white">
                  {snapshot.currentServing.counterName}
                </p>
              </motion.div>
            ) : (
              <div className="mt-8 text-slate-400">
                <p className="text-3xl font-bold">No Tokens Ready Right Now</p>
                <p className="mt-2 text-sm">Preparing incoming student orders...</p>
              </div>
            )}
          </AnimatePresence>
        </section>

        {/* Ready & Preparing Columns */}
        <section className="lg:col-span-2 flex flex-col gap-6">
          <div className="flex-1 rounded-3xl border border-slate-800 bg-slate-900 p-6">
            <h2 className="text-sm font-bold uppercase tracking-widest text-emerald-400 mb-4">
              Ready Tokens ({snapshot?.readyTokens.length ?? 0})
            </h2>
            {snapshot?.readyTokens && snapshot.readyTokens.length > 0 ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-2 gap-3">
                {snapshot.readyTokens.map((t) => (
                  <div
                    key={t.orderId}
                    className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-center"
                  >
                    <p className="font-mono text-3xl font-black text-emerald-300">
                      {t.tokenCode}
                    </p>
                    <p className="mt-1 text-[11px] font-medium text-slate-300 truncate">
                      {t.counterName}
                    </p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-slate-500">All ready tokens have been collected.</p>
            )}
          </div>

          <div className="rounded-3xl border border-slate-800 bg-slate-900 p-6">
            <h2 className="text-sm font-bold uppercase tracking-widest text-amber-400 mb-3">
              Preparing Soon ({snapshot?.preparingTokens.length ?? 0})
            </h2>
            {snapshot?.preparingTokens && snapshot.preparingTokens.length > 0 ? (
              <div className="flex flex-wrap gap-2.5">
                {snapshot.preparingTokens.map((t) => (
                  <span
                    key={t.orderId}
                    className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-2 font-mono text-lg font-bold text-amber-300"
                  >
                    {t.tokenCode}
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-sm text-slate-500">Kitchen queue is clear.</p>
            )}
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-800 pt-4 text-center text-xs text-slate-500">
        CampusBite Digital Queue Display • Keep your QR token ready at pickup
      </footer>
    </div>
  );
}
