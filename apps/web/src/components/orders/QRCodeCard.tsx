import { motion } from 'framer-motion';
import { QRCodeSVG } from 'qrcode.react';
import { CheckCircle2, MapPin, ShieldCheck } from 'lucide-react';
import { Badge, Card } from '../ui/Primitives';

interface QRCodeCardProps {
  tokenCode: string;
  qrSignature: string;
  orderNumber: string;
  counterName?: string | null;
  pickupLabel?: string | null;
  isCollected?: boolean;
}

export function QRCodeCard({
  tokenCode,
  qrSignature,
  orderNumber,
  counterName,
  pickupLabel,
  isCollected,
}: QRCodeCardProps) {
  // Never expose sensitive student info in QR code
  const payload = JSON.stringify({ v: 1, t: tokenCode, s: qrSignature });

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.96 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.25 }}
    >
      <Card className="overflow-hidden border-2 border-slate-900/10">
        <div className="bg-slate-900 px-5 py-3.5 text-white flex items-center justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-widest text-slate-400">
              TOKEN
            </p>
            <p className="font-mono text-3xl font-extrabold tracking-wider text-brand-400">
              {tokenCode}
            </p>
          </div>
          {isCollected ? (
            <Badge variant="success">
              <CheckCircle2 className="h-3.5 w-3.5" /> Collected
            </Badge>
          ) : (
            <Badge variant="brand">
              <ShieldCheck className="h-3.5 w-3.5" /> Digital QR
            </Badge>
          )}
        </div>

        <div className="p-5 flex flex-col items-center text-center">
          <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-inner">
            <QRCodeSVG value={payload} size={176} level="M" />
          </div>

          <div className="mt-4 w-full space-y-2 text-sm">
            <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3.5 py-2">
              <span className="text-slate-500">Order ID</span>
              <span className="font-mono font-bold text-slate-900">{orderNumber}</span>
            </div>
            <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3.5 py-2">
              <span className="text-slate-500 flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5 text-brand-600" />
                Pickup
              </span>
              <span className="font-semibold text-slate-900">{counterName || 'Counter 1'}</span>
            </div>
            {pickupLabel && (
              <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3.5 py-2">
                <span className="text-slate-500">Pickup Slot</span>
                <span className="font-semibold text-slate-900">{pickupLabel}</span>
              </div>
            )}
          </div>
        </div>
      </Card>
    </motion.div>
  );
}
