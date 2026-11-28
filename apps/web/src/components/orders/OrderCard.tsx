import { Link } from 'react-router-dom';
import { ArrowRight, Clock, RotateCcw } from 'lucide-react';
import { Order } from '../../types';
import { formatCurrency, formatDateTime, formatTime, ORDER_STATUS_META } from '../../utils/format';
import { Badge, Card } from '../ui/Primitives';
import { Button } from '../ui/Button';

export function OrderCard({
  order,
  onReorder,
}: {
  order: Order;
  onReorder?: (order: Order) => void;
}) {
  const meta = ORDER_STATUS_META[order.status];
  const isActive = ['PLACED', 'RECEIVED', 'PREPARING', 'READY'].includes(order.status);

  return (
    <Card className="p-4 sm:p-5 hover:shadow-md transition-shadow">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            {order.token && (
              <span className="font-mono text-base font-extrabold text-brand-600">
                {order.token.tokenCode}
              </span>
            )}
            <span className="font-mono text-xs text-slate-500">{order.orderNumber}</span>
            <Badge variant={meta.variant}>{meta.label}</Badge>
          </div>
          <p className="mt-1 text-xs text-slate-500">{formatDateTime(order.createdAt)}</p>
        </div>
        <p className="text-base font-extrabold text-slate-900">
          {formatCurrency(order.totalAmount)}
        </p>
      </div>

      <p className="mt-3 text-xs text-slate-700">
        {order.items.map((i) => `${i.quantity} × ${i.itemName}`).join(', ')}
      </p>

      {isActive && order.queueInfo && (
        <div className="mt-3 flex flex-wrap items-center gap-4 rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-700">
          {order.status !== 'READY' ? (
            <>
              <span>
                Orders Ahead: <strong>{order.queueInfo.ordersAhead}</strong>
              </span>
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3.5 w-3.5 text-brand-600" />
                Est. Wait: <strong>~{order.queueInfo.estimatedWaitMinutes} min</strong>
                {order.queueInfo.estimatedReadyAt && (
                  <span className="text-slate-500">
                    (Ready ~{formatTime(order.queueInfo.estimatedReadyAt)})
                  </span>
                )}
              </span>
            </>
          ) : (
            <span className="font-semibold text-emerald-700">
              Ready at {order.counter?.name ?? 'Pickup Counter'}! Show QR to collect.
            </span>
          )}
        </div>
      )}

      <div className="mt-4 flex flex-wrap justify-end gap-2">
        <Link to={`/orders/${order.id}`}>
          <Button variant="outline" size="sm">
            View
          </Button>
        </Link>
        {isActive ? (
          <Link to={`/orders/${order.id}/track`}>
            <Button size="sm">
              Track Order
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </Link>
        ) : (
          onReorder && (
            <Button variant="secondary" size="sm" onClick={() => onReorder(order)}>
              <RotateCcw className="h-3.5 w-3.5" />
              Reorder
            </Button>
          )
        )}
      </div>
    </Card>
  );
}
