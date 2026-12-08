import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Package, Truck, XCircle, CheckCircle2, Clock, RotateCcw } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api, endpoints } from '../api/api';
import { formatPrice } from '../utils/currency';

const Orders = () => {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [trackingOrderId, setTrackingOrderId] = useState(null);
  const [trackingInfo, setTrackingInfo] = useState(null);
  const [trackingLoading, setTrackingLoading] = useState(false);
  const [confirmCancelId, setConfirmCancelId] = useState(null);
  const [cancellingId, setCancellingId] = useState(null);
  const [returnOrderId, setReturnOrderId] = useState(null);
  const [returnReason, setReturnReason] = useState('');
  const [submittingReturn, setSubmittingReturn] = useState(false);
  const { isAuthenticated } = useAuth();
  const { showToast } = useToast();

  useEffect(() => {
    if (isAuthenticated) {
      loadOrders();
    } else {
      setLoading(false);
    }
  }, [isAuthenticated]);

  const loadOrders = async () => {
    try {
      setLoading(true);
      const response = await api.get(endpoints.orders.list);
      setOrders(response.data.orders || []);
    } catch (error) {
      console.error('Failed to load orders:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleTrackOrder = async (orderId) => {
    if (trackingOrderId === orderId) {
      setTrackingOrderId(null);
      setTrackingInfo(null);
      return;
    }

    setTrackingOrderId(orderId);
    setTrackingLoading(true);
    try {
      const res = await api.get(endpoints.orders.tracking(orderId));
      setTrackingInfo(res.data);
    } catch {
      setTrackingInfo(null);
    } finally {
      setTrackingLoading(false);
    }
  };

  const handleCancelOrder = async (orderId) => {
    setCancellingId(orderId);
    try {
      await api.post(endpoints.orders.cancel(orderId));
      setConfirmCancelId(null);
      showToast(`Order #${orderId} cancelled and inventory restored`, 'info');
      await loadOrders();
      if (trackingOrderId === orderId) {
        const res = await api.get(endpoints.orders.tracking(orderId));
        setTrackingInfo(res.data);
      }
    } catch (error) {
      showToast(error.response?.data?.detail || 'Could not cancel order', 'error');
    } finally {
      setCancellingId(null);
    }
  };

  const handleRequestReturn = async (e, orderId) => {
    e.preventDefault();
    setSubmittingReturn(true);
    try {
      await api.post(endpoints.orders.returnOrder(orderId), { reason: returnReason });
      setReturnOrderId(null);
      setReturnReason('');
      showToast('Return request submitted successfully', 'success');
      await loadOrders();
    } catch (error) {
      showToast(error.response?.data?.detail || 'Could not submit return request', 'error');
    } finally {
      setSubmittingReturn(false);
    }
  };

  const getStatusBadge = (status) => {
    const statusConfig = {
      pending: { color: 'bg-yellow-100 text-yellow-800 border-yellow-200', label: 'Pending' },
      processing: { color: 'bg-blue-100 text-blue-800 border-blue-200', label: 'Processing' },
      shipped: { color: 'bg-purple-100 text-purple-800 border-purple-200', label: 'Shipped' },
      delivered: { color: 'bg-green-100 text-green-800 border-green-200', label: 'Delivered' },
      cancelled: { color: 'bg-red-100 text-red-800 border-red-200', label: 'Cancelled' },
      return_requested: { color: 'bg-orange-100 text-orange-800 border-orange-200', label: 'Return Requested' },
      returned: { color: 'bg-gray-100 text-gray-800 border-gray-200', label: 'Returned' },
    };

    const config = statusConfig[status] || statusConfig.pending;
    return (
      <span className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-medium border ${config.color}`}>
        {config.label}
      </span>
    );
  };

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center px-4">
        <div className="text-center bg-white rounded-2xl shadow-soft p-10 max-w-md w-full">
          <h2 className="text-2xl font-bold text-gray-900 mb-2">Please sign in</h2>
          <p className="text-gray-600 mb-6">You need to be signed in to view your orders</p>
          <Link to="/login" className="btn-primary">Sign In</Link>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 py-8">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-4 animate-pulse">
          <div className="h-8 bg-gray-200 rounded w-40 mb-6" />
          {[1, 2].map((i) => (
            <div key={i} className="bg-white rounded-2xl p-6 h-48 border border-gray-100" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 py-8">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        <h1 className="text-3xl font-bold text-gray-900 mb-6">My Orders</h1>

        {orders.length === 0 ? (
          <div className="bg-white rounded-2xl shadow-soft text-center py-16 px-4">
            <Package size={56} className="mx-auto text-gray-300 mb-4" />
            <h3 className="text-xl font-semibold text-gray-900 mb-2">No orders yet</h3>
            <p className="text-gray-600 mb-6">Start shopping to see your order history here</p>
            <Link to="/products" className="btn-primary">Browse Products</Link>
          </div>
        ) : (
          <div className="space-y-6">
            {orders.map((order) => (
              <div
                key={order.id}
                className="bg-white rounded-2xl shadow-soft border border-gray-200 overflow-hidden"
              >
                <div className="p-6 border-b border-gray-100 bg-gradient-to-r from-gray-50 to-white flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <div className="flex items-center space-x-3">
                      <h3 className="text-lg font-semibold text-gray-900">Order #{order.id}</h3>
                      {getStatusBadge(order.status)}
                    </div>
                    <p className="text-sm text-gray-500 mt-1">
                      Placed on {new Date(order.created_at).toLocaleDateString()}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleTrackOrder(order.id)}
                      className="btn-secondary text-sm inline-flex items-center space-x-1.5"
                    >
                      <Truck size={15} />
                      <span>{trackingOrderId === order.id ? 'Hide Tracking' : 'Track Order'}</span>
                    </button>

                    {(order.status === 'pending' || order.status === 'processing') && (
                      confirmCancelId === order.id ? (
                        <div className="inline-flex items-center space-x-2 bg-red-50 border border-red-200 px-3 py-1.5 rounded-lg text-xs">
                          <span className="text-red-800 font-medium">Confirm cancel?</span>
                          <button
                            type="button"
                            onClick={() => handleCancelOrder(order.id)}
                            disabled={cancellingId === order.id}
                            className="text-red-700 font-bold underline"
                          >
                            {cancellingId === order.id ? 'Cancelling...' : 'Yes'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmCancelId(null)}
                            className="text-gray-600 underline"
                          >
                            No
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmCancelId(order.id)}
                          className="px-3.5 py-2 rounded-lg text-sm font-medium border border-red-200 text-red-600 hover:bg-red-50 inline-flex items-center space-x-1.5"
                        >
                          <XCircle size={15} />
                          <span>Cancel Order</span>
                        </button>
                      )
                    )}

                    {order.status === 'delivered' && (
                      <button
                        type="button"
                        onClick={() => setReturnOrderId(returnOrderId === order.id ? null : order.id)}
                        className="px-3.5 py-2 rounded-lg text-sm font-medium border border-orange-200 text-orange-700 hover:bg-orange-50 inline-flex items-center space-x-1.5"
                      >
                        <RotateCcw size={15} />
                        <span>Request Return</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Return Request Form */}
                {returnOrderId === order.id && (
                  <form
                    onSubmit={(e) => handleRequestReturn(e, order.id)}
                    className="px-6 py-4 bg-orange-50 border-b border-orange-100 flex flex-col sm:flex-row gap-3 items-center"
                  >
                    <input
                      type="text"
                      required
                      minLength={5}
                      value={returnReason}
                      onChange={(e) => setReturnReason(e.target.value)}
                      placeholder="Reason for return (e.g., damaged item, wrong size)..."
                      className="input-field flex-1 text-sm"
                    />
                    <div className="flex space-x-2">
                      <button type="submit" disabled={submittingReturn} className="btn-primary text-sm">
                        {submittingReturn ? 'Submitting...' : 'Submit Return'}
                      </button>
                      <button
                        type="button"
                        onClick={() => { setReturnOrderId(null); setReturnReason(''); }}
                        className="btn-secondary text-sm"
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                )}

                {/* Tracking Timeline Drawer */}
                {trackingOrderId === order.id && (
                  <div className="px-6 py-5 bg-primary-50/60 border-b border-primary-100">
                    {trackingLoading ? (
                      <p className="text-sm text-gray-600">Loading tracking details...</p>
                    ) : trackingInfo ? (
                      <div>
                        <div className="flex flex-wrap items-center justify-between gap-2 mb-4 text-sm">
                          <span className="font-medium text-gray-800">
                            Tracking #: <span className="font-mono">{trackingInfo.tracking_number}</span>
                          </span>
                          <span className="text-gray-600">
                            Estimated Delivery: <strong>{trackingInfo.estimated_delivery}</strong>
                          </span>
                        </div>
                        <div className="grid sm:grid-cols-4 gap-3">
                          {trackingInfo.updates.map((step, idx) => (
                            <div
                              key={idx}
                              className={`p-3 rounded-xl border text-xs ${
                                step.completed
                                  ? 'bg-white border-primary-200 text-gray-900'
                                  : 'bg-gray-50/70 border-gray-200 text-gray-400'
                              }`}
                            >
                              <div className="flex items-center space-x-1.5 font-semibold mb-1">
                                {step.completed ? (
                                  <CheckCircle2 size={14} className="text-primary-600" />
                                ) : (
                                  <Clock size={14} />
                                )}
                                <span>{step.status}</span>
                              </div>
                              <p>{step.description}</p>
                            </div>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <p className="text-sm text-red-600">Unable to load tracking info.</p>
                    )}
                  </div>
                )}

                <div className="p-6">
                  <div className="space-y-3">
                    {order.items.map((item, index) => (
                      <div key={index} className="flex items-center space-x-4 p-3 bg-gray-50 rounded-xl">
                        <div className="w-16 h-16 bg-white rounded-lg flex items-center justify-center border border-gray-200 overflow-hidden flex-shrink-0">
                          {item.image_url ? (
                            <img src={item.image_url} alt={item.name} className="w-full h-full object-contain" />
                          ) : (
                            <span className="text-gray-400 text-lg">📦</span>
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <Link
                            to={`/products/${item.product_id}`}
                            className="font-medium text-gray-900 hover:text-primary-600 truncate block"
                          >
                            {item.name}
                          </Link>
                          <p className="text-sm text-gray-500">
                            Qty: {item.quantity} &middot; {formatPrice(item.price)} each
                          </p>
                        </div>
                        <div className="text-right flex-shrink-0">
                          <span className="font-semibold text-gray-900">{formatPrice(item.subtotal)}</span>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="mt-6 pt-5 border-t border-gray-200 grid md:grid-cols-2 gap-6">
                    <div className="text-sm text-gray-600 space-y-1">
                      {order.shipping_address && (
                        <div>
                          <span className="font-semibold text-gray-800 block mb-1">Shipping Address</span>
                          <p>{order.shipping_address.first_name} {order.shipping_address.last_name}</p>
                          <p>{order.shipping_address.address}</p>
                          <p>
                            {order.shipping_address.city}, {order.shipping_address.state}{' '}
                            {order.shipping_address.zip_code}
                          </p>
                        </div>
                      )}
                      {order.notes && (
                        <p className="text-xs text-gray-500 pt-2">
                          <strong>Order Note:</strong> {order.notes}
                        </p>
                      )}
                      {order.return_reason && (
                        <p className="text-xs text-orange-700 pt-1">
                          <strong>Return Reason:</strong> {order.return_reason}
                        </p>
                      )}
                    </div>

                    <div className="space-y-1.5 text-sm">
                      <div className="flex justify-between text-gray-600">
                        <span>Subtotal</span>
                        <span>{formatPrice(order.subtotal)}</span>
                      </div>
                      {order.discount > 0 && (
                        <div className="flex justify-between text-green-600 font-medium">
                          <span>Discount {order.promo_code ? `(${order.promo_code})` : ''}</span>
                          <span>-{formatPrice(order.discount)}</span>
                        </div>
                      )}
                      <div className="flex justify-between text-gray-600">
                        <span>Tax</span>
                        <span>{formatPrice(order.tax)}</span>
                      </div>
                      <div className="flex justify-between text-gray-600">
                        <span>Shipping</span>
                        <span>{order.shipping === 0 ? 'Free' : formatPrice(order.shipping)}</span>
                      </div>
                      <div className="flex justify-between text-lg font-bold text-gray-900 pt-2 border-t border-gray-200">
                        <span>Total</span>
                        <span>{formatPrice(order.total)}</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default Orders;
