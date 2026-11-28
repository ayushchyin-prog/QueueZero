import { useState } from 'react';
import { motion } from 'framer-motion';
import { Check, Copy, Gift, Sparkles } from 'lucide-react';
import { apiClient, getErrorMessage } from '../../api/client';
import { useToast } from '../../context/ToastContext';
import { GiftScratchCard } from '../../types';
import { formatCurrency } from '../../utils/format';
import { Button } from '../ui/Button';
import { Badge, Card } from '../ui/Primitives';

export function GiftScratchCardWidget({
  card,
  onScratched,
  onApplyCode,
}: {
  card: GiftScratchCard;
  onScratched?: (updated: GiftScratchCard) => void;
  onApplyCode?: (code: string) => void;
}) {
  const { showToast } = useToast();
  const [scratching, setScratching] = useState(false);
  const [copied, setCopied] = useState(false);

  const handleScratch = async () => {
    setScratching(true);
    try {
      const res = await apiClient.post(`/orders/gifts/${card.id}/scratch`);
      showToast('Gift scratch card revealed!', 'success');
      onScratched?.(res.data.data);
    } catch (err) {
      showToast(getErrorMessage(err), 'error');
    } finally {
      setScratching(false);
    }
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(card.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  if (!card.isScratched) {
    return (
      <motion.div whileHover={{ scale: 1.01 }} transition={{ duration: 0.2 }}>
        <Card className="overflow-hidden border-2 border-amber-300 bg-gradient-to-br from-amber-500 via-orange-500 to-brand-600 p-5 text-white shadow-md">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-3 py-1 text-[11px] font-bold uppercase tracking-wider">
              <Sparkles className="h-3.5 w-3.5" />
              Gift Scratch Card
            </span>
            <Gift className="h-6 w-6 text-amber-100" />
          </div>
          <p className="mt-4 text-lg font-extrabold">
            Scratch to Unlock a Gift Code!
          </p>
          <p className="mt-1 text-xs text-amber-50">
            Redeemable on your next order after your first order (min ₹{card.minOrderAmount}).
          </p>
          <Button
            size="sm"
            variant="secondary"
            className="mt-4 w-full !bg-white !text-slate-900 hover:!bg-amber-50"
            loading={scratching}
            onClick={() => void handleScratch()}
          >
            Scratch &amp; Reveal Gift Code
          </Button>
        </Card>
      </motion.div>
    );
  }

  return (
    <motion.div initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }}>
      <Card className="p-5 border-2 border-emerald-300 bg-emerald-50/40 space-y-3">
        <div className="flex items-center justify-between">
          <Badge variant={card.isRedeemed ? 'neutral' : 'success'}>
            {card.isRedeemed ? 'Redeemed' : 'Active Gift Reward'}
          </Badge>
          <span className="text-xs text-slate-500">Min order ₹{card.minOrderAmount}</span>
        </div>

        <div>
          <p className="text-lg font-extrabold text-slate-900">
            {formatCurrency(card.rewardValue)}{' '}
            {card.rewardType === 'DISCOUNT' ? 'Instant Discount' : 'Cashback Reward'}
          </p>
          <p className="text-xs text-slate-600">
            Apply on your next canteen order after your first order.
          </p>
        </div>

        <div className="flex items-center justify-between rounded-xl border border-dashed border-emerald-400 bg-white px-3.5 py-2.5">
          <span className="font-mono text-base font-black tracking-wider text-emerald-700">
            {card.code}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void handleCopy()}
              className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-200"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? 'Copied' : 'Copy'}
            </button>
            {onApplyCode && !card.isRedeemed && (
              <Button size="sm" onClick={() => onApplyCode(card.code)}>
                Use Now
              </Button>
            )}
          </div>
        </div>
      </Card>
    </motion.div>
  );
}
