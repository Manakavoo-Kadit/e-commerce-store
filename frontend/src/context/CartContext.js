import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { useAuth } from './AuthContext';
import { api, endpoints } from '../api/api';

const CartContext = createContext();

export const useCart = () => {
  const context = useContext(CartContext);
  if (!context) {
    throw new Error('useCart must be used within a CartProvider');
  }
  return context;
};

export const CartProvider = ({ children }) => {
  const [cartItems, setCartItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [promo, setPromo] = useState(null);
  const [promoError, setPromoError] = useState(null);
  const { isAuthenticated } = useAuth();

  const loadCart = useCallback(async () => {
    if (!isAuthenticated) {
      setCartItems([]);
      setPromo(null);
      return;
    }

    try {
      setLoading(true);
      const response = await api.get(endpoints.cart.get);
      setCartItems(response.data.items || []);
    } catch (error) {
      console.error('Failed to load cart:', error);
      setError('Failed to load cart');
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    if (isAuthenticated) {
      loadCart();
    } else {
      setCartItems([]);
      setPromo(null);
      setPromoError(null);
      setError(null);
    }
  }, [isAuthenticated, loadCart]);

  const applyPromo = useCallback(async (code) => {
    const trimmed = (code || '').trim();
    if (!trimmed) {
      setPromo(null);
      setPromoError('Please enter a promo code');
      return { success: false, error: 'Please enter a promo code' };
    }
    try {
      setPromoError(null);
      const response = await api.post(endpoints.cart.validatePromo, { code: trimmed });
      setPromo(response.data);
      return { success: true, data: response.data };
    } catch (err) {
      const msg = err.response?.data?.detail || 'Invalid promo code';
      setPromo(null);
      setPromoError(msg);
      return { success: false, error: msg };
    }
  }, []);

  const clearPromo = useCallback(() => {
    setPromo(null);
    setPromoError(null);
  }, []);

  // Re-validate promo if cart items change
  useEffect(() => {
    if (promo?.promo_code && isAuthenticated && cartItems.length > 0) {
      applyPromo(promo.promo_code);
    } else if (cartItems.length === 0 && promo) {
      setPromo(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cartItems]);

  const addToCart = async (productId, quantity = 1, openDrawerOnAdd = false) => {
    try {
      setError(null);
      const response = await api.post(endpoints.cart.add, { product_id: productId, quantity });
      setCartItems(response.data.items || []);
      if (openDrawerOnAdd) {
        setIsDrawerOpen(true);
      }
      return { success: true };
    } catch (error) {
      const errorMessage = error.response?.data?.detail || 'Failed to add item to cart';
      setError(errorMessage);
      return { success: false, error: errorMessage };
    }
  };

  const removeFromCart = async (productId) => {
    try {
      setError(null);
      await api.delete(endpoints.cart.remove(productId));
      setCartItems((prev) => prev.filter((item) => item.product_id !== productId));
      return { success: true };
    } catch (error) {
      const errorMessage = error.response?.data?.detail || 'Failed to remove item from cart';
      setError(errorMessage);
      return { success: false, error: errorMessage };
    }
  };

  const updateQuantity = async (productId, quantity) => {
    if (quantity <= 0) {
      return removeFromCart(productId);
    }

    try {
      setError(null);
      const response = await api.put(endpoints.cart.update(productId), { quantity });
      setCartItems(response.data.items || []);
      return { success: true };
    } catch (error) {
      const errorMessage = error.response?.data?.detail || 'Failed to update quantity';
      setError(errorMessage);
      return { success: false, error: errorMessage };
    }
  };

  const clearCart = async () => {
    try {
      setError(null);
      await api.delete(endpoints.cart.clear);
      setCartItems([]);
      setPromo(null);
      setPromoError(null);
      return { success: true };
    } catch (error) {
      const errorMessage = error.response?.data?.detail || 'Failed to clear cart';
      setError(errorMessage);
      return { success: false, error: errorMessage };
    }
  };

  const resetLocalCart = () => {
    setCartItems([]);
    setPromo(null);
    setPromoError(null);
    setError(null);
  };

  const getCartTotal = () => {
    return Math.round(cartItems.reduce((total, item) => total + item.subtotal, 0) * 100) / 100;
  };

  const getCartItemCount = () => {
    return cartItems.reduce((total, item) => total + item.quantity, 0);
  };

  const getCartItem = (productId) => {
    return cartItems.find((item) => item.product_id === productId);
  };

  const getPricingSummary = () => {
    const subtotal = getCartTotal();
    const discount = promo?.discount ? Math.min(promo.discount, subtotal) : 0;
    const discountedSubtotal = Math.max(subtotal - discount, 0);
    const tax = Math.round(discountedSubtotal * 0.08 * 100) / 100;
    const freeShipPromo = promo?.promo_code === 'FREESHIP';
    const shipping = subtotal <= 0 || discountedSubtotal >= 499 || freeShipPromo ? 0 : 49;
    const total = Math.round((discountedSubtotal + tax + shipping) * 100) / 100;
    return { subtotal, discount, tax, shipping, total };
  };

  const clearError = () => {
    setError(null);
  };

  const value = {
    cartItems,
    loading,
    error,
    isDrawerOpen,
    openDrawer: () => setIsDrawerOpen(true),
    closeDrawer: () => setIsDrawerOpen(false),
    promo,
    promoError,
    applyPromo,
    clearPromo,
    loadCart,
    addToCart,
    removeFromCart,
    updateQuantity,
    clearCart,
    resetLocalCart,
    getCartTotal,
    getCartItemCount,
    getCartItem,
    getPricingSummary,
    clearError,
    isEmpty: cartItems.length === 0,
  };

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
};
