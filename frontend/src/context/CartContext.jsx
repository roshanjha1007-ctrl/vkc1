import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, Check, X } from 'lucide-react';
import { addProductToItems, getCartCount } from '../utils/cartAdd';

const CartContext = createContext(null);
const STORAGE_KEY = 'bulksetu_cart_v1';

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
  if (Number(qty) < Number(product.moq)) {
    const basePrice = Number(product.basePrice);
    return Number.isFinite(basePrice) && basePrice > 0 ? basePrice : Number(slabs[0].price);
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
  const [toast, setToast] = useState(null);
  const itemsRef = useRef(items);
  const toastTimer = useRef(null);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  }, [items]);

  useEffect(() => () => clearTimeout(toastTimer.current), []);

  const addToCart = (product, quantity) => {
    const result = addProductToItems(itemsRef.current, product, quantity);
    if (result.error) return result;
    itemsRef.current = result.items;
    setItems(result.items);
    setToast({ message: `${product.name} added to cart successfully.` });
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 4500);
    return { error: '' };
  };

  const notifyCartError = (message) => {
    setToast({ message, error: true });
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 5000);
  };

  const updateQty = (productId, newQty) => {
    const next = itemsRef.current.map((item) => item.product._id === productId
      ? { ...item, quantity: newQty }
      : item);
    itemsRef.current = next;
    setItems(next);
  };

  const removeFromCart = (productId) => {
    const next = itemsRef.current.filter((item) => item.product._id !== productId);
    itemsRef.current = next;
    setItems(next);
  };

  const clearCart = () => {
    itemsRef.current = [];
    setItems([]);
  };

  return (
    <CartContext.Provider
      value={{ items, addToCart, notifyCartError, updateQty, removeFromCart, clearCart, count: getCartCount(items) }}
    >
      {children}
      {toast && (
        <div className={`cart-toast${toast.error ? ' cart-toast-error' : ''}`} role={toast.error ? 'alert' : 'status'} aria-live={toast.error ? 'assertive' : 'polite'}>
          <span className="cart-toast-check" aria-hidden="true">
            {toast.error ? <AlertCircle size={14} strokeWidth={2.4} /> : <Check size={14} strokeWidth={2.6} />}
          </span>
          <span>{toast.message}</span>
          <Link to="/cart" onClick={() => setToast(null)}>View cart</Link>
          <button type="button" aria-label="Dismiss notification" onClick={() => setToast(null)}>
            <X size={16} />
          </button>
        </div>
      )}
    </CartContext.Provider>
  );
}

export const useCart = () => useContext(CartContext);
