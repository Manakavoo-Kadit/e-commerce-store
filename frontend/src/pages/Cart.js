import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Trash2, Plus, Minus, ShoppingBag, Tag, Truck } from 'lucide-react';
import { useCart } from '../context/CartContext';
import { formatPrice } from '../utils/currency';

const Cart = () => {
  const [promoInput, setPromoInput] = useState('');
  const {
    cartItems,
    removeFromCart,
    updateQuantity,
    clearCart,
    getPricingSummary,
    promo,
    promoError,
    applyPromo,
    clearPromo,
    error,
  } = useCart();
  const navigate = useNavigate();

  const { subtotal, discount, tax, shipping, total } = getPricingSummary();
  const remainingForFreeShip = Math.max(499 - Math.max(subtotal - discount, 0), 0);
  const freeShipProgress = Math.min(((subtotal - discount) / 499) * 100, 100);

  const handleApplyPromo = async (e) => {
    e.preventDefault();
    await applyPromo(promoInput);
  };

  if (cartItems.length === 0) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center px-4">
        <div className="text-center bg-white rounded-2xl shadow-soft p-10 max-w-md w-full">
          <ShoppingBag size={64} className="mx-auto text-gray-300 mb-4" />
          <h2 className="text-2xl font-bold text-gray-900 mb-2">Your cart is empty</h2>
          <p className="text-gray-600 mb-6">Add some products to get started</p>
          <Link to="/products" className="btn-primary inline-block px-6 py-2.5">
            Browse Products
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 py-8">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <h1 className="text-3xl font-bold text-gray-900 mb-6">Shopping Cart</h1>

        {error && (
          <div className="mb-6 bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl text-sm">
            {error}
          </div>
        )}

        <div className="grid lg:grid-cols-3 gap-8">
          {/* Cart Items */}
          <div className="lg:col-span-2 space-y-4">
            {/* Free shipping bar */}
            <div className="bg-white rounded-2xl shadow-soft border border-gray-100 p-4">
              <div className="flex items-center space-x-2 text-sm font-medium text-primary-800 mb-2">
                <Truck size={16} />
                {remainingForFreeShip === 0 || promo?.promo_code === 'FREESHIP' ? (
                  <span>You unlocked FREE shipping!</span>
                ) : (
                  <span>Spend {formatPrice(remainingForFreeShip)} more to unlock FREE shipping</span>
                )}
              </div>
              <div className="w-full bg-gray-200 rounded-full h-2 overflow-hidden">
                <div
                  className="bg-primary-600 h-2 rounded-full transition-all duration-300"
                  style={{ width: `${promo?.promo_code === 'FREESHIP' ? 100 : freeShipProgress}%` }}
                />
              </div>
            </div>

            <div className="bg-white rounded-2xl shadow-soft border border-gray-100 overflow-hidden">
              <div className="p-6 border-b border-gray-200 flex items-center justify-between">
                <h2 className="text-lg font-semibold text-gray-900">
                  Cart Items ({cartItems.reduce((sum, i) => sum + i.quantity, 0)})
                </h2>
                <button
                  onClick={clearCart}
                  className="text-sm text-accent-600 hover:text-accent-700 font-medium"
                >
                  Clear Cart
                </button>
              </div>

              <div className="divide-y divide-gray-200">
                {cartItems.map((item) => (
                  <div key={item.product_id} className="p-6 flex flex-col sm:flex-row sm:items-center gap-4">
                    <div className="w-20 h-20 bg-gray-100 rounded-xl flex items-center justify-center overflow-hidden border border-gray-200 flex-shrink-0">
                      {item.image_url ? (
                        <img
                          src={item.image_url}
                          alt={item.name}
                          className="w-full h-full object-contain"
                        />
                      ) : (
                        <span className="text-gray-400 text-lg">📦</span>
                      )}
                    </div>

                    <div className="flex-1 min-w-0">
                      <Link
                        to={`/products/${item.product_id}`}
                        className="text-lg font-medium text-gray-900 hover:text-primary-600 truncate block"
                      >
                        {item.name}
                      </Link>
                      <p className="text-sm text-gray-500">{formatPrice(item.price)} each</p>
                      {item.stock !== undefined && item.stock <= 5 && (
                        <p className="text-xs text-yellow-700 mt-0.5">Only {item.stock} left in stock</p>
                      )}
                    </div>

                    <div className="flex items-center space-x-2">
                      <button
                        onClick={() => updateQuantity(item.product_id, item.quantity - 1)}
                        className="p-1.5 rounded-lg border border-gray-200 text-gray-600 hover:bg-gray-100"
                      >
                        <Minus size={15} />
                      </button>
                      <span className="text-base font-semibold text-gray-900 w-10 text-center">
                        {item.quantity}
                      </span>
                      <button
                        onClick={() => updateQuantity(item.product_id, item.quantity + 1)}
                        disabled={item.stock && item.quantity >= item.stock}
                        className="p-1.5 rounded-lg border border-gray-200 text-gray-600 hover:bg-gray-100 disabled:opacity-40"
                      >
                        <Plus size={15} />
                      </button>
                    </div>

                    <div className="text-right min-w-[85px]">
                      <p className="text-lg font-semibold text-gray-900">
                        {formatPrice(item.subtotal)}
                      </p>
                    </div>

                    <button
                      onClick={() => removeFromCart(item.product_id)}
                      className="p-2 text-gray-400 hover:text-accent-600 transition-colors"
                      title="Remove item"
                    >
                      <Trash2 size={18} />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Order Summary */}
          <div className="lg:col-span-1">
            <div className="bg-white rounded-2xl shadow-soft border border-gray-100 p-6 sticky top-28 space-y-5">
              <h2 className="text-lg font-semibold text-gray-900">Order Summary</h2>

              {/* Promo Code */}
              <form onSubmit={handleApplyPromo} className="space-y-2">
                <label className="block text-xs font-medium text-gray-600 uppercase tracking-wide">
                  Promo Code
                </label>
                <div className="flex space-x-2">
                  <div className="relative flex-1">
                    <Tag size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                    <input
                      type="text"
                      value={promoInput}
                      onChange={(e) => setPromoInput(e.target.value)}
                      placeholder="SAVE10, WELCOME15, FREESHIP"
                      className="input-field pl-8 text-sm"
                    />
                  </div>
                  <button type="submit" className="btn-secondary text-sm">
                    Apply
                  </button>
                </div>
                {promoError && <p className="text-xs text-red-600">{promoError}</p>}
                {promo && (
                  <div className="flex items-center justify-between text-xs bg-green-50 text-green-700 px-3 py-2 rounded-lg border border-green-200">
                    <span>
                      <strong>{promo.promo_code}</strong> &middot; {promo.description}
                    </span>
                    <button type="button" onClick={clearPromo} className="underline ml-2">
                      Remove
                    </button>
                  </div>
                )}
              </form>

              <div className="space-y-2.5 text-sm border-t border-gray-100 pt-4">
                <div className="flex justify-between text-gray-600">
                  <span>Subtotal</span>
                  <span>{formatPrice(subtotal)}</span>
                </div>
                {discount > 0 && (
                  <div className="flex justify-between text-green-600 font-medium">
                    <span>Promo Discount</span>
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
                <div className="border-t border-gray-200 pt-3 flex justify-between text-lg font-bold text-gray-900">
                  <span>Total</span>
                  <span>{formatPrice(total)}</span>
                </div>
              </div>

              <div className="space-y-2.5">
                <button
                  onClick={() => navigate('/checkout')}
                  className="w-full btn-primary py-3 text-base font-semibold"
                >
                  Proceed to Checkout
                </button>
                <Link
                  to="/products"
                  className="w-full btn-secondary py-2.5 text-sm font-medium text-center block"
                >
                  Continue Shopping
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Cart;
