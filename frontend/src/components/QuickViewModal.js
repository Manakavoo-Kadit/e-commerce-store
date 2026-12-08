import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { X, ShoppingCart, Star, Check, ArrowRight } from 'lucide-react';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { formatPrice } from '../utils/currency';

const QuickViewModal = ({ product, isOpen, onClose }) => {
  const [selectedImage, setSelectedImage] = useState('');
  const [selectedVariants, setSelectedVariants] = useState({});
  const [adding, setAdding] = useState(false);
  const { addToCart } = useCart();
  const { isAuthenticated } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  useEffect(() => {
    if (product) {
      const gallery = product.images?.length ? product.images : [product.image_url];
      setSelectedImage(gallery[0] || '');
      const defaults = {};
      (product.variants || []).forEach((v) => {
        if (v.options?.length) defaults[v.name] = v.options[0];
      });
      setSelectedVariants(defaults);
    }
  }, [product]);

  if (!isOpen || !product) return null;

  const gallery = product.images?.length ? product.images : [product.image_url];

  const handleAdd = async () => {
    if (!isAuthenticated) {
      onClose();
      navigate('/login');
      return;
    }
    setAdding(true);
    const res = await addToCart(product.id, 1);
    setAdding(false);
    if (res.success) {
      showToast(`Added "${product.name}" to cart`, 'success');
      onClose();
    } else {
      showToast(res.error || 'Could not add to cart', 'error');
    }
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white rounded-2xl max-w-3xl w-full overflow-hidden shadow-strong relative animate-slide-up">
        <button
          onClick={onClose}
          className="absolute top-4 right-4 z-10 p-2 rounded-full bg-white/90 text-gray-600 hover:text-gray-900 shadow-sm"
        >
          <X size={18} />
        </button>

        <div className="grid md:grid-cols-2">
          {/* Images */}
          <div className="bg-gray-50 p-6 flex flex-col justify-between">
            <div className="aspect-square rounded-xl overflow-hidden bg-white border border-gray-100 flex items-center justify-center">
              {selectedImage ? (
                <img src={selectedImage} alt={product.name} className="w-full h-full object-cover" />
              ) : (
                <span className="text-gray-400">No Image</span>
              )}
            </div>
            {gallery.length > 1 && (
              <div className="flex space-x-2 mt-3 overflow-x-auto">
                {gallery.map((img, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setSelectedImage(img)}
                    className={`w-14 h-14 rounded-lg overflow-hidden border-2 flex-shrink-0 ${
                      selectedImage === img ? 'border-primary-600' : 'border-gray-200'
                    }`}
                  >
                    <img src={img} alt="" className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Info */}
          <div className="p-6 flex flex-col justify-between space-y-4">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-primary-600">
                  {product.brand ? `${product.brand} · ` : ''}{product.category}
                </span>
                {product.discount_percent > 0 && (
                  <span className="bg-red-100 text-red-700 text-xs font-bold px-2.5 py-0.5 rounded-full">
                    {product.discount_percent}% OFF
                  </span>
                )}
              </div>

              <h3 className="text-2xl font-bold text-gray-900">{product.name}</h3>

              {product.review_count > 0 && product.rating > 0 && (
                <div className="flex items-center space-x-1.5">
                  <div className="flex">
                    {[...Array(5)].map((_, i) => (
                      <Star
                        key={i}
                        size={15}
                        className={i < Math.floor(product.rating) ? 'text-yellow-400 fill-current' : 'text-gray-300'}
                      />
                    ))}
                  </div>
                  <span className="text-xs font-semibold text-gray-700">{product.rating.toFixed(1)}</span>
                  <span className="text-xs text-gray-400">({product.review_count})</span>
                </div>
              )}

              <div className="flex items-baseline space-x-2.5">
                <span className="text-2xl font-bold text-gray-900">{formatPrice(product.price)}</span>
                {product.mrp && product.mrp > product.price && (
                  <span className="text-sm text-gray-400 line-through">{formatPrice(product.mrp)}</span>
                )}
              </div>

              <p className="text-sm text-gray-600 line-clamp-3">{product.description}</p>

              {/* Variants */}
              {(product.variants || []).map((variant) => (
                <div key={variant.name} className="pt-1">
                  <span className="text-xs font-semibold text-gray-700 block mb-1.5">
                    {variant.name}: <span className="text-primary-600">{selectedVariants[variant.name]}</span>
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {variant.options.map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setSelectedVariants((prev) => ({ ...prev, [variant.name]: opt }))}
                        className={`px-2.5 py-1 text-xs rounded-lg border font-medium transition-colors ${
                          selectedVariants[variant.name] === opt
                            ? 'border-primary-600 bg-primary-50 text-primary-700'
                            : 'border-gray-200 text-gray-700 hover:bg-gray-50'
                        }`}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            <div className="space-y-2.5 pt-4 border-t border-gray-100">
              <button
                type="button"
                onClick={handleAdd}
                disabled={adding || product.stock === 0}
                className="w-full btn-primary py-2.5 flex items-center justify-center space-x-2 disabled:opacity-50"
              >
                {adding ? (
                  <span>Adding...</span>
                ) : product.stock === 0 ? (
                  <span>Out of Stock</span>
                ) : (
                  <>
                    <ShoppingCart size={17} />
                    <span>Add to Cart</span>
                  </>
                )}
              </button>

              <Link
                to={`/products/${product.id}`}
                onClick={onClose}
                className="w-full btn-secondary py-2 text-sm flex items-center justify-center space-x-1"
              >
                <span>View Full Details</span>
                <ArrowRight size={14} />
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default QuickViewModal;
