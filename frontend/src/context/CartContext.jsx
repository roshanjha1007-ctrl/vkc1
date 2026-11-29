import React, { createContext, useContext, useEffect, useState } from 'react';

const CartContext = createContext(null);
const STORAGE_KEY = 'bulksetu_cart_v1';

export function quantityIncrement(product) {
  const configured = Number(product?.quantityIncrement);
  if (Number.isInteger(configured) && configured > 0) return configured;
  const match = String(product?.packSize || '').match(/^\s*(\d+(?:\.\d+)?)\s*(kg|kgs|l|litre|litres)?\b/i);
  const packUnit = match?.[2]?.toLowerCase();
  const unit = String(product?.unit || '').toLowerCase();
  if (match && (!packUnit || (unit === 'kg' && ['kg', 'kgs'].includes(packUnit)) || (unit === 'litre' && ['l', 'litre', 'litres'].includes(packUnit)))) {
    const size = Number(match[1]);
    if (Number.isInteger(size) && size > 0) return size;
  }
  return 1;
}

export function normalizeCartQuantity(product, requested, available = Number(product?.stockQty)) {
  const step = quantityIncrement(product);
  const min = Number(product?.moq || 1);
  const stock = Number(available || 0);
  if (stock < min) return 0;
  const value = Number(requested);
  const safe = Number.isFinite(value) ? value : min;
  const max = min + Math.floor((stock - min) / step) * step;
  return Math.min(max, Math.max(min, min + Math.round((safe - min) / step) * step));
}

export function resolveClientSlabPrice(product, qty) {
  const slabs = [...(product.priceSlabs || [])].sort((a, b) => Number(a.minQty) - Number(b.minQty));
  if (!slabs.length || Number(slabs[0].minQty) !== Number(product.moq)) return null;
  for (let i = 0; i < slabs.length; i += 1) {
    const slab = slabs[i];
    if (!Number.isInteger(Number(slab.minQty)) || !Number.isFinite(Number(slab.price)) || Number(slab.price) <= 0) return null;
    if (i < slabs.length - 1) {
      if (!Number.isInteger(Number(slab.maxQty)) || Number(slab.maxQty) < Number(slab.minQty) || Number(slabs[i + 1].minQty) !== Number(slab.maxQty) + 1) return null;
    } else if (slab.maxQty !== null && slab.maxQty !== undefined) return null;
  }
  slabs.reverse();
  for (const s of slabs) {
    const okMin = qty >= s.minQty;
    const okMax = s.maxQty === null || s.maxQty === undefined || qty <= s.maxQty;
    if (okMin && okMax) return s.price;
  }
  return null;
}

export function CartProvider({ children }) {
  const [items, setItems] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    } catch {
      return [];
    }
  });

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  }, [items]);

  const addToCart = (product, quantity) => {
    const available = Math.max(0, Number(product.stockQty) || 0);
    if (available < Number(product.moq)) return;
    const safeQty = normalizeCartQuantity(product, quantity, available);
    setItems((prev) => {
      const idx = prev.findIndex((i) => i.product._id === product._id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { product, quantity: normalizeCartQuantity(product, next[idx].quantity + safeQty, available) };
        return next;
      }
      return [...prev, { product, quantity: safeQty }];
    });
  };

  const updateQty = (productId, newQty) => {
    setItems((prev) =>
      prev.map((i) =>
        i.product._id === productId
          ? {
              ...i,
              quantity: normalizeCartQuantity(i.product, newQty),
            }
          : i
      )
    );
  };

  const removeFromCart = (productId) => {
    setItems((prev) => prev.filter((i) => i.product._id !== productId));
  };

  const clearCart = () => setItems([]);

  return (
    <CartContext.Provider
      value={{ items, addToCart, updateQty, removeFromCart, clearCart, count: items.length }}
    >
      {children}
    </CartContext.Provider>
  );
}

export const useCart = () => useContext(CartContext);
