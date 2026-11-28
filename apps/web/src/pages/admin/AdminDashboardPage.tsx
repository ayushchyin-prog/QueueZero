import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BarChart3,
  ChefHat,
  ClipboardList,
  Monitor,
  Package,
  Plus,
  QrCode,
  ShieldCheck,
  Trash2,
  Users,
  Utensils,
} from 'lucide-react';
import { apiClient, getErrorMessage } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { Canteen, Category, MenuItem } from '../../types';
import { formatCurrency, formatDateTime } from '../../utils/format';
import { StaffLayout } from '../../layouts/StaffLayout';
import { Badge, Card, LoadingSkeleton } from '../../components/ui/Primitives';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';

interface AdminOverview {
  counts: { students: number; staff: number; menuItems: number; lowStock: number };
  students: Array<{
    id: string;
    name: string;
    email: string;
    isActive: boolean;
    createdAt: string;
    studentProfile?: { rollNumber: string; department: string; year: number } | null;
  }>;
  staff: Array<{
    id: string;
    name: string;
    email: string;
    role: string;
    staffProfile?: { employeeCode: string; designation: string } | null;
  }>;
  canteens: Canteen[];
  recentLogs: Array<{
    id: string;
    action: string;
    entity: string;
    createdAt: string;
    actor?: { name: string; role: string } | null;
  }>;
}

