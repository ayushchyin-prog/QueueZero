import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Leaf, Search, ShoppingBag, Sparkles } from 'lucide-react';
import { apiClient, getErrorMessage } from '../api/client';
import { Category, MenuItem } from '../types';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { useToast } from '../context/ToastContext';
import { useDebounce } from '../hooks/useDebounce';
import { formatCurrency } from '../utils/format';
import { MainLayout } from '../layouts/MainLayout';
import { MenuCard } from '../components/menu/MenuCard';
import { EmptyState, ErrorState, LoadingSkeleton } from '../components/ui/Primitives';
import { Button } from '../components/ui/Button';

export function MenuPage() {
  const { user } = useAuth();
  const { addToCart, totalItemsCount, cart } = useCart();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('');
  const [vegOnly, setVegOnly] = useState(false);
  const [availableOnly, setAvailableOnly] = useState(false);

  const debouncedSearch = useDebounce(search, 280);

  const { data: categories = [] } = useQuery<Category[]>({
    queryKey: ['categories'],
    queryFn: async () => (await apiClient.get('/menu/categories/all')).data.data,
  });

  const {
    data: menuItems = [],
    isLoading,
    isError,
    refetch,
  } = useQuery<MenuItem[]>({
    queryKey: ['menu', debouncedSearch, selectedCategory, vegOnly, availableOnly],
    queryFn: async () =>
      (
        await apiClient.get('/menu', {
          params: {
            ...(debouncedSearch ? { search: debouncedSearch } : {}),
            ...(selectedCategory ? { category: selectedCategory } : {}),
            ...(vegOnly ? { veg: 'true' } : {}),
            ...(availableOnly ? { available: 'true' } : {}),
          },
        })
      ).data.data,
  });

  const { data: favorites = [] } = useQuery<Array<{ menuItemId: string }>>({
    queryKey: ['favorites'],
    queryFn: async () => (await apiClient.get('/favorites')).data.data,
    enabled: Boolean(user),
  });

  const favSet = new Set(favorites.map((f) => f.menuItemId));

  const favMutation = useMutation({
    mutationFn: async (menuItemId: string) => apiClient.post(`/favorites/${menuItemId}`),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['favorites'] }),
    onError: (err) => showToast(getErrorMessage(err), 'error'),
  });

  const handleAddToCart = async (menuItemId: string) => {
    if (!user) {
      showToast('Please login as a student to place an order.', 'info');
      navigate('/login');
      return;
    }
    const item = menuItems.find((m) => m.id === menuItemId);
    if (!item) return;
    await addToCart(item.canteenId, item.id, 1);
  };

  return (
    <MainLayout>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900">
              Live Canteen Menu
            </h1>
            <p className="text-sm text-slate-500">
              Real-time availability, prep times, and instant digital token ordering
            </p>
          </div>
          {totalItemsCount > 0 && (
            <Link to="/cart">
              <Button>
                <ShoppingBag className="h-4 w-4" />
                View Cart ({totalItemsCount}) • {formatCurrency(cart.totalAmount)}
              </Button>
            </Link>
          )}
        </div>

        {/* Search & Filters */}
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search food (e.g., Masala Dosa, Samosa, Tea)..."
                aria-label="Search food items"
                className="w-full rounded-xl border border-slate-300 bg-slate-50/60 pl-10 pr-4 py-2.5 text-sm focus:bg-white focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
              />
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setVegOnly((v) => !v)}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2.5 text-xs font-semibold transition-colors ${
                  vegOnly
                    ? 'border-emerald-600 bg-emerald-50 text-emerald-700'
                    : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Leaf className="h-3.5 w-3.5" />
                Veg Only
              </button>
              <button
                type="button"
                onClick={() => setAvailableOnly((a) => !a)}
                className={`rounded-xl border px-3.5 py-2.5 text-xs font-semibold transition-colors ${
                  availableOnly
                    ? 'border-brand-600 bg-brand-50 text-brand-700'
                    : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                Available Now
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setSelectedCategory('')}
              className={`whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                selectedCategory === ''
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              All Categories
            </button>
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategory(cat.slug)}
                className={`whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  selectedCategory === cat.slug
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {cat.name}
              </button>
            ))}
          </div>
        </div>

        {/* Results */}
        {isLoading && <LoadingSkeleton rows={4} />}
        {isError && (
          <ErrorState
            message="Failed to load canteen menu. Please try again."
            onRetry={() => void refetch()}
          />
        )}
        {!isLoading && !isError && menuItems.length === 0 && (
          <EmptyState
            title="No food items available"
            description="Try clearing your search or switching category filters."
            action={
              <Button
                variant="outline"
                onClick={() => {
                  setSearch('');
                  setSelectedCategory('');
                  setVegOnly(false);
                  setAvailableOnly(false);
                }}
              >
                Reset Filters
              </Button>
            }
          />
        )}
        {!isLoading && !isError && menuItems.length > 0 && (() => {
          const specialItems = menuItems.filter(
            (item) =>
              item.category.slug === 'todays-special' ||
              item.tags?.includes("Today's Special")
          );
          const showSpecialSection = selectedCategory === '' && specialItems.length > 0;
          const regularItems = showSpecialSection
            ? menuItems.filter(
                (item) =>
                  item.category.slug !== 'todays-special' &&
                  !item.tags?.includes("Today's Special")
              )
            : menuItems;

          return (
            <div className="space-y-8">
              {showSpecialSection && (
                <section className="space-y-4">
                  <div className="flex items-center gap-2">
                    <Sparkles className="h-5 w-5 text-brand-600" />
                    <h2 className="text-xl font-extrabold text-slate-900">
                      Today&apos;s Special
                    </h2>
                  </div>
                  <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                    {specialItems.map((item) => (
                      <MenuCard
                        key={item.id}
                        item={item}
                        isFavorited={favSet.has(item.id)}
                        onToggleFavorite={
                          user ? (id) => favMutation.mutate(id) : undefined
                        }
                        onAddToCart={handleAddToCart}
                      />
                    ))}
                  </div>
                </section>
              )}

              {regularItems.length > 0 && (
                <section className="space-y-4">
                  {showSpecialSection && (
                    <h2 className="text-xl font-extrabold text-slate-900">
                      All Menu Items
                    </h2>
                  )}
                  <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                    {regularItems.map((item) => (
                      <MenuCard
                        key={item.id}
                        item={item}
                        isFavorited={favSet.has(item.id)}
                        onToggleFavorite={
                          user ? (id) => favMutation.mutate(id) : undefined
                        }
                        onAddToCart={handleAddToCart}
                      />
                    ))}
                  </div>
                </section>
              )}
            </div>
          );
        })()}
      </div>
    </MainLayout>
  );
}
