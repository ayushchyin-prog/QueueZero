import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient, getErrorMessage } from '../../api/client';
import { useToast } from '../../context/ToastContext';
import { Canteen } from '../../types';
import { StaffLayout } from '../../layouts/StaffLayout';
import { Badge, Card } from '../../components/ui/Primitives';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';

interface WasteResponse {
  records: Array<{
    id: string;
    itemName: string;
    preparedQty: number;
    soldQty: number;
    wastedQty: number;
    wastePct: number;
    reason: string;
    recordedDate: string;
  }>;
  summary: {
    prepared: number;
    sold: number;
    wasted: number;
    wasteRatePercent: number;
  };
}

export function StaffWastePage() {
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const [itemName, setItemName] = useState('');
  const [preparedQty, setPreparedQty] = useState('50');
  const [soldQty, setSoldQty] = useState('45');
  const [reason, setReason] = useState('OVERPRODUCTION');

  const { data: canteens = [] } = useQuery<Canteen[]>({
    queryKey: ['canteens'],
    queryFn: async () => (await apiClient.get('/menu/canteens/all')).data.data,
  });

  const { data } = useQuery<WasteResponse>({
    queryKey: ['waste'],
    queryFn: async () => (await apiClient.get('/staff/waste')).data.data,
  });

  const createMutation = useMutation({
    mutationFn: async () => {
      const prepared = Number(preparedQty);
      const sold = Number(soldQty);
      const wasted = Math.max(0, prepared - sold);
      return apiClient.post('/staff/waste', {
        canteenId: canteens[0]?.id,
        itemName,
        preparedQty: prepared,
        soldQty: sold,
        wastedQty: wasted,
        reason,
      });
    },
    onSuccess: () => {
      showToast('Waste record logged', 'success');
      setItemName('');
      void queryClient.invalidateQueries({ queryKey: ['waste'] });
    },
    onError: (err) => showToast(getErrorMessage(err), 'error'),
  });

  return (
    <StaffLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">Food Waste Tracking</h1>
          <p className="text-sm text-slate-500">
            Track daily prepared vs sold quantities to reduce campus food wastage
          </p>
        </div>

        {data?.summary && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <Card className="p-4">
              <p className="text-xs text-slate-500">Prepared</p>
              <p className="text-2xl font-extrabold">{data.summary.prepared}</p>
            </Card>
            <Card className="p-4">
              <p className="text-xs text-slate-500">Sold</p>
              <p className="text-2xl font-extrabold text-emerald-600">{data.summary.sold}</p>
            </Card>
            <Card className="p-4">
              <p className="text-xs text-slate-500">Wasted</p>
              <p className="text-2xl font-extrabold text-rose-600">{data.summary.wasted}</p>
            </Card>
            <Card className="p-4">
              <p className="text-xs text-slate-500">Waste Rate</p>
              <p className="text-2xl font-extrabold text-amber-600">
                {data.summary.wasteRatePercent}%
              </p>
            </Card>
          </div>
        )}

        <Card className="p-5 space-y-4">
          <h2 className="text-base font-bold text-slate-900">Log Daily Waste</h2>
          <div className="grid gap-3 sm:grid-cols-4">
            <Input
              label="Food Item"
              placeholder="e.g., Veg Biryani"
              value={itemName}
              onChange={(e) => setItemName(e.target.value)}
            />
            <Input
              label="Prepared Qty"
              type="number"
              value={preparedQty}
              onChange={(e) => setPreparedQty(e.target.value)}
            />
            <Input
              label="Sold Qty"
              type="number"
              value={soldQty}
              onChange={(e) => setSoldQty(e.target.value)}
            />
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">Reason</label>
              <select
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="OVERPRODUCTION">Overproduction</option>
                <option value="DAMAGED">Damaged</option>
                <option value="EXPIRED">Expired</option>
                <option value="CUSTOMER_CANCELLATION">Cancellation</option>
              </select>
            </div>
          </div>
          <Button
            disabled={!itemName.trim() || !canteens[0]?.id}
            loading={createMutation.isPending}
            onClick={() => void createMutation.mutate()}
          >
            Record Waste Entry
          </Button>
        </Card>

        <Card className="overflow-hidden">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Item</th>
                <th className="px-4 py-3">Prepared</th>
                <th className="px-4 py-3">Sold</th>
                <th className="px-4 py-3">Wasted</th>
                <th className="px-4 py-3">Waste %</th>
                <th className="px-4 py-3">Reason</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data?.records.map((r) => (
                <tr key={r.id}>
                  <td className="px-4 py-3 font-semibold text-slate-900">{r.itemName}</td>
                  <td className="px-4 py-3">{r.preparedQty}</td>
                  <td className="px-4 py-3 text-emerald-700">{r.soldQty}</td>
                  <td className="px-4 py-3 text-rose-600 font-semibold">{r.wastedQty}</td>
                  <td className="px-4 py-3">
                    <Badge variant={r.wastePct > 10 ? 'danger' : 'warning'}>{r.wastePct}%</Badge>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600">{r.reason}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      </div>
    </StaffLayout>
  );
}
