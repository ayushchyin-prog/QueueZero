import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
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
  refreshCart: (overrideGiftCode?: string) => Promise<void>;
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
  taxAmount: 0,
  totalAmount: 0,
};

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

  const handleSetGiftCode = useCallback((code: string) => {
    const clean = code.trim().toUpperCase();
    setGiftCode(clean);
    if (clean) localStorage.setItem('sc_gift_code', clean);
    else localStorage.removeItem('sc_gift_code');
  }, []);

  const refreshCart = useCallback(async (overrideGiftCode?: string) => {
    if (!user) {
      setCart(EMPTY_CART);
      return;
    }
    const activeCode = overrideGiftCode !== undefined ? overrideGiftCode : giftCode;
    setLoading(true);
    try {
      const res = await apiClient.get('/cart', {
        params: {
          ...(canteenId ? { canteenId } : {}),
          ...(activeCode ? { giftCode: activeCode } : {}),
        },
      });
      setCart(res.data.data);
      if (res.data.data?.canteenId && !canteenId) {
        setCanteenId(res.data.data.canteenId);
      }
    } catch {
      // keep existing
    } finally {
      setLoading(false);
    }
  }, [user, canteenId, giftCode]);

  useEffect(() => {
    void refreshCart();
  }, [refreshCart]);

  const addToCart = async (targetCanteenId: string, menuItemId: string, quantity = 1) => {
    try {
      const res = await apiClient.post('/cart/items', {
        canteenId: targetCanteenId,
        menuItemId,
        quantity,
      });
      setCart(res.data.data);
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
      setCart(res.data.data);
    } catch (err) {
      showToast(getErrorMessage(err), 'error');
    }
  };

  const removeItem = async (itemId: string) => {
    try {
      const res = await apiClient.delete(`/cart/items/${itemId}`);
      setCart(res.data.data);
    } catch (err) {
      showToast(getErrorMessage(err), 'error');
    }
  };

  const clearCart = async () => {
    try {
      await apiClient.delete('/cart');
      setCart(EMPTY_CART);
    } catch (err) {
      showToast(getErrorMessage(err), 'error');
    }
  };

  const totalItemsCount = cart.items.reduce((s, i) => s + i.quantity, 0);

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
