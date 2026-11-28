import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { apiClient, getErrorMessage } from '../api/client';
import { CartSummary } from '../types';
import { useAuth } from './AuthContext';
import { useToast } from './ToastContext';

interface CartContextValue {
  cart: CartSummary;
  loading: boolean;
  canteenId: string;
  giftCode: string;
  setGiftCode: (code: string) => void;
  setCanteenId: (id: string) => void;
  refreshCart: (overrideGiftCode?: string, options?: { silent?: boolean }) => Promise<void>;
  addToCart: (canteenId: string, menuItemId: string, quantity?: number) => Promise<void>;
  updateQuantity: (itemId: string, quantity: number) => Promise<void>;
  removeItem: (itemId: string) => Promise<void>;
  clearCart: () => Promise<void>;
  totalItemsCount: number;
}

const EMPTY_CART: CartSummary = {
  items: [],
  subtotal: 0,
  isFirstOrder: false,
  discountAmount: 0,
  cashbackAmount: 0,
  cgstAmount: 0,
  sgstAmount: 0,
  taxAmount: 0,
  totalAmount: 0,
};

const CART_CACHE_KEY_PREFIX = 'sc_cart_snapshot_';
const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [canteenId, setCanteenId] = useState<string>('');
  const [giftCode, setGiftCode] = useState<string>(
    () => localStorage.getItem('sc_gift_code') || ''
  );
  const [cart, setCart] = useState<CartSummary>(EMPTY_CART);
  const [loading, setLoading] = useState(false);
  const refreshingRef = useRef(false);

  const persistCartSnapshot = useCallback(
    (userId: string | undefined, nextCart: CartSummary) => {
      if (!userId) return;
      try {
        localStorage.setItem(`${CART_CACHE_KEY_PREFIX}${userId}`, JSON.stringify(nextCart));
      } catch {
        // ignore quota errors
      }
    },
    []
  );

  useEffect(() => {
    if (!user?.id) {
      setCart(EMPTY_CART);
      return;
    }
    try {
      const cached = localStorage.getItem(`${CART_CACHE_KEY_PREFIX}${user.id}`);
      if (cached) {
        const parsed = JSON.parse(cached) as CartSummary;
        if (parsed && Array.isArray(parsed.items)) {
          setCart(parsed);
          if (parsed.canteenId && !canteenId) setCanteenId(parsed.canteenId);
        }
      }
    } catch {
      // ignore invalid cache
    }
  }, [user?.id]);

  const handleSetGiftCode = useCallback((code: string) => {
    const clean = code.trim().toUpperCase();
    setGiftCode(clean);
    if (clean) localStorage.setItem('sc_gift_code', clean);
    else localStorage.removeItem('sc_gift_code');
  }, []);

  const refreshCart = useCallback(
    async (overrideGiftCode?: string, options?: { silent?: boolean }) => {
      if (!user) {
        setCart(EMPTY_CART);
        return;
      }
      if (refreshingRef.current) return;
      refreshingRef.current = true;

      const activeCode = overrideGiftCode !== undefined ? overrideGiftCode : giftCode;
      if (!options?.silent) setLoading(true);
      try {
        const res = await apiClient.get('/cart', {
          params: {
            ...(canteenId ? { canteenId } : {}),
            ...(activeCode ? { giftCode: activeCode } : {}),
          },
        });
        const nextCart = res.data.data as CartSummary;
        setCart(nextCart);
        persistCartSnapshot(user.id, nextCart);
        if (nextCart?.canteenId && !canteenId) {
          setCanteenId(nextCart.canteenId);
        }
      } catch {
        // keep existing cart state across transient failures
      } finally {
        refreshingRef.current = false;
        if (!options?.silent) setLoading(false);
      }
    },
    [user, canteenId, giftCode, persistCartSnapshot]
  );

  useEffect(() => {
    void refreshCart();
  }, [refreshCart]);

  // Background refresh every 7 seconds without flickering or resetting cart state
  useEffect(() => {
    if (!user) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void refreshCart(undefined, { silent: true });
      }
    }, 7000);
    return () => window.clearInterval(timer);
  }, [user, refreshCart]);

  const addToCart = async (targetCanteenId: string, menuItemId: string, quantity = 1) => {
    try {
      const res = await apiClient.post('/cart/items', {
        canteenId: targetCanteenId,
        menuItemId,
        quantity,
      });
      const nextCart = res.data.data as CartSummary;
      setCart(nextCart);
      persistCartSnapshot(user?.id, nextCart);
      setCanteenId(targetCanteenId);
      showToast('Added to cart', 'success');
    } catch (err) {
      showToast(getErrorMessage(err), 'error');
      throw err;
    }
  };

  const updateQuantity = async (itemId: string, quantity: number) => {
    try {
      const res = await apiClient.patch(`/cart/items/${itemId}`, { quantity });
      const nextCart = res.data.data as CartSummary;
      setCart(nextCart);
      persistCartSnapshot(user?.id, nextCart);
    } catch (err) {
      showToast(getErrorMessage(err), 'error');
    }
  };

  const removeItem = async (itemId: string) => {
    try {
      const res = await apiClient.delete(`/cart/items/${itemId}`);
      const nextCart = res.data.data as CartSummary;
      setCart(nextCart);
      persistCartSnapshot(user?.id, nextCart);
    } catch (err) {
      showToast(getErrorMessage(err), 'error');
    }
  };

  const clearCart = async () => {
    try {
      await apiClient.delete('/cart');
      setCart(EMPTY_CART);
      persistCartSnapshot(user?.id, EMPTY_CART);
    } catch (err) {
      showToast(getErrorMessage(err), 'error');
    }
  };

  // Unique food item counter (increasing/decreasing quantity does not change count unless removed)
  const totalItemsCount = cart.items.length;

  return (
    <CartContext.Provider
      value={{
        cart,
        loading,
        canteenId,
        giftCode,
        setGiftCode: handleSetGiftCode,
        setCanteenId,
        refreshCart,
        addToCart,
        updateQuantity,
        removeItem,
        clearCart,
        totalItemsCount,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used within CartProvider');
  return ctx;
}
