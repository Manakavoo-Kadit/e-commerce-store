import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { X, ShoppingCart, Trash2, Plus, Minus, Tag, Truck } from 'lucide-react';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import { formatPrice } from '../utils/currency';

const CartDrawer = () => {
  const [promoInput, setPromoInput] = useState('');
  const {
    cartItems,
    isDrawerOpen,
    openDrawer,
    closeDrawer,
    removeFromCart,
    updateQuantity,
    getCartItemCount,
    getPricingSummary,
    promo,
    promoError,
    applyPromo,
    clearPromo,
  } = useCart();
  const { isAuthenticated } = useAuth();
  const navigate = useNavigate();

  const handleCheckout = () => {
    if (!isAuthenticated) {
      closeDrawer();
      navigate('/login');
      return;
    }
    closeDrawer();
    navigate('/checkout');
  };

  const handlePromoSubmit = async (e) => {
    e.preventDefault();
    await applyPromo(promoInput);
  };

  const cartItemCount = getCartItemCount();
  const { subtotal, discount, tax, shipping, total } = getPricingSummary();
  const freeShippingThreshold = 499;
  const remainingForFreeShip = Math.max(freeShippingThreshold - Math.max(subtotal - discount, 0), 0);
  const freeShipProgress = Math.min(((subtotal - discount) / freeShippingThreshold) * 100, 100);

  return (
    <>
      {/* Cart Toggle Button - Mobile */}
      <button
        onClick={openDrawer}
        className="fixed bottom-4 right-4 z-40 md:hidden bg-primary-600 text-white p-4 rounded-full shadow-strong"
        aria-label="Open shopping cart"
      >
        <ShoppingCart size={24} />
        {cartItemCount > 0 && (
          <span className="absolute -top-1 -right-1 bg-accent-600 text-white text-xs rounded-full h-5 w-5 flex items-center justify-center font-medium">
            {cartItemCount > 99 ? '99+' : cartItemCount}
          </span>
        )}
      </button>

      {/* Cart Drawer */}
      <div className={`fixed inset-0 z-50 ${isDrawerOpen ? 'block' : 'hidden'}`}>
        {/* Backdrop */}
        <div
          className="absolute inset-0 bg-black bg-opacity-50 transition-opacity"
          onClick={closeDrawer}
        />

        {/* Drawer */}
        <div
          className={`absolute right-0 top-0 h-full w-full max-w-md bg-white shadow-strong flex flex-col transform transition-transform duration-300 ${
            isDrawerOpen ? 'translate-x-0' : 'translate-x-full'
          }`}
        >
          {/* Header */}
          <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200">
            <div className="flex items-center space-x-2">
              <ShoppingCart size={20} className="text-primary-600" />
              <h2 className="text-lg font-semibold text-gray-900">
                Shopping Cart ({cartItemCount})
              </h2>
            </div>
            <button
              onClick={closeDrawer}
              className="p-2 text-gray-400 hover:text-gray-600 transition-colors rounded-lg hover:bg-gray-100"
            >
              <X size={20} />
            </button>
          </div>

          {/* Free Shipping Progress */}
          {cartItems.length > 0 && (
            <div className="px-6 py-3 bg-primary-50 border-b border-primary-100">
              <div className="flex items-center space-x-2 text-xs font-medium text-primary-800 mb-1.5">
                <Truck size={14} />
                {remainingForFreeShip === 0 || promo?.promo_code === 'FREESHIP' ? (
                  <span>You unlocked FREE shipping!</span>
                ) : (
                  <span>Add {formatPrice(remainingForFreeShip)} more for FREE shipping</span>
                )}
              </div>
              <div className="w-full bg-primary-200 rounded-full h-1.5 overflow-hidden">
                <div
                  className="bg-primary-600 h-1.5 rounded-full transition-all duration-300"
                  style={{ width: `${promo?.promo_code === 'FREESHIP' ? 100 : freeShipProgress}%` }}
                />
              </div>
            </div>
          )}

          {/* Cart Items */}
          <div className="flex-1 overflow-y-auto p-6">
            {cartItems.length === 0 ? (
              <div className="text-center py-12">
                <ShoppingCart size={48} className="mx-auto text-gray-300 mb-4" />
                <h3 className="text-lg font-medium text-gray-900 mb-2">Your cart is empty</h3>
                <p className="text-gray-500 mb-6 text-sm">Add some products to get started</p>
                <button
                  onClick={() => {
                    closeDrawer();
                    navigate('/products');
                  }}
                  className="btn-primary"
                >
                  Browse Products
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                {cartItems.map((item) => (
                  <div key={item.product_id} className="flex items-center space-x-3 p-3 bg-gray-50 rounded-xl border border-gray-100">
                    <div className="w-16 h-16 bg-white rounded-lg flex items-center justify-center overflow-hidden border border-gray-200 flex-shrink-0">
                      {item.image_url ? (
                        <img
                          src={item.image_url}
                          alt={item.name}
                          className="w-full h-full object-contain"
                        />
                      ) : (
                        <ShoppingCart size={20} className="text-gray-400" />
                      )}
                    </div>

                    <div className="flex-1 min-w-0">
                      <h4 className="text-sm font-medium text-gray-900 truncate">{item.name}</h4>
                      <p className="text-xs text-gray-500">{formatPrice(item.price)} each</p>
                      <div className="flex items-center space-x-2 mt-2">
                        <button
                          onClick={() => updateQuantity(item.product_id, item.quantity - 1)}
                          className="p-1 rounded bg-white border border-gray-200 text-gray-600 hover:bg-gray-100"
                        >
                          <Minus size={12} />
                        </button>
                        <span className="text-xs font-semibold text-gray-900 w-6 text-center">
                          {item.quantity}
                        </span>
                        <button
                          onClick={() => updateQuantity(item.product_id, item.quantity + 1)}
                          disabled={item.stock && item.quantity >= item.stock}
                          className="p-1 rounded bg-white border border-gray-200 text-gray-600 hover:bg-gray-100 disabled:opacity-40"
                        >
                          <Plus size={12} />
                        </button>
                      </div>
                    </div>

                    <div className="text-right flex flex-col items-end space-y-2">
                      <span className="text-sm font-semibold text-gray-900">
                        {formatPrice(item.subtotal)}
                      </span>
                      <button
                        onClick={() => removeFromCart(item.product_id)}
                        className="p-1 text-gray-400 hover:text-red-600 transition-colors"
                        title="Remove"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Cart Summary */}
          {cartItems.length > 0 && (
            <div className="border-t border-gray-200 p-6 bg-gray-50 space-y-4">
              {/* Promo Code */}
              <form onSubmit={handlePromoSubmit} className="flex space-x-2">
                <div className="relative flex-1">
                  <Tag size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                  <input
                    type="text"
                    value={promoInput}
                    onChange={(e) => setPromoInput(e.target.value)}
                    placeholder="Promo code (SAVE10)"
                    className="w-full pl-8 pr-3 py-1.5 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500"
                  />
                </div>
                <button type="submit" className="btn-secondary text-sm py-1.5 px-3">
                  Apply
                </button>
              </form>
              {promoError && <p className="text-xs text-red-600">{promoError}</p>}
              {promo && (
                <div className="flex items-center justify-between text-xs bg-green-50 text-green-700 px-3 py-1.5 rounded-lg border border-green-200">
                  <span>Code <strong>{promo.promo_code}</strong> applied ({promo.description})</span>
                  <button type="button" onClick={clearPromo} className="underline ml-2">Remove</button>
                </div>
              )}

              <div className="space-y-1.5 text-sm">
                <div className="flex justify-between text-gray-600">
                  <span>Subtotal</span>
                  <span>{formatPrice(subtotal)}</span>
                </div>
                {discount > 0 && (
                  <div className="flex justify-between text-green-600 font-medium">
                    <span>Discount</span>
                    <span>-{formatPrice(discount)}</span>
                  </div>
                )}
                <div className="flex justify-between text-gray-600">
                  <span>Tax (8%)</span>
                  <span>{formatPrice(tax)}</span>
                </div>
                <div className="flex justify-between text-gray-600">
                  <span>Shipping</span>
                  <span>{shipping === 0 ? 'Free' : formatPrice(shipping)}</span>
                </div>
                <div className="border-t border-gray-200 pt-2 flex justify-between text-base font-bold text-gray-900">
                  <span>Total</span>
                  <span>{formatPrice(total)}</span>
                </div>
              </div>

              <div className="space-y-2">
                <button
                  onClick={handleCheckout}
                  className="w-full btn-primary py-2.5 font-medium"
                >
                  Proceed to Checkout
                </button>
                <button
                  onClick={() => {
                    closeDrawer();
                    navigate('/cart');
                  }}
                  className="w-full btn-secondary py-2 text-sm font-medium"
                >
                  View Full Cart
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </>
  );
};

export default CartDrawer;
