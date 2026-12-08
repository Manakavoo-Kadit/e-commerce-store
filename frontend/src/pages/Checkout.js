import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CreditCard,
  Truck,
  CheckCircle2,
  Tag,
  AlertCircle,
  Smartphone,
  Banknote,
  MapPin,
  Lock,
} from 'lucide-react';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import { api, endpoints } from '../api/api';
import { formatPrice } from '../utils/currency';

const Checkout = () => {
  const { user, isAuthenticated } = useAuth();
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [paymentStage, setPaymentStage] = useState('');
  const [submitError, setSubmitError] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('upi');
  const [promoInput, setPromoInput] = useState('');
  const [savedAddresses, setSavedAddresses] = useState([]);
  const [selectedAddressId, setSelectedAddressId] = useState(null);
  const [formData, setFormData] = useState({
    firstName: user?.first_name || '',
    lastName: user?.last_name || '',
    email: user?.email || '',
    address: '',
    city: '',
    state: '',
    zipCode: '',
    phone: '',
  });

  useEffect(() => {
    if (user) {
      setFormData((prev) => ({
        ...prev,
        firstName: prev.firstName || user.first_name || '',
        lastName: prev.lastName || user.last_name || '',
        email: prev.email || user.email || '',
      }));
    }
  }, [user]);

  useEffect(() => {
    if (!isAuthenticated) return;
    api
      .get(endpoints.auth.addresses)
      .then((res) => {
        const list = res.data || [];
        setSavedAddresses(list);
        const def = list.find((a) => a.is_default) || list[0];
        if (def) {
          setSelectedAddressId(def.id);
          setFormData((prev) => ({
            ...prev,
            firstName: def.first_name,
            lastName: def.last_name,
            address: def.address,
            city: def.city,
            state: def.state,
            zipCode: def.zip_code,
            phone: def.phone,
          }));
        }
      })
      .catch(() => {});
  }, [isAuthenticated]);

  const {
    cartItems,
    resetLocalCart,
    getPricingSummary,
    promo,
    promoError,
    applyPromo,
    clearPromo,
  } = useCart();
  const navigate = useNavigate();

  const { subtotal, discount, tax, shipping, total } = getPricingSummary();

  const handleSelectSavedAddress = (addr) => {
    setSelectedAddressId(addr.id);
    setFormData((prev) => ({
      ...prev,
      firstName: addr.first_name,
      lastName: addr.last_name,
      address: addr.address,
      city: addr.city,
      state: addr.state,
      zipCode: addr.zip_code,
      phone: addr.phone,
    }));
  };

  const handleInputChange = (e) => {
    setSelectedAddressId(null);
    setFormData({
      ...formData,
      [e.target.name]: e.target.value,
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitError('');
    if (step === 1) {
      setStep(2);
      return;
    }

    setLoading(true);
    setPaymentStage(
      paymentMethod === 'cash_on_delivery'
        ? 'Confirming your order...'
        : 'Processing payment securely...'
    );

    try {
      // Brief visual payment processing feedback
      await new Promise((resolve) => setTimeout(resolve, 900));

      const orderData = {
        shipping_address: {
          first_name: formData.firstName.trim(),
          last_name: formData.lastName.trim(),
          address: formData.address.trim(),
          city: formData.city.trim(),
          state: formData.state.trim(),
          zip_code: formData.zipCode.trim(),
          country: 'India',
          phone: formData.phone.trim(),
        },
        payment_method: paymentMethod,
        promo_code: promo?.promo_code || null,
      };

      const res = await api.post(endpoints.orders.create, orderData);
      resetLocalCart();
      navigate(`/order-confirmation/${res.data.id}`, { state: { order: res.data } });
    } catch (error) {
      console.error('Failed to create order:', error);
      setSubmitError(
        error.response?.data?.detail || 'Failed to place order. Please review your details and try again.'
      );
    } finally {
      setLoading(false);
      setPaymentStage('');
    }
  };

  if (cartItems.length === 0) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center px-4">
        <div className="text-center bg-white rounded-2xl shadow-soft p-10 max-w-md w-full">
          <h2 className="text-2xl font-bold text-gray-900 mb-2">Your cart is empty</h2>
          <p className="text-gray-600 mb-6">Add items to your cart before checking out.</p>
          <button onClick={() => navigate('/products')} className="btn-primary">
            Browse Products
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 py-8 relative">
      {/* Payment Processing Overlay */}
      {loading && (
        <div className="fixed inset-0 z-[80] bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl p-8 max-w-sm w-full text-center shadow-strong space-y-4">
            <div className="w-14 h-14 border-4 border-primary-600 border-t-transparent rounded-full animate-spin mx-auto" />
            <h3 className="text-lg font-bold text-gray-900">{paymentStage}</h3>
            <p className="text-sm text-gray-500">Please do not close or refresh this window.</p>
          </div>
        </div>
      )}

      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between mb-8 gap-4">
          <h1 className="text-3xl font-bold text-gray-900">Checkout</h1>
          <div className="flex items-center space-x-3 text-sm">
            <span className={`flex items-center space-x-1.5 font-medium ${step >= 1 ? 'text-primary-600' : 'text-gray-400'}`}>
              <Truck size={16} />
              <span>1. Shipping</span>
            </span>
            <span className="text-gray-300">&rarr;</span>
            <span className={`flex items-center space-x-1.5 font-medium ${step >= 2 ? 'text-primary-600' : 'text-gray-400'}`}>
              <CreditCard size={16} />
              <span>2. Payment &amp; Review</span>
            </span>
          </div>
        </div>

        {submitError && (
          <div className="mb-6 bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl flex items-center space-x-2 text-sm">
            <AlertCircle size={18} className="flex-shrink-0" />
            <span>{submitError}</span>
          </div>
        )}

        <div className="grid lg:grid-cols-3 gap-8">
          <div className="lg:col-span-2">
            <form onSubmit={handleSubmit} className="space-y-6">
              {step === 1 && (
                <div className="bg-white rounded-2xl shadow-soft border border-gray-100 p-6 space-y-5">
                  <h2 className="text-xl font-semibold text-gray-900">Shipping Information</h2>

                  {/* Saved Addresses Picker */}
                  {savedAddresses.length > 0 && (
                    <div>
                      <div className="flex items-center space-x-1.5 text-xs font-semibold uppercase tracking-wide text-gray-500 mb-2">
                        <MapPin size={13} />
                        <span>Saved Addresses</span>
                      </div>
                      <div className="grid sm:grid-cols-2 gap-3">
                        {savedAddresses.map((addr) => (
                          <button
                            key={addr.id}
                            type="button"
                            onClick={() => handleSelectSavedAddress(addr)}
                            className={`text-left p-3 rounded-xl border text-xs transition-all ${
                              selectedAddressId === addr.id
                                ? 'border-primary-600 bg-primary-50/60 ring-1 ring-primary-500'
                                : 'border-gray-200 hover:bg-gray-50'
                            }`}
                          >
                            <div className="font-bold text-gray-800 mb-0.5">{addr.label}</div>
                            <div className="text-gray-700">{addr.first_name} {addr.last_name}</div>
                            <div className="text-gray-500 truncate">{addr.address}, {addr.city}</div>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-gray-600 mb-1">First Name *</label>
                      <input
                        type="text"
                        name="firstName"
                        value={formData.firstName}
                        onChange={handleInputChange}
                        required
                        className="input-field"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-gray-600 mb-1">Last Name *</label>
                      <input
                        type="text"
                        name="lastName"
                        value={formData.lastName}
                        onChange={handleInputChange}
                        required
                        className="input-field"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-gray-600 mb-1">Email *</label>
                      <input
                        type="email"
                        name="email"
                        value={formData.email}
                        onChange={handleInputChange}
                        required
                        className="input-field"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-gray-600 mb-1">Phone *</label>
                      <input
                        type="tel"
                        name="phone"
                        value={formData.phone}
                        onChange={handleInputChange}
                        required
                        className="input-field"
                      />
                    </div>
                    <div className="md:col-span-2">
                      <label className="block text-xs font-medium text-gray-600 mb-1">Street Address *</label>
                      <input
                        type="text"
                        name="address"
                        value={formData.address}
                        onChange={handleInputChange}
                        required
                        className="input-field"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-gray-600 mb-1">City *</label>
                      <input
                        type="text"
                        name="city"
                        value={formData.city}
                        onChange={handleInputChange}
                        required
                        className="input-field"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-gray-600 mb-1">State *</label>
                      <input
                        type="text"
                        name="state"
                        value={formData.state}
                        onChange={handleInputChange}
                        required
                        className="input-field"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-gray-600 mb-1">PIN Code *</label>
                      <input
                        type="text"
                        name="zipCode"
                        value={formData.zipCode}
                        onChange={handleInputChange}
                        required
                        className="input-field"
                      />
                    </div>
                  </div>
                </div>
              )}

              {step === 2 && (
                <div className="bg-white rounded-2xl shadow-soft border border-gray-100 p-6 space-y-5">
                  <div className="bg-gray-50 rounded-xl p-4 border border-gray-200 text-sm">
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-semibold text-gray-800">Delivering To:</span>
                      <button
                        type="button"
                        onClick={() => setStep(1)}
                        className="text-primary-600 hover:underline text-xs font-medium"
                      >
                        Edit
                      </button>
                    </div>
                    <p className="text-gray-600">
                      {formData.firstName} {formData.lastName} &middot; {formData.phone}
                    </p>
                    <p className="text-gray-600">
                      {formData.address}, {formData.city}, {formData.state} - {formData.zipCode}
                    </p>
                  </div>

                  <div>
                    <h2 className="text-xl font-semibold text-gray-900 mb-3">Select Payment Method</h2>
                    <div className="grid sm:grid-cols-3 gap-3 mb-4">
                      {[
                        { id: 'upi', label: 'UPI / QR', icon: Smartphone },
                        { id: 'credit_card', label: 'Card', icon: CreditCard },
                        { id: 'cash_on_delivery', label: 'Cash on Delivery', icon: Banknote },
                      ].map(({ id, label, icon: Icon }) => (
                        <button
                          key={id}
                          type="button"
                          onClick={() => setPaymentMethod(id)}
                          className={`p-3.5 rounded-xl border text-sm font-medium flex items-center justify-center space-x-2 transition-all ${
                            paymentMethod === id
                              ? 'border-primary-600 bg-primary-50 text-primary-700 ring-1 ring-primary-500'
                              : 'border-gray-200 text-gray-700 hover:bg-gray-50'
                          }`}
                        >
                          <Icon size={17} />
                          <span>{label}</span>
                          {paymentMethod === id && <CheckCircle2 size={15} />}
                        </button>
                      ))}
                    </div>

                    <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 text-sm text-emerald-800 flex items-center space-x-2.5">
                      <Lock size={17} className="flex-shrink-0" />
                      <span>
                        {paymentMethod === 'cash_on_delivery'
                          ? 'Pay conveniently with cash or UPI when your order arrives.'
                          : '256-bit encrypted simulated checkout — click Pay & Place Order to complete instantly.'}
                      </span>
                    </div>
                  </div>
                </div>
              )}

              <div className="flex justify-between">
                {step > 1 && (
                  <button
                    type="button"
                    onClick={() => setStep(step - 1)}
                    className="btn-secondary"
                  >
                    Back
                  </button>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="btn-primary ml-auto px-8 py-3 font-semibold"
                >
                  {step === 1
                    ? 'Continue to Payment'
                    : paymentMethod === 'cash_on_delivery'
                    ? `Place Order (${formatPrice(total)})`
                    : `Pay ${formatPrice(total)} & Place Order`}
                </button>
              </div>
            </form>
          </div>

          {/* Order Summary */}
          <div className="lg:col-span-1">
            <div className="bg-white rounded-2xl shadow-soft border border-gray-100 p-6 sticky top-28 space-y-5">
              <h2 className="text-xl font-semibold text-gray-900">Order Summary</h2>

              <div className="space-y-3 max-h-64 overflow-y-auto pr-1">
                {cartItems.map((item) => (
                  <div key={item.product_id} className="flex items-center space-x-3">
                    <div className="w-12 h-12 bg-gray-100 rounded-lg flex items-center justify-center overflow-hidden border border-gray-200 flex-shrink-0">
                      {item.image_url ? (
                        <img src={item.image_url} alt={item.name} className="w-full h-full object-contain" />
                      ) : (
                        <span className="text-gray-400 text-sm">📦</span>
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <h4 className="text-sm font-medium text-gray-900 truncate">{item.name}</h4>
                      <p className="text-xs text-gray-500">Qty: {item.quantity}</p>
                    </div>
                    <span className="text-sm font-semibold text-gray-900">
                      {formatPrice(item.subtotal)}
                    </span>
                  </div>
                ))}
              </div>

              <div className="border-t border-gray-100 pt-4">
                <div className="flex space-x-2">
                  <div className="relative flex-1">
                    <Tag size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                    <input
                      type="text"
                      value={promoInput}
                      onChange={(e) => setPromoInput(e.target.value)}
                      placeholder="Promo code"
                      className="input-field pl-8 text-sm"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => applyPromo(promoInput)}
                    className="btn-secondary text-sm"
                  >
                    Apply
                  </button>
                </div>
                {promoError && <p className="text-xs text-red-600 mt-1.5">{promoError}</p>}
                {promo && (
                  <div className="flex items-center justify-between text-xs bg-green-50 text-green-700 px-3 py-1.5 rounded-lg border border-green-200 mt-2">
                    <span><strong>{promo.promo_code}</strong> applied</span>
                    <button type="button" onClick={clearPromo} className="underline">Remove</button>
                  </div>
                )}
              </div>

              <div className="border-t border-gray-200 pt-4 space-y-2 text-sm">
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
                <div className="border-t border-gray-200 pt-2">
                  <div className="flex justify-between text-lg font-bold text-gray-900">
                    <span>Total</span>
                    <span>{formatPrice(total)}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Checkout;
