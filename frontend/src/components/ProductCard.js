import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Star, ShoppingCart, Heart, Check, Eye } from 'lucide-react';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api, endpoints } from '../api/api';
import { formatPrice } from '../utils/currency';

const ProductCard = ({ product, viewMode = 'grid', onQuickView }) => {
  const { addToCart } = useCart();
  const { isAuthenticated } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [isAdding, setIsAdding] = useState(false);
  const [addedFeedback, setAddedFeedback] = useState(false);
  const [isFavorited, setIsFavorited] = useState(false);
  const [imageError, setImageError] = useState(false);

  useEffect(() => {
    if (!isAuthenticated) {
      setIsFavorited(false);
      return;
    }

    let cancelled = false;
    const checkFavorite = async () => {
      try {
        const response = await api.get(endpoints.favorites.check(product.id));
        if (!cancelled) {
          setIsFavorited(response.data.is_favorited);
        }
      } catch {
        if (!cancelled) setIsFavorited(false);
      }
    };

    checkFavorite();
    return () => {
      cancelled = true;
    };
  }, [product.id, isAuthenticated]);

  const handleToggleFavorite = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isAuthenticated) {
      navigate('/login');
      return;
    }

    try {
      if (isFavorited) {
        await api.delete(endpoints.favorites.remove(product.id));
        setIsFavorited(false);
        showToast('Removed from favorites', 'info');
      } else {
        await api.post(endpoints.favorites.add(product.id));
        setIsFavorited(true);
        showToast('Added to favorites', 'success');
      }
      window.dispatchEvent(new CustomEvent('favoritesUpdated'));
    } catch (error) {
      showToast('Could not update favorites', 'error');
    }
  };

  const handleAddToCart = async () => {
    if (!isAuthenticated) {
      navigate('/login');
      return;
    }

    setIsAdding(true);
    try {
      const result = await addToCart(product.id, 1);
      if (result.success) {
        setAddedFeedback(true);
        showToast(`Added "${product.name}" to cart`, 'success');
        setTimeout(() => setAddedFeedback(false), 1600);
      } else if (result.error) {
        showToast(result.error, 'error');
      }
    } finally {
      setIsAdding(false);
    }
  };

  const renderRating = (rating, reviewCount) => {
    // Only show ratings when real reviews exist
    if (!reviewCount || reviewCount <= 0 || !rating) return null;

    return (
      <div className="flex items-center space-x-1.5">
        <div className="flex items-center">
          {[...Array(5)].map((_, i) => (
            <Star
              key={i}
              size={14}
              className={i < Math.floor(rating) ? 'text-yellow-400 fill-current' : 'text-gray-300'}
            />
          ))}
        </div>
        <span className="text-xs font-medium text-gray-600">{rating.toFixed(1)}</span>
        <span className="text-xs text-gray-400">({reviewCount})</span>
      </div>
    );
  };

  const isList = viewMode === 'list';

  return (
    <div
      className={`product-card group ${
        isList ? 'flex flex-col sm:flex-row' : 'flex flex-col justify-between'
      }`}
    >
      {/* Product Image */}
      <div
        className={`relative overflow-hidden bg-gray-100 ${
          isList ? 'sm:w-56 sm:flex-shrink-0' : ''
        }`}
      >
        <Link to={`/products/${product.id}`} className="block h-full">
          {product.image_url && !imageError ? (
            <img
              src={product.image_url}
              alt={product.name}
              className={`w-full object-cover transition-transform duration-300 group-hover:scale-105 ${
                isList ? 'h-48 sm:h-full' : 'h-52'
              }`}
              onError={() => setImageError(true)}
            />
          ) : (
            <div className={`w-full flex items-center justify-center bg-gray-200 ${isList ? 'h-48 sm:h-full' : 'h-52'}`}>
              <svg className="w-16 h-16 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"></path>
              </svg>
            </div>
          )}
        </Link>

        {/* Action Buttons Overlay */}
        <div className="absolute top-2.5 right-2.5 flex flex-col space-y-1.5">
          <button
            onClick={handleToggleFavorite}
            className={`p-2 rounded-full shadow-soft transition-all duration-200 ${
              isFavorited
                ? 'bg-red-500 text-white hover:bg-red-600'
                : 'bg-white/90 text-gray-600 hover:bg-white hover:text-red-500'
            }`}
            title={isFavorited ? 'Remove from favorites' : 'Add to favorites'}
          >
            <Heart size={15} className={isFavorited ? 'fill-current' : ''} />
          </button>

          {onQuickView && (
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onQuickView(product);
              }}
              className="p-2 rounded-full bg-white/90 text-gray-600 hover:bg-white hover:text-primary-600 shadow-soft opacity-0 group-hover:opacity-100 transition-all duration-200"
              title="Quick View"
            >
              <Eye size={15} />
            </button>
          )}
        </div>

        {/* Discount & Stock Badges */}
        <div className="absolute top-2.5 left-2.5 flex flex-col items-start space-y-1">
          {product.discount_percent > 0 && (
            <span className="bg-red-600 text-white text-[11px] font-bold px-2 py-0.5 rounded-full shadow-sm">
              {product.discount_percent}% OFF
            </span>
          )}
          {product.stock <= 10 && product.stock > 0 && (
            <span className="badge badge-warning shadow-sm">
              Only {product.stock} left
            </span>
          )}
          {product.stock === 0 && (
            <span className="badge badge-error shadow-sm">
              Out of Stock
            </span>
          )}
        </div>
      </div>

      {/* Product Info */}
      <div className="p-4 flex-1 flex flex-col justify-between">
        <div>
          <div className="text-xs text-primary-600 font-semibold uppercase tracking-wide mb-1">
            {product.brand ? `${product.brand} · ` : ''}{product.category}
          </div>

          <Link to={`/products/${product.id}`}>
            <h3 className="font-semibold text-gray-900 mb-1.5 line-clamp-2 hover:text-primary-600 transition-colors">
              {product.name}
            </h3>
          </Link>

          {isList && product.description && (
            <p className="text-sm text-gray-600 line-clamp-2 mb-2">{product.description}</p>
          )}

          {renderRating(product.rating, product.review_count)}
        </div>

        <div className="mt-3">
          <div className="flex items-baseline justify-between mb-3">
            <div className="flex items-baseline space-x-2">
              <span className="text-xl font-bold text-gray-900">
                {formatPrice(product.price)}
              </span>
              {product.mrp && product.mrp > product.price && (
                <span className="text-xs text-gray-400 line-through">
                  {formatPrice(product.mrp)}
                </span>
              )}
            </div>
            {product.stock > 0 && (
              <span className="text-xs text-success-600 font-medium">In Stock</span>
            )}
          </div>

          <button
            onClick={handleAddToCart}
            disabled={isAdding || product.stock === 0}
            className={`w-full flex items-center justify-center space-x-2 py-2.5 px-4 rounded-lg font-medium transition-all duration-200 ${
              product.stock === 0
                ? 'bg-gray-200 text-gray-500 cursor-not-allowed'
                : addedFeedback
                ? 'bg-success-600 text-white'
                : 'bg-primary-600 hover:bg-primary-700 text-white hover:shadow-medium'
            }`}
          >
            {isAdding ? (
              <>
                <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                <span>Adding...</span>
              </>
            ) : addedFeedback ? (
              <>
                <Check size={16} />
                <span>Added to Cart</span>
              </>
            ) : (
              <>
                <ShoppingCart size={16} />
                <span>{product.stock === 0 ? 'Out of Stock' : 'Add to Cart'}</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};

export default ProductCard;
