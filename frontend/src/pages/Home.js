import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Truck,
  ShieldCheck,
  RotateCcw,
  Headphones,
  Sparkles,
  Flame,
  ShoppingBag,
} from 'lucide-react';
import ProductCard from '../components/ProductCard';
import QuickViewModal from '../components/QuickViewModal';
import { SkeletonGrid } from '../components/SkeletonCard';
import { api, endpoints } from '../api/api';

const Home = () => {
  const [featuredProducts, setFeaturedProducts] = useState([]);
  const [dealProducts, setDealProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [recentProducts, setRecentProducts] = useState([]);
  const [quickViewProduct, setQuickViewProduct] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadHomeData();
    try {
      const saved = JSON.parse(localStorage.getItem('recently_viewed') || '[]');
      if (Array.isArray(saved)) setRecentProducts(saved.slice(0, 4));
    } catch {
      setRecentProducts([]);
    }
  }, []);

  const loadHomeData = async () => {
    try {
      setLoading(true);
      const [productsResponse, dealsResponse, categoriesResponse] = await Promise.all([
        api.get(`${endpoints.products.featured}?limit=4`),
        api.get(`${endpoints.products.deals}?limit=4`).catch(() => ({ data: [] })),
        api.get(endpoints.products.categories),
      ]);
      setFeaturedProducts(productsResponse.data || []);
      setDealProducts(dealsResponse.data || []);
      setCategories(categoriesResponse.data || []);
    } catch (error) {
      console.error('Failed to load home data:', error);
    } finally {
      setLoading(false);
    }
  };

  const trustBadges = [
    { icon: Truck, title: 'Free Shipping', desc: 'On all orders over ₹499' },
    { icon: RotateCcw, title: '30-Day Returns', desc: 'Hassle-free exchanges & refunds' },
    { icon: ShieldCheck, title: 'Secure Checkout', desc: 'Protected payments & data' },
    { icon: Headphones, title: '24/7 Support', desc: 'Dedicated customer care team' },
  ];

  return (
    <div className="min-h-screen bg-white">
      {/* Hero Section */}
      <section className="relative bg-gradient-to-br from-primary-700 via-primary-800 to-secondary-900 text-white py-16 lg:py-24 overflow-hidden">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
          <div className="grid lg:grid-cols-2 gap-12 items-center">
            <div className="space-y-6">
              <div className="inline-flex items-center space-x-2 bg-white/15 backdrop-blur-sm px-4 py-1.5 rounded-full text-sm font-medium text-primary-100">
                <Sparkles size={15} className="text-yellow-300" />
                <span>New Season Collection &middot; Up to 15% Off</span>
              </div>

              <h1 className="text-4xl md:text-6xl font-bold leading-tight tracking-tight">
                Everything You Love,
                <span className="block text-primary-200">Delivered Fast</span>
              </h1>

              <p className="text-lg md:text-xl text-primary-100 max-w-lg leading-relaxed">
                Explore curated electronics, apparel, and everyday essentials with transparent Rupee pricing, verified specs, and instant order tracking.
              </p>

              <div className="flex flex-col sm:flex-row gap-4 pt-2">
                <Link
                  to="/products"
                  className="bg-accent-600 hover:bg-accent-700 text-white font-semibold text-lg px-8 py-3.5 rounded-xl inline-flex items-center justify-center space-x-2 shadow-strong transition-all"
                >
                  <span>Shop Now</span>
                  <ArrowRight size={20} />
                </Link>
                <a
                  href="#categories"
                  className="bg-white/10 hover:bg-white hover:text-primary-800 text-white border border-white/40 font-semibold text-lg px-8 py-3.5 rounded-xl inline-flex items-center justify-center transition-all"
                >
                  Browse Categories
                </a>
              </div>
            </div>

            {/* Editorial Visual Grid */}
            <div className="hidden lg:grid grid-cols-2 gap-4">
              {categories.slice(0, 4).map((cat) => (
                <Link
                  key={cat.id}
                  to={`/products?category=${encodeURIComponent(cat.name)}`}
                  className="group relative h-44 rounded-2xl overflow-hidden shadow-strong border border-white/20"
                >
                  {cat.image_url ? (
                    <img
                      src={cat.image_url}
                      alt={cat.name}
                      className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500"
                    />
                  ) : (
                    <div className="w-full h-full bg-primary-600 flex items-center justify-center">
                      <ShoppingBag size={36} />
                    </div>
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/25 to-transparent flex flex-col justify-end p-4">
                    <span className="font-bold text-lg text-white">{cat.name}</span>
                    <span className="text-xs text-gray-200 group-hover:translate-x-1 transition-transform">
                      Explore &rarr;
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Value Proposition / Trust Strip */}
      <section className="border-b border-gray-200 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-6">
            {trustBadges.map(({ icon: Icon, title, desc }) => (
              <div key={title} className="flex items-center space-x-3.5">
                <div className="w-11 h-11 rounded-xl bg-primary-50 text-primary-600 flex items-center justify-center flex-shrink-0">
                  <Icon size={22} />
                </div>
                <div>
                  <h3 className="font-semibold text-gray-900 text-sm sm:text-base">{title}</h3>
                  <p className="text-xs sm:text-sm text-gray-500">{desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Deals of the Day (only shown when discounted products exist) */}
      {(loading || dealProducts.length > 0) && (
        <section className="py-14 bg-gradient-to-b from-amber-50/60 to-white border-b border-gray-100">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between mb-8 gap-4">
              <div className="flex items-center space-x-3">
                <div className="w-10 h-10 rounded-xl bg-red-100 text-red-600 flex items-center justify-center">
                  <Flame size={22} />
                </div>
                <div>
                  <h2 className="text-2xl sm:text-3xl font-bold text-gray-900">Deals of the Day</h2>
                  <p className="text-sm text-gray-600">Special markdowns on popular picks</p>
                </div>
              </div>
              <Link
                to="/products?on_sale=true"
                className="text-primary-600 hover:text-primary-700 font-semibold text-sm inline-flex items-center space-x-1"
              >
                <span>See All Deals</span>
                <ArrowRight size={15} />
              </Link>
            </div>

            {loading ? (
              <SkeletonGrid count={4} />
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                {dealProducts.map((product) => (
                  <ProductCard
                    key={product.id}
                    product={product}
                    onQuickView={setQuickViewProduct}
                  />
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      {/* Categories Section */}
      <section id="categories" className="py-14 bg-gray-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-10">
            <h2 className="text-3xl font-bold text-gray-900 mb-2">Shop by Category</h2>
            <p className="text-gray-600 max-w-2xl mx-auto">
              Browse our curated departments to find exactly what you need
            </p>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
            {categories.map((category) => (
              <Link
                key={category.id}
                to={`/products?category=${encodeURIComponent(category.name)}`}
                className="group bg-white rounded-2xl overflow-hidden shadow-soft border border-gray-100 hover:shadow-medium hover:border-primary-200 transition-all duration-300"
              >
                <div className="h-36 bg-gray-100 overflow-hidden">
                  {category.image_url ? (
                    <img
                      src={category.image_url}
                      alt={category.name}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center bg-primary-50 text-primary-600">
                      <ShoppingBag size={32} />
                    </div>
                  )}
                </div>
                <div className="p-4 text-center">
                  <h3 className="font-semibold text-gray-900 group-hover:text-primary-600 transition-colors">
                    {category.name}
                  </h3>
                  {category.description && (
                    <p className="text-xs text-gray-500 mt-1 line-clamp-1">{category.description}</p>
                  )}
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Featured Products Section */}
      <section className="py-16 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between mb-10 gap-4">
            <div>
              <h2 className="text-3xl font-bold text-gray-900 mb-2">Featured Products</h2>
              <p className="text-gray-600">Handpicked essentials for everyday life</p>
            </div>
            <Link
              to="/products"
              className="btn-primary inline-flex items-center space-x-2 self-start sm:self-auto"
            >
              <span>View All Products</span>
              <ArrowRight size={16} />
            </Link>
          </div>

          {loading ? (
            <SkeletonGrid count={4} />
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {featuredProducts.map((product) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  onQuickView={setQuickViewProduct}
                />
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Recently Viewed (only shown if shopper has viewed products) */}
      {recentProducts.length > 0 && (
        <section className="py-14 bg-gray-50 border-t border-gray-200">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <h2 className="text-2xl font-bold text-gray-900 mb-6">Recently Viewed</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {recentProducts.map((product) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  onQuickView={setQuickViewProduct}
                />
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Promo & CTA Section */}
      <section className="py-16 bg-gradient-to-r from-secondary-800 to-secondary-900 text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <span className="inline-block bg-accent-600 text-white text-xs font-bold uppercase tracking-wider px-3 py-1 rounded-full mb-4">
            Limited Time Offer
          </span>
          <h2 className="text-3xl font-bold mb-4">Save 15% on Your First Order</h2>
          <p className="text-lg text-secondary-200 mb-8 max-w-2xl mx-auto">
            Apply promo code{' '}
            <code className="bg-white/15 px-2.5 py-1 rounded font-mono text-yellow-300">WELCOME15</code>{' '}
            at checkout, or use{' '}
            <code className="bg-white/15 px-2.5 py-1 rounded font-mono text-yellow-300">FREESHIP</code>{' '}
            for complimentary shipping.
          </p>
          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <Link
              to="/products"
              className="bg-accent-600 hover:bg-accent-700 text-white font-semibold text-lg px-8 py-3 rounded-xl transition-colors"
            >
              Browse Products
            </Link>
            <Link
              to="/signup"
              className="bg-white/10 hover:bg-white hover:text-secondary-900 text-white border border-white/40 font-semibold text-lg px-8 py-3 rounded-xl transition-all"
            >
              Create Account
            </Link>
          </div>
        </div>
      </section>

      <QuickViewModal
        product={quickViewProduct}
        isOpen={Boolean(quickViewProduct)}
        onClose={() => setQuickViewProduct(null)}
      />
    </div>
  );
};

export default Home;
