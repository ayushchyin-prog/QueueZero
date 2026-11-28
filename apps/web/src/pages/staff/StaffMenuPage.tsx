import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient, getErrorMessage } from '../../api/client';
import { useToast } from '../../context/ToastContext';
import { MenuItem } from '../../types';
import { formatCurrency } from '../../utils/format';
import { StaffLayout } from '../../layouts/StaffLayout';
import { Badge, Card, LoadingSkeleton } from '../../components/ui/Primitives';
import { Button } from '../../components/ui/Button';

export function StaffMenuPage() {
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const { data: items = [], isLoading } = useQuery<MenuItem[]>({
    queryKey: ['menu', 'staff-all'],
    queryFn: async () => (await apiClient.get('/menu')).data.data,
  });

  const toggleMutation = useMutation({
    mutationFn: async ({ id, isAvailable }: { id: string; isAvailable: boolean }) =>
      apiClient.patch(`/menu/${id}/availability`, { isAvailable }),
    onSuccess: (res) => {
      showToast(res.data.message, 'success');
      void queryClient.invalidateQueries({ queryKey: ['menu'] });
    },
    onError: (err) => showToast(getErrorMessage(err), 'error'),
  });

  return (
    <StaffLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">Menu Availability</h1>
          <p className="text-sm text-slate-500">
            Toggle items Out of Stock in real time — students see updates immediately
          </p>
        </div>

        {isLoading ? (
          <LoadingSkeleton rows={4} />
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {items.map((item) => (
              <Card key={item.id} className="p-4 flex items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <p className="font-bold text-slate-900">{item.name}</p>
                    <Badge variant={item.isAvailable ? 'success' : 'danger'}>
                      {item.isAvailable ? 'AVAILABLE' : 'OUT OF STOCK'}
                    </Badge>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {item.category.name} • {formatCurrency(item.price)}
                  </p>
                </div>
                <Button
                  size="sm"
                  variant={item.isAvailable ? 'outline' : 'primary'}
                  loading={toggleMutation.isPending}
                  onClick={() =>
                    toggleMutation.mutate({ id: item.id, isAvailable: !item.isAvailable })
                  }
                >
                  {item.isAvailable ? 'Mark Out of Stock' : 'Mark Available'}
                </Button>
              </Card>
            ))}
          </div>
        )}
      </div>
    </StaffLayout>
  );
}
