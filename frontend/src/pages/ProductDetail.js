import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import {
  Star,
  ShoppingCart,
  Heart,
  ArrowLeft,
  Check,
  Truck,
  ShieldCheck,
  RotateCcw,
  Plus,
  Minus,
  MapPin,
  MessageSquare,
} from 'lucide-react';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api, endpoints } from '../api/api';
import ProductCard from '../components/ProductCard';
import { formatPrice } from '../utils/currency';

const ProductDetail = () => {
  const { id } = useParams();
  const [product, setProduct] = useState(null);
  const [selectedImage, setSelectedImage] = useState('');
  const [selectedVariants, setSelectedVariants] = useState({});
  const [relatedProducts, setRelatedProducts] = useState([]);
  const [reviews, setReviews] = useState([]);
  const [questions, setQuestions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [quantity, setQuantity] = useState(1);
  const [addingToCart, setAddingToCart] = useState(false);
  const [addedFeedback, setAddedFeedback] = useState(false);
  const [isFavorited, setIsFavorited] = useState(false);
  const [imageError, setImageError] = useState(false);

  // PIN code delivery check
  const [pincode, setPincode] = useState('');
  const [deliveryInfo, setDeliveryInfo] = useState(null);
  const [deliveryError, setDeliveryError] = useState('');
  const [checkingPin, setCheckingPin] = useState(false);

  // Review form state
  const [reviewForm, setReviewForm] = useState({ rating: 5, title: '', comment: '' });
  const [submittingReview, setSubmittingReview] = useState(false);

  // Q&A form state
  const [questionText, setQuestionText] = useState('');
  const [submittingQuestion, setSubmittingQuestion] = useState(false);

  const { addToCart, openDrawer } = useCart();
  const { isAuthenticated } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const loadReviews = useCallback(async () => {
    try {
      const res = await api.get(endpoints.products.reviews(id));
      setReviews(res.data?.reviews || []);
    } catch {
      setReviews([]);
    }
  }, [id]);

  const loadQuestions = useCallback(async () => {
    try {
      const res = await api.get(endpoints.products.questions(id));
      setQuestions(res.data || []);
    } catch {
      setQuestions([]);
    }
  }, [id]);

  const loadProduct = useCallback(async () => {
    try {
      setLoading(true);
      setImageError(false);
      setQuantity(1);
      setDeliveryInfo(null);
      setDeliveryError('');
      const [productRes, relatedRes] = await Promise.all([
        api.get(endpoints.products.detail(id)),
        api.get(endpoints.products.related(id)).catch(() => ({ data: [] })),
      ]);
      const p = productRes.data;
      setProduct(p);

      const gallery = p.images?.length ? p.images : [p.image_url];
      setSelectedImage(gallery[0] || '');

      const defaults = {};
      (p.variants || []).forEach((v) => {
        if (v.options?.length) defaults[v.name] = v.options[0];
      });
      setSelectedVariants(defaults);

      setRelatedProducts(relatedRes.data || []);

      // Save to recently viewed in localStorage
      try {
        const existing = JSON.parse(localStorage.getItem('recently_viewed') || '[]');
        const filtered = (Array.isArray(existing) ? existing : []).filter((item) => item.id !== p.id);
        localStorage.setItem('recently_viewed', JSON.stringify([p, ...filtered].slice(0, 6)));
      } catch {
        // ignore storage errors
      }

      await Promise.all([loadReviews(), loadQuestions()]);
    } catch (error) {
      console.error('Failed to load product:', error);
      navigate('/products');
    } finally {
      setLoading(false);
    }
  }, [id, navigate, loadReviews, loadQuestions]);

  useEffect(() => {
    loadProduct();
  }, [loadProduct]);

  useEffect(() => {
    if (!id || !isAuthenticated) {
      setIsFavorited(false);
      return;
    }

    api
      .get(endpoints.favorites.check(id))
      .then((res) => setIsFavorited(res.data.is_favorited))
      .catch(() => setIsFavorited(false));
  }, [id, isAuthenticated]);

  const handleToggleFavorite = async () => {
    if (!isAuthenticated) {
      navigate('/login');
      return;
    }

    try {
      if (isFavorited) {
        await api.delete(endpoints.favorites.remove(id));
        setIsFavorited(false);
        showToast('Removed from favorites', 'info');
      } else {
        await api.post(endpoints.favorites.add(id));
        setIsFavorited(true);
        showToast('Added to favorites', 'success');
      }
      window.dispatchEvent(new CustomEvent('favoritesUpdated'));
    } catch {
      showToast('Could not update favorites', 'error');
    }
  };

  const handleAddToCart = async () => {
    if (!isAuthenticated) {
      navigate('/login');
      return;
    }

    setAddingToCart(true);
    try {
      const res = await addToCart(id, quantity);
      if (res.success) {
        setAddedFeedback(true);
        showToast(`Added ${quantity} × "${product.name}" to cart`, 'success');
        setTimeout(() => setAddedFeedback(false), 2000);
      } else {
        showToast(res.error || 'Could not add item to cart', 'error');
      }
    } finally {
      setAddingToCart(false);
    }
  };

  const handleCheckPincode = async (e) => {
    e.preventDefault();
    setDeliveryError('');
    setDeliveryInfo(null);
    setCheckingPin(true);
    try {
      const res = await api.get(`${endpoints.products.deliveryEstimate}?pincode=${encodeURIComponent(pincode.trim())}`);
      setDeliveryInfo(res.data);
    } catch (err) {
      setDeliveryError(err.response?.data?.detail || 'Invalid PIN code');
    } finally {
      setCheckingPin(false);
    }
  };

  const handleSubmitReview = async (e) => {
    e.preventDefault();
    if (!isAuthenticated) {
      navigate('/login');
      return;
    }

    setSubmittingReview(true);
    try {
      await api.post(endpoints.products.reviews(id), reviewForm);
      setReviewForm({ rating: 5, title: '', comment: '' });
      showToast('Thank you! Your review has been published.', 'success');
      const productRes = await api.get(endpoints.products.detail(id));
      setProduct(productRes.data);
      await loadReviews();
    } catch (err) {
      showToast(err.response?.data?.detail || 'Failed to submit review', 'error');
    } finally {
      setSubmittingReview(false);
    }
  };

  const handleAskQuestion = async (e) => {
    e.preventDefault();
    if (!isAuthenticated) {
      navigate('/login');
      return;
    }

    setSubmittingQuestion(true);
    try {
      await api.post(endpoints.products.questions(id), { question: questionText });
      setQuestionText('');
      showToast('Your question has been posted!', 'success');
      await loadQuestions();
    } catch (err) {
      showToast(err.response?.data?.detail || 'Failed to post question', 'error');
    } finally {
      setSubmittingQuestion(false);
    }
  };

  const renderRating = (rating, reviewCount) => {
    if (!reviewCount || reviewCount <= 0 || !rating) return null;

    return (
      <div className="flex items-center space-x-2">
        <div className="flex items-center">
          {[...Array(5)].map((_, i) => (
            <Star
              key={i}
              size={18}
              className={i < Math.floor(rating) ? 'text-yellow-400 fill-current' : 'text-gray-300'}
            />
          ))}
        </div>
        <span className="text-sm font-semibold text-gray-800">{rating.toFixed(1)}</span>
        <span className="text-sm text-gray-500">
          ({reviewCount} {reviewCount === 1 ? 'review' : 'reviews'})
        </span>
      </div>
    );
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 py-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 animate-pulse">
          <div className="h-4 bg-gray-200 rounded w-48 mb-6" />
          <div className="bg-white rounded-2xl p-8 grid lg:grid-cols-2 gap-10">
            <div className="aspect-square bg-gray-200 rounded-2xl" />
            <div className="space-y-4">
              <div className="h-6 bg-gray-200 rounded w-1/3" />
              <div className="h-8 bg-gray-200 rounded w-3/4" />
              <div className="h-10 bg-gray-200 rounded w-1/4" />
              <div className="h-24 bg-gray-200 rounded w-full" />
              <div className="h-12 bg-gray-200 rounded w-full" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (!product) return null;

  const gallery = product.images?.length ? product.images : [product.image_url];
  const specEntries = Object.entries(product.specifications || {});

  return (
    <div className="min-h-screen bg-gray-50 py-8">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Breadcrumb */}
        <nav className="flex items-center space-x-2 text-sm text-gray-500 mb-4">
          <Link to="/" className="hover:text-primary-600">Home</Link>
          <span>/</span>
          <Link to={`/products?category=${encodeURIComponent(product.category)}`} className="hover:text-primary-600">
            {product.category}
          </Link>
          <span>/</span>
          <span className="text-gray-900 font-medium truncate">{product.name}</span>
        </nav>

        <button
          onClick={() => navigate(-1)}
          className="flex items-center space-x-2 text-gray-600 hover:text-primary-600 transition-colors mb-6 text-sm font-medium"
        >
          <ArrowLeft size={16} />
          <span>Back</span>
        </button>

        {/* Main Product Card */}
        <div className="bg-white rounded-2xl shadow-soft border border-gray-100 p-6 lg:p-10 mb-10">
          <div className="grid lg:grid-cols-2 gap-10">
            {/* Multi-Image Gallery */}
            <div className="space-y-4">
              <div className="aspect-square w-full overflow-hidden rounded-2xl bg-gray-100 flex items-center justify-center border border-gray-100">
                {selectedImage && !imageError ? (
                  <img
                    src={selectedImage}
                    alt={product.name}
                    className="w-full h-full object-cover"
                    onError={() => setImageError(true)}
                  />
                ) : (
                  <svg className="w-24 h-24 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"></path>
                  </svg>
                )}
              </div>

              {gallery.length > 1 && (
                <div className="flex space-x-3 overflow-x-auto pb-1">
                  {gallery.map((img, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        setSelectedImage(img);
                        setImageError(false);
                      }}
                      className={`w-20 h-20 rounded-xl overflow-hidden border-2 flex-shrink-0 transition-all ${
                        selectedImage === img
                          ? 'border-primary-600 ring-2 ring-primary-200'
                          : 'border-gray-200 hover:border-gray-300'
                      }`}
                    >
                      <img src={img} alt="" className="w-full h-full object-cover" />
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Product Info */}
            <div className="space-y-5">
              <div>
                <div className="flex items-center space-x-2 mb-2">
                  <Link
                    to={`/products?category=${encodeURIComponent(product.category)}`}
                    className="text-xs font-semibold uppercase tracking-wider text-primary-600 bg-primary-50 px-3 py-1 rounded-full"
                  >
                    {product.category}
                  </Link>
                  {product.brand && (
                    <span className="text-xs font-medium text-gray-500">by <strong>{product.brand}</strong></span>
                  )}
                </div>
                <h1 className="text-3xl font-bold text-gray-900 mb-2">{product.name}</h1>
                {renderRating(product.rating, product.review_count)}
              </div>

              {/* Price & MRP */}
              <div className="flex flex-wrap items-baseline gap-3">
                <span className="text-3xl font-bold text-gray-900">
                  {formatPrice(product.price)}
                </span>
                {product.mrp && product.mrp > product.price && (
                  <>
                    <span className="text-lg text-gray-400 line-through">
                      {formatPrice(product.mrp)}
                    </span>
                    <span className="bg-red-100 text-red-700 text-xs font-bold px-2.5 py-1 rounded-full">
                      {product.discount_percent}% OFF &middot; Save {formatPrice(product.mrp - product.price)}
                    </span>
                  </>
                )}
              </div>

              <p className="text-gray-700 leading-relaxed">{product.description}</p>

              {/* Variant Selectors */}
              {(product.variants || []).map((variant) => (
                <div key={variant.name}>
                  <span className="text-sm font-medium text-gray-700 block mb-2">
                    {variant.name}: <strong className="text-gray-900">{selectedVariants[variant.name]}</strong>
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {variant.options.map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setSelectedVariants((prev) => ({ ...prev, [variant.name]: opt }))}
                        className={`px-3.5 py-1.5 text-sm rounded-lg border font-medium transition-all ${
                          selectedVariants[variant.name] === opt
                            ? 'border-primary-600 bg-primary-50 text-primary-700 ring-1 ring-primary-500'
                            : 'border-gray-200 text-gray-700 hover:bg-gray-50'
                        }`}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                </div>
              ))}

              <div className="flex items-center space-x-3">
                <span className="text-sm text-gray-600">Availability:</span>
                <span
                  className={`badge ${
                    product.stock > 10
                      ? 'badge-success'
                      : product.stock > 0
                      ? 'badge-warning'
                      : 'badge-error'
                  }`}
                >
                  {product.stock > 0 ? `${product.stock} in stock` : 'Out of Stock'}
                </span>
              </div>

              {product.stock > 0 ? (
                <div className="space-y-4 pt-1">
                  <div className="flex items-center space-x-4">
                    <span className="text-sm font-medium text-gray-700">Quantity:</span>
                    <div className="inline-flex items-center border border-gray-300 rounded-lg bg-white">
                      <button
                        type="button"
                        onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                        className="p-2.5 text-gray-600 hover:bg-gray-50"
                      >
                        <Minus size={16} />
                      </button>
                      <span className="px-4 font-semibold text-gray-900">{quantity}</span>
                      <button
                        type="button"
                        onClick={() => setQuantity((q) => Math.min(product.stock, q + 1))}
                        className="p-2.5 text-gray-600 hover:bg-gray-50"
                      >
                        <Plus size={16} />
                      </button>
                    </div>
                  </div>

                  <div className="flex space-x-3">
                    <button
                      onClick={handleAddToCart}
                      disabled={addingToCart}
                      className={`flex-1 py-3.5 px-6 rounded-xl text-base font-semibold flex items-center justify-center space-x-2 transition-all ${
                        addedFeedback
                          ? 'bg-success-600 text-white'
                          : 'bg-primary-600 hover:bg-primary-700 text-white shadow-medium'
                      }`}
                    >
                      {addingToCart ? (
                        <>
                          <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                          <span>Adding...</span>
                        </>
                      ) : addedFeedback ? (
                        <>
                          <Check size={20} />
                          <span>Added to Cart!</span>
                        </>
                      ) : (
                        <>
                          <ShoppingCart size={20} />
                          <span>Add to Cart</span>
                        </>
                      )}
                    </button>

                    <button
                      onClick={handleToggleFavorite}
                      className={`p-3.5 border rounded-xl transition-colors ${
                        isFavorited
                          ? 'border-red-500 bg-red-50 text-red-600 hover:bg-red-100'
                          : 'border-gray-300 text-gray-600 hover:bg-gray-50'
                      }`}
                      title={isFavorited ? 'Remove from favorites' : 'Add to favorites'}
                    >
                      <Heart size={20} className={isFavorited ? 'fill-current' : ''} />
                    </button>
                  </div>

                  {addedFeedback && (
                    <button
                      type="button"
                      onClick={openDrawer}
                      className="text-sm text-primary-600 hover:text-primary-700 font-medium underline"
                    >
                      Open Shopping Cart &rarr;
                    </button>
                  )}
                </div>
              ) : (
                <div className="bg-gray-50 border border-gray-200 rounded-xl p-4 text-center text-gray-600">
                  This product is currently out of stock.
                </div>
              )}

              {/* Delivery PIN Code Checker */}
              <div className="bg-gray-50 rounded-xl p-4 border border-gray-200">
                <div className="flex items-center space-x-2 text-sm font-medium text-gray-800 mb-2">
                  <MapPin size={16} className="text-primary-600" />
                  <span>Check Delivery Availability</span>
                </div>
                <form onSubmit={handleCheckPincode} className="flex space-x-2">
                  <input
                    type="text"
                    maxLength={6}
                    value={pincode}
                    onChange={(e) => setPincode(e.target.value)}
                    placeholder="Enter 6-digit PIN code (e.g. 560001)"
                    className="input-field text-sm py-1.5"
                  />
                  <button type="submit" disabled={checkingPin} className="btn-secondary text-sm py-1.5 px-4">
                    {checkingPin ? 'Checking...' : 'Check'}
                  </button>
                </form>
                {deliveryError && <p className="text-xs text-red-600 mt-2">{deliveryError}</p>}
                {deliveryInfo && (
                  <p className="text-xs text-emerald-700 font-medium mt-2">{deliveryInfo.message}</p>
                )}
              </div>

              {/* Storefront Guarantees */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-gray-100 text-xs text-gray-600">
                <div className="flex items-center space-x-2">
                  <Truck size={16} className="text-primary-600 flex-shrink-0" />
                  <span>Free shipping ₹499+</span>
                </div>
                <div className="flex items-center space-x-2">
                  <RotateCcw size={16} className="text-primary-600 flex-shrink-0" />
                  <span>{product.return_policy || '30-day easy returns'}</span>
                </div>
                <div className="flex items-center space-x-2">
                  <ShieldCheck size={16} className="text-primary-600 flex-shrink-0" />
                  <span>{product.warranty || 'Quality guaranteed'}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Specifications Table (only shown when specs exist) */}
          {specEntries.length > 0 && (
            <div className="mt-10 pt-8 border-t border-gray-100">
              <h2 className="text-xl font-bold text-gray-900 mb-4">Product Specifications</h2>
              <div className="grid sm:grid-cols-2 gap-3">
                {specEntries.map(([key, val]) => (
                  <div key={key} className="flex justify-between p-3 bg-gray-50 rounded-xl text-sm">
                    <span className="text-gray-500 font-medium">{key}</span>
                    <span className="text-gray-900 font-semibold">{String(val)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Customer Reviews Section */}
        <div className="bg-white rounded-2xl shadow-soft border border-gray-100 p-6 lg:p-10 mb-10">
          <h2 className="text-2xl font-bold text-gray-900 mb-6">
            Customer Reviews ({reviews.length})
          </h2>

          <div className="grid lg:grid-cols-3 gap-8">
            <div className="lg:col-span-1 bg-gray-50 rounded-xl p-5 border border-gray-200 h-fit">
              <h3 className="font-semibold text-gray-900 mb-3">Write a Review</h3>
              {!isAuthenticated ? (
                <p className="text-sm text-gray-600">
                  Please{' '}
                  <Link to="/login" className="text-primary-600 font-medium underline">
                    sign in
                  </Link>{' '}
                  to leave a review.
                </p>
              ) : (
                <form onSubmit={handleSubmitReview} className="space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-gray-700 mb-1">Rating</label>
                    <div className="flex space-x-1">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <button
                          key={star}
                          type="button"
                          onClick={() => setReviewForm((f) => ({ ...f, rating: star }))}
                          className="p-0.5"
                        >
                          <Star
                            size={22}
                            className={
                              star <= reviewForm.rating
                                ? 'text-yellow-400 fill-current'
                                : 'text-gray-300'
                            }
                          />
                        </button>
                      ))}
                    </div>
                  </div>
                  <input
                    type="text"
                    placeholder="Review title (optional)"
                    value={reviewForm.title}
                    onChange={(e) => setReviewForm((f) => ({ ...f, title: e.target.value }))}
                    className="input-field text-sm"
                  />
                  <textarea
                    rows={3}
                    required
                    minLength={3}
                    placeholder="Share your experience with this product..."
                    value={reviewForm.comment}
                    onChange={(e) => setReviewForm((f) => ({ ...f, comment: e.target.value }))}
                    className="input-field text-sm"
                  />
                  <button
                    type="submit"
                    disabled={submittingReview}
                    className="w-full btn-primary text-sm py-2"
                  >
                    {submittingReview ? 'Submitting...' : 'Submit Review'}
                  </button>
                </form>
              )}
            </div>

            <div className="lg:col-span-2 space-y-4">
              {reviews.length === 0 ? (
                <div className="text-center py-8 text-gray-500">
                  No customer reviews yet. Be the first to review this product!
                </div>
              ) : (
                reviews.map((rev) => (
                  <div key={rev.id} className="border-b border-gray-100 pb-4 last:border-0">
                    <div className="flex items-center justify-between mb-1">
                      <div className="flex items-center space-x-2">
                        <span className="font-semibold text-gray-900 text-sm">{rev.user_name}</span>
                        <div className="flex">
                          {[...Array(5)].map((_, i) => (
                            <Star
                              key={i}
                              size={13}
                              className={i < rev.rating ? 'text-yellow-400 fill-current' : 'text-gray-300'}
                            />
                          ))}
                        </div>
                      </div>
                      <span className="text-xs text-gray-400">
                        {new Date(rev.created_at).toLocaleDateString()}
                      </span>
                    </div>
                    {rev.title && <h4 className="font-medium text-gray-800 text-sm mb-1">{rev.title}</h4>}
                    <p className="text-gray-600 text-sm leading-relaxed">{rev.comment}</p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Product Q&A Section */}
        <div className="bg-white rounded-2xl shadow-soft border border-gray-100 p-6 lg:p-10 mb-10">
          <div className="flex items-center space-x-2 mb-6">
            <MessageSquare size={22} className="text-primary-600" />
            <h2 className="text-2xl font-bold text-gray-900">
              Questions &amp; Answers ({questions.length})
            </h2>
          </div>

          {isAuthenticated ? (
            <form onSubmit={handleAskQuestion} className="flex flex-col sm:flex-row gap-3 mb-6">
              <input
                type="text"
                required
                minLength={5}
                value={questionText}
                onChange={(e) => setQuestionText(e.target.value)}
                placeholder="Ask a question about specifications, sizing, or warranty..."
                className="input-field flex-1"
              />
              <button type="submit" disabled={submittingQuestion} className="btn-primary px-6">
                {submittingQuestion ? 'Posting...' : 'Ask Question'}
              </button>
            </form>
          ) : (
            <p className="text-sm text-gray-600 mb-6">
              <Link to="/login" className="text-primary-600 font-medium underline">Sign in</Link> to ask a question about this product.
            </p>
          )}

          {questions.length === 0 ? (
            <p className="text-sm text-gray-500">No questions yet.</p>
          ) : (
            <div className="space-y-4">
              {questions.map((q) => (
                <div key={q.id} className="p-4 bg-gray-50 rounded-xl border border-gray-100 space-y-2">
                  <div className="flex items-center justify-between text-xs text-gray-500">
                    <span className="font-semibold text-gray-800">Q: {q.question}</span>
                    <span>{q.user_name}</span>
                  </div>
                  {q.answer ? (
                    <p className="text-sm text-gray-700 pl-3 border-l-2 border-primary-500">
                      <strong className="text-primary-700">A:</strong> {q.answer}
                    </p>
                  ) : (
                    <p className="text-xs text-gray-400 italic">Awaiting store response</p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Related Products */}
        {relatedProducts.length > 0 && (
          <div>
            <h2 className="text-2xl font-bold text-gray-900 mb-6">You May Also Like</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {relatedProducts.map((rel) => (
                <ProductCard key={rel.id} product={rel} />
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default ProductDetail;
