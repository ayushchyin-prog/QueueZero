import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, PackagePlus } from 'lucide-react';
import { apiClient, getErrorMessage } from '../../api/client';
import { useToast } from '../../context/ToastContext';
import { InventoryItem } from '../../types';
import { StaffLayout } from '../../layouts/StaffLayout';
import { Badge, Card, LoadingSkeleton } from '../../components/ui/Primitives';
import { Button } from '../../components/ui/Button';

export function StaffInventoryPage() {
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const [deltas, setDeltas] = useState<Record<string, string>>({});

  const { data: items = [], isLoading } = useQuery<InventoryItem[]>({
    queryKey: ['inventory'],
    queryFn: async () => (await apiClient.get('/inventory')).data.data,
  });

  const adjustMutation = useMutation({
    mutationFn: async ({
      id,
      type,
      quantityDelta,
      reason,
    }: {
      id: string;
      type: 'RESTOCK' | 'USAGE' | 'WASTE';
      quantityDelta: number;
      reason: string;
    }) => apiClient.patch(`/inventory/${id}`, { type, quantityDelta, reason }),
    onSuccess: () => {
      showToast('Inventory updated', 'success');
      void queryClient.invalidateQueries({ queryKey: ['inventory'] });
      void queryClient.invalidateQueries({ queryKey: ['menu'] });
    },
    onError: (err) => showToast(getErrorMessage(err), 'error'),
  });

  return (
    <StaffLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">Inventory Management</h1>
          <p className="text-sm text-slate-500">
            Items reaching 0 automatically mark linked menu items OUT OF STOCK
          </p>
        </div>

        {isLoading ? (
          <LoadingSkeleton rows={4} />
        ) : (
          <div className="space-y-3">
            {items.map((item) => {
              const qtyVal = Number(deltas[item.id] || 5);
              return (
                <Card key={item.id} className="p-4 sm:p-5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                      <div className="flex items-center gap-2">
                        <h2 className="text-base font-bold text-slate-900">{item.name}</h2>
                        {item.status === 'OUT_OF_STOCK' ? (
                          <Badge variant="danger">OUT OF STOCK</Badge>
                        ) : item.status === 'LOW' ? (
                          <Badge variant="warning">
                            <AlertTriangle className="h-3 w-3" />
                            LOW
                          </Badge>
                        ) : (
                          <Badge variant="success">HEALTHY</Badge>
                        )}
                      </div>
                      <p className="mt-1 text-xs text-slate-500">
                        Stock: <strong className="text-slate-900">{item.currentStock} {item.unit}</strong> •
                        Minimum: {item.minStock} {item.unit} • SKU: {item.sku}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="number"
                        min={0.5}
                        step={0.5}
                        value={deltas[item.id] ?? '5'}
                        onChange={(e) =>
                          setDeltas((p) => ({ ...p, [item.id]: e.target.value }))
                        }
                        className="w-20 rounded-xl border border-slate-300 px-2.5 py-1.5 text-sm text-center"
                        aria-label={`Adjustment amount for ${item.name}`}
                      />
                      <Button
                        size="sm"
                        onClick={() =>
                          adjustMutation.mutate({
                            id: item.id,
                            type: 'RESTOCK',
                            quantityDelta: qtyVal,
                            reason: 'Counter restock',
                          })
                        }
                      >
                        <PackagePlus className="h-3.5 w-3.5" />
                        + Restock
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          adjustMutation.mutate({
                            id: item.id,
                            type: 'USAGE',
                            quantityDelta: qtyVal,
                            reason: 'Kitchen usage',
                          })
                        }
                      >
                        - Use
                      </Button>
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </div>
    </StaffLayout>
  );
}
