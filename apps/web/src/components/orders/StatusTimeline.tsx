import { motion } from 'framer-motion';
import { Check, ChefHat, Clock, PackageCheck, Receipt, XCircle } from 'lucide-react';
import { OrderStatus } from '../../types';

const TIMELINE: Array<{
  key: OrderStatus;
  label: string;
  description: string;
  icon: typeof Receipt;
}> = [
  { key: 'PLACED', label: 'ORDER PLACED', description: 'Order created & awaiting confirmation', icon: Receipt },
  { key: 'RECEIVED', label: 'RECEIVED', description: 'Confirmed & placed in kitchen queue', icon: Clock },
  { key: 'PREPARING', label: 'PREPARING', description: 'Chef is freshly preparing your food', icon: ChefHat },
  { key: 'READY', label: 'READY', description: 'Ready for pickup at the counter', icon: PackageCheck },
  { key: 'COLLECTED', label: 'COLLECTED', description: 'Picked up with QR token verification', icon: Check },
];

export function StatusTimeline({ status }: { status: OrderStatus }) {
  if (status === 'CANCELLED') {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 flex items-center gap-3">
        <XCircle className="h-6 w-6 text-rose-600 shrink-0" />
        <div>
          <p className="font-bold text-rose-900">ORDER CANCELLED</p>
          <p className="text-xs text-rose-700">This order has been cancelled.</p>
        </div>
      </div>
    );
  }

  const currentIdx = Math.max(
    0,
    TIMELINE.findIndex((s) => s.key === status)
  );

  return (
    <div className="space-y-4">
      {TIMELINE.map((step, idx) => {
        const Icon = step.icon;
        const isDone = idx < currentIdx || status === 'COLLECTED';
        const isCurrent = idx === currentIdx && status !== 'COLLECTED';

        return (
          <div key={step.key} className="relative flex items-start gap-4">
            {idx < TIMELINE.length - 1 && (
              <div
                className={`absolute left-4 top-9 h-8 w-0.5 ${
                  idx < currentIdx ? 'bg-emerald-500' : 'bg-slate-200'
                }`}
              />
            )}
            <motion.div
              animate={isCurrent ? { scale: [1, 1.08, 1] } : { scale: 1 }}
              transition={isCurrent ? { repeat: Infinity, duration: 1.8 } : undefined}
              className={`relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 ${
                isDone
                  ? 'border-emerald-500 bg-emerald-500 text-white'
                  : isCurrent
                  ? 'border-brand-600 bg-brand-50 text-brand-600 ring-4 ring-brand-100'
                  : 'border-slate-200 bg-white text-slate-400'
              }`}
            >
              <Icon className="h-4 w-4" />
            </motion.div>
            <div className="pt-0.5">
              <div className="flex items-center gap-2">
                <p
                  className={`text-sm font-bold tracking-wide ${
                    isDone || isCurrent ? 'text-slate-900' : 'text-slate-400'
                  }`}
                >
                  {step.label}
                </p>
                {isCurrent && (
                  <span className="rounded-full bg-brand-100 px-2 py-0.5 text-[10px] font-bold uppercase text-brand-700">
                    Current
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500">{step.description}</p>
            </div>
          </div>
        );
      })}
    </div>
  );
}
