import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Gift, Minus, Plus, ShoppingBag, Sparkles, Tag, Trash2 } from 'lucide-react';
import { MainLayout } from '../layouts/MainLayout';
import { useCart } from '../context/CartContext';
import { formatCurrency } from '../utils/format';
import { Button } from '../components/ui/Button';
import { Badge, Card, EmptyState, LoadingSkeleton } from '../components/ui/Primitives';

export function CartPage() {
  const {
    cart,
    loading,
    giftCode,
    setGiftCode,
    refreshCart,
    updateQuantity,
    removeItem,
    clearCart,
  } = useCart();
  const navigate = useNavigate();
  const [codeInput, setCodeInput] = useState(giftCode);

  useEffect(() => {
    setCodeInput(giftCode);
  }, [giftCode]);

  useEffect(() => {
    void refreshCart();
  }, [refreshCart]);

  const handleApplyGiftCode = (code: string) => {
    const clean = code.trim().toUpperCase();
    setGiftCode(clean);
    setCodeInput(clean);
    void refreshCart(clean);
  };

  const handleClearGiftCode = () => {
    setGiftCode('');
    setCodeInput('');
    void refreshCart('');
  };

  const availableCards = (cart.availableGiftCards ?? []).filter((c) => !c.isRedeemed);

  return (
    <MainLayout>
      <div className="mx-auto max-w-4xl space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-extrabold text-slate-900">Your Cart</h1>
            <p className="text-sm text-slate-500">
              Review food items, adjust quantities, and apply first-order or gift rewards
            </p>
          </div>
          {cart.items.length > 0 && (
            <Button variant="ghost" size="sm" onClick={() => void clearCart()}>
              <Trash2 className="h-4 w-4 text-rose-500" />
              Clear Cart
            </Button>
          )}
        </div>

        {cart.isFirstOrder ? (
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/90 p-4 flex items-center gap-3 text-emerald-900">
            <span className="rounded-xl bg-emerald-600 p-2 text-white shrink-0">
              <Gift className="h-5 w-5" />
            </span>
            <div>
              <p className="text-sm font-bold flex items-center gap-1.5">
                First Order Reward Unlocked (Code: FIRST20)
                <Sparkles className="h-3.5 w-3.5 text-emerald-700" />
              </p>
              <p className="text-xs text-emerald-800">
                Enjoy <strong>20% instant discount</strong> (up to ₹40) +{' '}
                <strong>10% cashback</strong> (up to ₹25) on your first order — plus earn a{' '}
                <strong>Gift Scratch Code</strong> for your next order!
              </p>
            </div>
          </div>
        ) : (
          availableCards.length > 0 && (
            <div className="rounded-2xl border border-amber-200 bg-amber-50/80 p-4 flex flex-wrap items-center justify-between gap-3 text-amber-950">
              <div className="flex items-center gap-3">
                <span className="rounded-xl bg-amber-500 p-2 text-white shrink-0">
                  <Tag className="h-5 w-5" />
                </span>
                <div>
                  <p className="text-sm font-bold">
                    You have {availableCards.length} Gift Code(s) ready for orders after your first order!
                  </p>
                  <p className="text-xs text-amber-800">
                    Tap a code below to apply instant discount or cashback.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {availableCards.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => handleApplyGiftCode(c.code)}
                    className={`rounded-xl border px-3 py-1.5 font-mono text-xs font-bold transition-colors ${
                      cart.appliedGiftCard?.code === c.code
                        ? 'border-emerald-600 bg-emerald-600 text-white'
                        : 'border-amber-300 bg-white text-amber-900 hover:bg-amber-100'
                    }`}
                  >
                    {c.isScratched ? `${c.code} (₹${c.rewardValue})` : `${c.code} (Tap to Apply)`}
                  </button>
                ))}
              </div>
            </div>
          )
        )}

        {loading && cart.items.length === 0 ? (
          <LoadingSkeleton rows={3} />
        ) : cart.items.length === 0 ? (
          <EmptyState
            title="Your cart is empty"
            description="Browse the live canteen menu and add your favorite meals."
            action={
              <Link to="/menu">
                <Button>
                  <ShoppingBag className="h-4 w-4" />
                  Browse Menu
                </Button>
              </Link>
            }
          />
        ) : (
          <div className="grid gap-6 lg:grid-cols-3">
            <div className="lg:col-span-2 space-y-3">
              {cart.items.map((item) => (
                <Card key={item.id} className="p-4 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5 min-w-0">
                    {item.imageUrl ? (
                      <img
                        src={item.imageUrl}
                        alt={item.name}
                        className="h-16 w-16 rounded-xl object-cover shrink-0 bg-slate-100"
                      />
                    ) : (
                      <div className="h-16 w-16 rounded-xl bg-slate-100 flex items-center justify-center text-xs text-slate-400 shrink-0">
                        Food
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span
                          className={`h-2.5 w-2.5 rounded-full shrink-0 ${
                            item.isVeg ? 'bg-emerald-600' : 'bg-rose-600'
                          }`}
                          title={item.isVeg ? 'Veg' : 'Non-Veg'}
                        />
                        <h3 className="text-sm font-bold text-slate-900 truncate">
                          {item.name}
                        </h3>
                        {!item.isAvailable && <Badge variant="danger">OUT OF STOCK</Badge>}
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {formatCurrency(item.unitPrice)} × {item.quantity} • ~{item.prepTimeMins} min prep
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <div className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-50">
                      <button
                        type="button"
                        onClick={() => void updateQuantity(item.id, item.quantity - 1)}
                        className="p-1.5 text-slate-600 hover:text-slate-900"
                        aria-label={`Decrease quantity of ${item.name}`}
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span className="px-2.5 text-sm font-bold">{item.quantity}</span>
                      <button
                        type="button"
                        onClick={() => void updateQuantity(item.id, item.quantity + 1)}
                        className="p-1.5 text-slate-600 hover:text-slate-900"
                        aria-label={`Increase quantity of ${item.name}`}
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <p className="w-16 text-right text-sm font-bold text-slate-900">
                      {formatCurrency(item.lineTotal)}
                    </p>
                    <button
                      type="button"
                      onClick={() => void removeItem(item.id)}
                      className="text-slate-400 hover:text-rose-600 p-1"
                      aria-label={`Remove ${item.name}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </Card>
              ))}
            </div>

            <Card className="p-5 h-fit space-y-4">
              <h2 className="text-base font-bold text-slate-900">Order Summary</h2>

              {!cart.isFirstOrder && (
                <div className="space-y-2">
                  <label className="block text-xs font-semibold text-slate-700">
                    Apply Gift Scratch Code
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={codeInput}
                      onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
                      placeholder="GIFT-XXXX"
                      className="flex-1 rounded-xl border border-slate-300 px-3 py-1.5 font-mono text-xs uppercase focus:border-brand-600 focus:outline-none"
                    />
                    {cart.appliedGiftCard ? (
                      <Button size="sm" variant="outline" onClick={handleClearGiftCode}>
                        Remove
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={!codeInput.trim()}
                        onClick={() => handleApplyGiftCode(codeInput)}
                      >
                        Apply
                      </Button>
                    )}
                  </div>
                  {cart.giftCodeError && (
                    <p className="text-[11px] text-rose-600 font-medium">{cart.giftCodeError}</p>
                  )}
                  {cart.appliedGiftCard && (
                    <p className="text-[11px] text-emerald-700 font-semibold">
                      Applied {cart.appliedGiftCard.code}: {formatCurrency(cart.appliedGiftCard.rewardValue)}{' '}
                      {cart.appliedGiftCard.rewardType === 'DISCOUNT' ? 'Discount' : 'Cashback'}
                    </p>
                  )}
                </div>
              )}

              <div className="space-y-2 text-sm border-t border-slate-100 pt-3">
                <div className="flex justify-between text-slate-600">
                  <span>Subtotal</span>
                  <span>{formatCurrency(cart.subtotal)}</span>
                </div>
                {(cart.discountAmount ?? 0) > 0 && (
                  <div className="flex justify-between text-emerald-700 font-semibold">
                    <span>
                      {cart.isFirstOrder
                        ? 'First-Order Discount (20%)'
                        : `Gift Discount (${cart.promoCodeApplied})`}
                    </span>
                    <span>-{formatCurrency(cart.discountAmount!)}</span>
                  </div>
                )}
                <div className="flex justify-between text-slate-500 text-xs">
                  <span>CGST (2.5%)</span>
                  <span>{formatCurrency(cart.cgstAmount ?? cart.taxAmount / 2)}</span>
                </div>
                <div className="flex justify-between text-slate-500 text-xs">
                  <span>SGST (2.5%)</span>
                  <span>{formatCurrency(cart.sgstAmount ?? cart.taxAmount / 2)}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Total GST (5%)</span>
                  <span>{formatCurrency(cart.taxAmount)}</span>
                </div>
                <div className="flex justify-between text-base font-extrabold text-slate-900 border-t border-slate-100 pt-2">
                  <span>Total Payable</span>
                  <span>{formatCurrency(cart.totalAmount)}</span>
                </div>
                {(cart.cashbackAmount ?? 0) > 0 && (
                  <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 flex items-center justify-between text-xs font-bold text-amber-900">
                    <span>
                      {cart.isFirstOrder ? 'First-Order Cashback' : 'Gift Code Cashback'}
                    </span>
                    <span>+{formatCurrency(cart.cashbackAmount!)}</span>
                  </div>
                )}
              </div>
              <Button
                className="w-full"
                size="lg"
                disabled={cart.items.some((i) => !i.isAvailable)}
                onClick={() => navigate('/checkout')}
              >
                Proceed to Checkout
                <ArrowRight className="h-4 w-4" />
              </Button>
              <Link to="/menu" className="block text-center text-xs font-semibold text-brand-600 hover:underline">
                + Add More Food Items
              </Link>
            </Card>
          </div>
        )}
      </div>
    </MainLayout>
  );
}