export function AdminDashboardPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const [itemName, setItemName] = useState('');
  const [itemDesc, setItemDesc] = useState('');
  const [itemPrice, setItemPrice] = useState('60');
  const [itemPrep, setItemPrep] = useState('8');
  const [itemCategoryId, setItemCategoryId] = useState('');
  const [itemVeg, setItemVeg] = useState(true);

  const { data: overview, isLoading } = useQuery<AdminOverview>({
    queryKey: ['admin-overview'],
    queryFn: async () => (await apiClient.get('/analytics/admin-overview')).data.data,
  });

  const { data: sales } = useQuery({
    queryKey: ['analytics', 'sales'],
    queryFn: async () => (await apiClient.get('/analytics/sales')).data.data,
  });

  const { data: categories = [] } = useQuery<Category[]>({
    queryKey: ['categories'],
    queryFn: async () => (await apiClient.get('/menu/categories/all')).data.data,
  });

  const { data: menuItems = [] } = useQuery<MenuItem[]>({
    queryKey: ['menu', 'admin-all'],
    queryFn: async () => (await apiClient.get('/menu')).data.data,
  });

  const addMenuMutation = useMutation({
    mutationFn: async () =>
      apiClient.post('/menu', {
        canteenId: overview?.canteens[0]?.id,
        categoryId: itemCategoryId || categories[0]?.id,
        name: itemName,
        description: itemDesc,
        price: Number(itemPrice),
        prepTimeMins: Number(itemPrep),
        isVeg: itemVeg,
      }),
    onSuccess: () => {
      showToast('Menu item added!', 'success');
      setItemName('');
      setItemDesc('');
      void queryClient.invalidateQueries({ queryKey: ['menu'] });
      void queryClient.invalidateQueries({ queryKey: ['admin-overview'] });
    },
    onError: (err) => showToast(getErrorMessage(err), 'error'),
  });

  const toggleMenuMutation = useMutation({
    mutationFn: async ({ id, isAvailable }: { id: string; isAvailable: boolean }) =>
      apiClient.patch(`/menu/${id}/availability`, { isAvailable }),
    onSuccess: (res) => {
      showToast(res.data.message, 'success');
      void queryClient.invalidateQueries({ queryKey: ['menu'] });
    },
    onError: (err) => showToast(getErrorMessage(err), 'error'),
  });

  const toggleSpecialMutation = useMutation({
    mutationFn: async ({ id, isSpecial }: { id: string; isSpecial: boolean }) =>
      apiClient.patch(`/menu/${id}/special`, { isSpecial }),
    onSuccess: (res) => {
      showToast(res.data.message, 'success');
      void queryClient.invalidateQueries({ queryKey: ['menu'] });
    },
    onError: (err) => showToast(getErrorMessage(err), 'error'),
  });

  return (
    <StaffLayout>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-6 w-6 text-brand-600" />
              <h1 className="text-2xl font-extrabold text-slate-900">
                Admin & Canteen Manager Portal
              </h1>
            </div>
            <p className="text-sm text-slate-500">
              Signed in as <strong>{user?.name}</strong> ({user?.role}) — full canteen control
            </p>
          </div>
          <Badge variant="brand">Protected Admin Session</Badge>
        </div>

        {/* High-level KPIs */}
        {isLoading ? (
          <LoadingSkeleton rows={3} />
        ) : (
          overview && (
            <>
              <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
                <Card className="p-4">
                  <p className="text-xs text-slate-500">Today&apos;s Orders</p>
                  <p className="mt-1 text-2xl font-extrabold text-slate-900">
                    {sales?.today?.orders ?? 0}
                  </p>
                </Card>
                <Card className="p-4">
                  <p className="text-xs text-slate-500">Today&apos;s Revenue</p>
                  <p className="mt-1 text-2xl font-extrabold text-emerald-600">
                    {formatCurrency(sales?.today?.revenue ?? 0)}
                  </p>
                </Card>
                <Card className="p-4">
                  <p className="text-xs text-slate-500">Registered Students</p>
                  <p className="mt-1 text-2xl font-extrabold text-slate-900">
                    {overview.counts.students}
                  </p>
                </Card>
                <Card className="p-4">
                  <p className="text-xs text-slate-500">Menu Items</p>
                  <p className="mt-1 text-2xl font-extrabold text-slate-900">
                    {overview.counts.menuItems}
                  </p>
                </Card>
                <Card className="p-4">
                  <p className="text-xs text-slate-500">Low Stock Alerts</p>
                  <p className="mt-1 text-2xl font-extrabold text-amber-600">
                    {overview.counts.lowStock}
                  </p>
                </Card>
              </div>

              {/* Quick Portal Links */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {[
                  { to: '/staff', label: 'Order Queue', icon: ClipboardList },
                  { to: '/staff/kitchen', label: 'Kitchen Display', icon: ChefHat },
                  { to: '/staff/pickup', label: 'QR Pickup Verify', icon: QrCode },
                  { to: '/now-serving', label: 'Now Serving TV', icon: Monitor },
                  { to: '/staff/menu', label: 'Menu Stock', icon: Utensils },
                  { to: '/staff/inventory', label: 'Inventory', icon: Package },
                  { to: '/staff/waste', label: 'Food Waste', icon: Trash2 },
                  { to: '/analytics', label: 'Sales & AI Forecast', icon: BarChart3 },
                ].map((link) => {
                  const Icon = link.icon;
                  return (
                    <Link key={link.to} to={link.to}>
                      <Card className="p-3.5 hover:border-brand-400 hover:bg-brand-50/40 transition-colors flex items-center gap-2.5">
                        <Icon className="h-4 w-4 text-brand-600 shrink-0" />
                        <span className="text-sm font-bold text-slate-900">{link.label}</span>
                      </Card>
                    </Link>
                  );
                })}
              </div>

              {/* Add Menu Item & Live Availability */}
              <div className="grid gap-6 lg:grid-cols-2">
                <Card className="p-5 space-y-4">
                  <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                    <Plus className="h-4 w-4 text-brand-600" />
                    Add New Menu Item
                  </h2>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Input
                      label="Food Name"
                      placeholder="e.g., Cheese Dosa"
                      value={itemName}
                      onChange={(e) => setItemName(e.target.value)}
                    />
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1.5">
                        Category
                      </label>
                      <select
                        value={itemCategoryId || categories[0]?.id || ''}
                        onChange={(e) => setItemCategoryId(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                      >
                        {categories.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <Input
                      label="Price (₹)"
                      type="number"
                      value={itemPrice}
                      onChange={(e) => setItemPrice(e.target.value)}
                    />
                    <Input
                      label="Prep Time (mins)"
                      type="number"
                      value={itemPrep}
                      onChange={(e) => setItemPrep(e.target.value)}
                    />
                  </div>
                  <Input
                    label="Description"
                    placeholder="Freshly prepared..."
                    value={itemDesc}
                    onChange={(e) => setItemDesc(e.target.value)}
                  />
                  <div className="flex items-center justify-between">
                    <label className="inline-flex items-center gap-2 text-sm font-medium text-slate-700">
                      <input
                        type="checkbox"
                        checked={itemVeg}
                        onChange={(e) => setItemVeg(e.target.checked)}
                        className="rounded border-slate-300"
                      />
                      Vegetarian Item
                    </label>
                    <Button
                      disabled={!itemName.trim() || itemDesc.trim().length < 5}
                      loading={addMenuMutation.isPending}
                      onClick={() => void addMenuMutation.mutate()}
                    >
                      Add to Canteen Menu
                    </Button>
                  </div>
                </Card>

                <Card className="p-5 space-y-3 max-h-96 overflow-y-auto">
                  <h2 className="text-base font-bold text-slate-900">
                    Quick Menu Stock Control ({menuItems.length})
                  </h2>
                  <div className="space-y-2">
                    {menuItems.map((m) => {
                      const isSpecial =
                        m.category.slug === 'todays-special' ||
                        m.tags?.includes("Today's Special");
                      return (
                        <div
                          key={m.id}
                          className="flex items-center justify-between gap-2 rounded-xl border border-slate-100 px-3 py-2 text-sm"
                        >
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-900 truncate">{m.name}</p>
                            <p className="text-xs text-slate-500">
                              {formatCurrency(m.price)} • {m.category.name}
                            </p>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <Button
                              size="sm"
                              variant={isSpecial ? 'primary' : 'outline'}
                              onClick={() =>
                                toggleSpecialMutation.mutate({
                                  id: m.id,
                                  isSpecial: !isSpecial,
                                })
                              }
                            >
                              {isSpecial ? "Special ★" : "+ Special"}
                            </Button>
                            <Button
                              size="sm"
                              variant={m.isAvailable ? 'outline' : 'primary'}
                              onClick={() =>
                                toggleMenuMutation.mutate({
                                  id: m.id,
                                  isAvailable: !m.isAvailable,
                                })
                              }
                            >
                              {m.isAvailable ? 'In Stock' : 'Out of Stock'}
                            </Button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </Card>
              </div>

              {/* Registered Students & Audit Logs */}
              <div className="grid gap-6 lg:grid-cols-2">
                <Card className="p-5 space-y-3 max-h-80 overflow-y-auto">
                  <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                    <Users className="h-4 w-4 text-brand-600" />
                    Registered Students ({overview.students.length})
                  </h2>
                  <div className="divide-y divide-slate-100 text-xs">
                    {overview.students.map((s) => (
                      <div key={s.id} className="py-2 flex items-center justify-between">
                        <div>
                          <p className="font-bold text-slate-900">{s.name}</p>
                          <p className="text-slate-500">
                            {s.email} • {s.studentProfile?.rollNumber}
                          </p>
                        </div>
                        <Badge variant={s.isActive ? 'success' : 'danger'}>
                          {s.studentProfile?.department || 'Student'}
                        </Badge>
                      </div>
                    ))}
                  </div>
                </Card>

                <Card className="p-5 space-y-3 max-h-80 overflow-y-auto">
                  <h2 className="text-base font-bold text-slate-900">
                    Recent Security & Operations Audit Log
                  </h2>
                  <div className="divide-y divide-slate-100 text-xs">
                    {overview.recentLogs.map((log) => (
                      <div key={log.id} className="py-2 flex items-center justify-between gap-2">
                        <div>
                          <p className="font-semibold text-slate-900">
                            {log.action} ({log.entity})
                          </p>
                          <p className="text-slate-500">
                            By {log.actor?.name || 'System'} ({log.actor?.role || 'SYS'})
                          </p>
                        </div>
                        <span className="text-[11px] text-slate-400 shrink-0">
                          {formatDateTime(log.createdAt)}
                        </span>
                      </div>
                    ))}
                  </div>
                </Card>
              </div>
            </>
          )
        )}
      </div>
    </StaffLayout>
  );
}
