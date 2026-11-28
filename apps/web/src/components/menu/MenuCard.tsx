import { useState } from 'react';
import { motion } from 'framer-motion';
import { Clock, Heart, Plus, Star } from 'lucide-react';
import { MenuItem } from '../../types';
import { formatCurrency } from '../../utils/format';
import { Button } from '../ui/Button';
import { Badge } from '../ui/Primitives';

interface MenuCardProps {
  item: MenuItem;
  isFavorited?: boolean;
  onToggleFavorite?: (menuItemId: string) => void;
  onAddToCart: (menuItemId: string) => Promise<void>;
}

export function MenuCard({
  item,
  isFavorited = false,
  onToggleFavorite,
  onAddToCart,
}: MenuCardProps) {
  const [adding, setAdding] = useState(false);

  const handleAdd = async () => {
    if (!item.isAvailable) return;
    setAdding(true);
    try {
      await onAddToCart(item.id);
    } finally {
      setAdding(false);
    }
  };

  return (
    <motion.div
      whileHover={item.isAvailable ? { y: -2 } : undefined}
      className={`group flex flex-col overflow-hidden rounded-2xl border bg-white transition-shadow ${
        item.isAvailable
          ? 'border-slate-200/80 shadow-sm hover:shadow-md'
          : 'border-slate-200 bg-slate-50 opacity-80'
      }`}
    >
      <div className="relative h-44 w-full overflow-hidden bg-slate-100">
        {item.imageUrl ? (
          <img
            src={item.imageUrl}
            alt={item.name}
            loading="lazy"
            className={`h-full w-full object-cover transition-transform duration-300 ${
              item.isAvailable ? 'group-hover:scale-105' : 'grayscale'
            }`}
          />
        ) : (
          <div className="flex h-full items-center justify-center text-sm text-slate-400">
            Campus Kitchen
          </div>
        )}

        <div className="absolute top-3 left-3 flex items-center gap-1.5">
          <span
            className="flex h-5 w-5 items-center justify-center rounded bg-white/95 shadow-sm border border-slate-200"
            title={item.isVeg ? 'Vegetarian' : 'Non-Vegetarian'}
          >
            <span
              className={`h-2.5 w-2.5 rounded-full ${
                item.isVeg ? 'bg-emerald-600' : 'bg-rose-600'
              }`}
            />
          </span>
          {(item.category.slug === 'todays-special' ||
            item.tags?.includes("Today's Special")) && (
            <Badge variant="brand">Today&apos;s Special</Badge>
          )}
          {!item.isAvailable && <Badge variant="danger">OUT OF STOCK</Badge>}
        </div>

        {onToggleFavorite && (
          <button
            type="button"
            onClick={() => onToggleFavorite(item.id)}
            aria-label={isFavorited ? `Remove ${item.name} from favorites` : `Favorite ${item.name}`}
            className="absolute top-3 right-3 rounded-full bg-white/90 p-1.5 text-slate-500 shadow-sm hover:text-rose-600"
          >
            <Heart className={`h-4 w-4 ${isFavorited ? 'fill-rose-500 text-rose-500' : ''}`} />
          </button>
        )}
      </div>

      <div className="flex flex-1 flex-col p-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <span className="text-[11px] font-semibold uppercase tracking-wider text-brand-600">
              {item.category.name}
            </span>
            <h3 className="text-base font-bold text-slate-900">{item.name}</h3>
          </div>
          <span className="text-base font-extrabold text-slate-900 shrink-0">
            {formatCurrency(item.price)}
          </span>
        </div>

        <p className="mt-1.5 line-clamp-2 text-xs text-slate-600 leading-relaxed">
          {item.description}
        </p>

        <div className="mt-3 flex items-center gap-4 text-xs text-slate-500">
          <span className="inline-flex items-center gap-1">
            <Clock className="h-3.5 w-3.5 text-slate-400" />
            Preparation: {item.prepTimeMins} min
          </span>
          <span className="inline-flex items-center gap-1 font-medium text-slate-700">
            <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
            {item.ratingAvg.toFixed(1)}
          </span>
        </div>

        <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
          {item.isAvailable ? (
            <Badge variant="success">AVAILABLE</Badge>
          ) : (
            <Badge variant="danger">OUT OF STOCK</Badge>
          )}
          <Button
            size="sm"
            disabled={!item.isAvailable}
            loading={adding}
            onClick={handleAdd}
          >
            <Plus className="h-3.5 w-3.5" />
            {item.isAvailable ? 'Add to Cart' : 'Unavailable'}
          </Button>
        </div>
      </div>
    </motion.div>
  );
}
