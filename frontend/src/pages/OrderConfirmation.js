import React, { useState, useEffect } from 'react';
import { useParams, useLocation, Link } from 'react-router-dom';
import { CheckCircle2, Printer, Package, ArrowRight, ShieldCheck } from 'lucide-react';
import { api, endpoints } from '../api/api';
import { formatPrice } from '../utils/currency';

const OrderConfirmation = () => {
  const { id } = useParams();
  const location = useLocation();
  const [order, setOrder] = useState(location.state?.order || null);
  const [loading, setLoading] = useState(!location.state?.order);

  useEffect(() => {
    if (!order && id) {
      api
        .get(endpoints.orders.detail(id))
        .then((res) => setOrder(res.data))
        .catch(() => {})
        .finally(() => setLoading(false));
    }
  }, [id, order]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-14 w-14 border-b-2 border-primary-600" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 py-10 px-4">
      <div className="max-w-3xl mx-auto">
        <div className="bg-white rounded-2xl shadow-strong border border-gray-100 overflow-hidden">
          {/* Success Banner */}
          <div className="bg-gradient-to-r from-emerald-600 to-teal-600 text-white px-8 py-10 text-center">
            <div className="w-16 h-16 bg-white/20 rounded-full flex items-center justify-center mx-auto mb-4">
              <CheckCircle2 size={38} className="text-white" />
            </div>
            <h1 className="text-3xl font-bold mb-2">Payment Confirmed &amp; Order Placed!</h1>
            <p className="text-emerald-100 text-sm sm:text-base">
              Thank you for shopping with us. Your order{' '}
              <span className="font-mono font-semibold text-white">#{order?.id || id}</span> is confirmed.
            </p>
          </div>

          {order && (
            <div className="p-6 sm:p-8 space-y-6">
              <div className="grid sm:grid-cols-3 gap-4 bg-gray-50 rounded-xl p-4 border border-gray-200 text-sm">
                <div>
                  <span className="text-xs text-gray-500 block">Order Number</span>
                  <span className="font-mono font-semibold text-gray-900">{order.id}</span>
                </div>
                <div>
                  <span className="text-xs text-gray-500 block">Payment Method</span>
                  <span className="font-medium text-gray-900 capitalize">
                    {(order.payment_method || 'credit_card').replace(/_/g, ' ')}
                  </span>
                </div>
                <div>
                  <span className="text-xs text-gray-500 block">Payment Status</span>
                  <span className="inline-flex items-center space-x-1 text-emerald-700 font-semibold">
                    <ShieldCheck size={14} />
                    <span>{order.payment_method === 'cash_on_delivery' ? 'Pay on Delivery' : 'Paid'}</span>
                  </span>
                </div>
              </div>

              {/* Items */}
              <div>
                <h2 className="font-semibold text-gray-900 mb-3">Items Ordered</h2>
                <div className="divide-y divide-gray-100 border border-gray-200 rounded-xl overflow-hidden">
                  {order.items.map((item, idx) => (
                    <div key={idx} className="p-4 flex items-center space-x-4 bg-white">
                      <div className="w-14 h-14 bg-gray-100 rounded-lg overflow-hidden flex items-center justify-center flex-shrink-0">
                        {item.image_url ? (
                          <img src={item.image_url} alt={item.name} className="w-full h-full object-contain" />
                        ) : (
                          <Package size={20} className="text-gray-400" />
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="font-medium text-gray-900 truncate">{item.name}</p>
                        <p className="text-xs text-gray-500">
                          Qty: {item.quantity} &middot; {formatPrice(item.price)} each
                        </p>
                      </div>
                      <span className="font-semibold text-gray-900">{formatPrice(item.subtotal)}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Totals & Address */}
              <div className="grid sm:grid-cols-2 gap-6 pt-4 border-t border-gray-200 text-sm">
                {order.shipping_address && (
                  <div>
                    <h3 className="font-semibold text-gray-900 mb-1">Delivering To</h3>
                    <p className="text-gray-600">
                      {order.shipping_address.first_name} {order.shipping_address.last_name}
                    </p>
                    <p className="text-gray-600">{order.shipping_address.address}</p>
                    <p className="text-gray-600">
                      {order.shipping_address.city}, {order.shipping_address.state}{' '}
                      {order.shipping_address.zip_code}
                    </p>
                    <p className="text-gray-500 text-xs mt-1">Phone: {order.shipping_address.phone}</p>
                  </div>
                )}

                <div className="space-y-1.5">
                  <div className="flex justify-between text-gray-600">
                    <span>Subtotal</span>
                    <span>{formatPrice(order.subtotal)}</span>
                  </div>
                  {order.discount > 0 && (
                    <div className="flex justify-between text-emerald-600 font-medium">
                      <span>Discount {order.promo_code ? `(${order.promo_code})` : ''}</span>
                      <span>-{formatPrice(order.discount)}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-gray-600">
                    <span>Tax (8%)</span>
                    <span>{formatPrice(order.tax)}</span>
                  </div>
                  <div className="flex justify-between text-gray-600">
                    <span>Shipping</span>
                    <span>{order.shipping === 0 ? 'Free' : formatPrice(order.shipping)}</span>
                  </div>
                  <div className="flex justify-between text-lg font-bold text-gray-900 pt-2 border-t border-gray-200">
                    <span>Total Paid</span>
                    <span>{formatPrice(order.total)}</span>
                  </div>
                </div>
              </div>

              {/* Actions */}
              <div className="flex flex-col sm:flex-row gap-3 pt-4 print:hidden">
                <Link to="/orders" className="btn-primary flex-1 py-3 text-center inline-flex items-center justify-center space-x-2">
                  <span>Track My Order</span>
                  <ArrowRight size={16} />
                </Link>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="btn-secondary py-3 px-5 inline-flex items-center justify-center space-x-2"
                >
                  <Printer size={16} />
                  <span>Print Receipt</span>
                </button>
                <Link to="/products" className="btn-secondary py-3 px-5 text-center">
                  Continue Shopping
                </Link>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default OrderConfirmation;
