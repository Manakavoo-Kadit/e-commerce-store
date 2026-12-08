import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Search, Filter, Grid, List, ChevronLeft, ChevronRight, X } from 'lucide-react';
import ProductCard from '../components/ProductCard';
import QuickViewModal from '../components/QuickViewModal';
import { SkeletonGrid } from '../components/SkeletonCard';
import { api, endpoints } from '../api/api';

const Products = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [products, setProducts] = useState([]);
  const [filterMeta, setFilterMeta] = useState({
    categories: [],
    brands: [],
    has_ratings: false,
    has_discounts: false,
  });
  const [loading, setLoading] = useState(true);
  const [totalProducts, setTotalProducts] = useState(0);
  const [currentPage, setCurrentPage] = useState(parseInt(searchParams.get('page') || '1'));
  const [viewMode, setViewMode] = useState('grid');
  const [showFilters, setShowFilters] = useState(false);
  const [quickViewProduct, setQuickViewProduct] = useState(null);

  // Filter states
  const [searchQuery, setSearchQuery] = useState(searchParams.get('search') || '');
  const [selectedCategory, setSelectedCategory] = useState(searchParams.get('category') || '');
  const [selectedBrand, setSelectedBrand] = useState(searchParams.get('brand') || '');
  const [priceRange, setPriceRange] = useState({
    min: searchParams.get('min_price') || '',
    max: searchParams.get('max_price') || '',
  });
  const [minRating, setMinRating] = useState(searchParams.get('min_rating') || '');
  const [inStockOnly, setInStockOnly] = useState(searchParams.get('in_stock') === 'true');
  const [onSaleOnly, setOnSaleOnly] = useState(searchParams.get('on_sale') === 'true');
  const [sortBy, setSortBy] = useState(searchParams.get('sort_by') || 'name');
  const [sortOrder, setSortOrder] = useState(searchParams.get('sort_order') || 'asc');

  const itemsPerPage = 12;
  const isInternalUpdate = useRef(false);

  const loadProducts = useCallback(async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams({
        page: currentPage.toString(),
        limit: itemsPerPage.toString(),
        sort_by: sortBy,
        sort_order: sortOrder,
      });

      if (searchQuery) params.append('search', searchQuery);
      if (selectedCategory) params.append('category', selectedCategory);
      if (selectedBrand) params.append('brand', selectedBrand);
      if (priceRange.min) params.append('min_price', priceRange.min);
      if (priceRange.max) params.append('max_price', priceRange.max);
      if (minRating) params.append('min_rating', minRating);
      if (inStockOnly) params.append('in_stock', 'true');
      if (onSaleOnly) params.append('on_sale', 'true');

      const response = await api.get(`${endpoints.products.list}?${params}`);
      setProducts(response.data.products || []);
      setTotalProducts(response.data.total || 0);

      const currentParams = new URLSearchParams(searchParams);
      const keys = [
        'page', 'search', 'category', 'brand', 'min_price',
        'max_price', 'min_rating', 'in_stock', 'on_sale', 'sort_by', 'sort_order',
      ];
      const paramsChanged = keys.some((k) => currentParams.get(k) !== params.get(k));

      if (paramsChanged) {
        isInternalUpdate.current = true;
        setSearchParams(params, { replace: true });
      }
    } catch (error) {
      console.error('Failed to load products:', error);
    } finally {
      setLoading(false);
    }
  }, [
    currentPage, searchQuery, selectedCategory, selectedBrand,
    priceRange, minRating, inStockOnly, onSaleOnly, sortBy, sortOrder,
    searchParams, setSearchParams,
  ]);

  useEffect(() => {
    if (isInternalUpdate.current) {
      isInternalUpdate.current = false;
      return;
    }

    setSearchQuery(searchParams.get('search') || '');
    setSelectedCategory(searchParams.get('category') || '');
    setSelectedBrand(searchParams.get('brand') || '');
    setPriceRange({
      min: searchParams.get('min_price') || '',
      max: searchParams.get('max_price') || '',
    });
    setMinRating(searchParams.get('min_rating') || '');
    setInStockOnly(searchParams.get('in_stock') === 'true');
    setOnSaleOnly(searchParams.get('on_sale') === 'true');
    setSortBy(searchParams.get('sort_by') || 'name');
    setSortOrder(searchParams.get('sort_order') || 'asc');
    setCurrentPage(parseInt(searchParams.get('page') || '1'));
  }, [searchParams]);

  useEffect(() => {
    loadProducts();
  }, [loadProducts]);

  useEffect(() => {
    api
      .get(endpoints.products.filtersMeta, { timeout: 5000 })
      .then((res) => setFilterMeta(res.data || {}))
      .catch(() => {});
  }, []);

  const clearFilters = () => {
    setSearchQuery('');
    setSelectedCategory('');
    setSelectedBrand('');
    setPriceRange({ min: '', max: '' });
    setMinRating('');
    setInStockOnly(false);
    setOnSaleOnly(false);
    setSortBy('name');
    setSortOrder('asc');
    setCurrentPage(1);
  };

  const hasActiveFilters = Boolean(
    searchQuery ||
    selectedCategory ||
    selectedBrand ||
    priceRange.min ||
    priceRange.max ||
    minRating ||
    inStockOnly ||
    onSaleOnly
  );

  const totalPages = Math.ceil(totalProducts / itemsPerPage);

  const renderPagination = () => {
    if (totalPages <= 1) return null;

    const pages = [];
    const startPage = Math.max(1, currentPage - 2);
    const endPage = Math.min(totalPages, currentPage + 2);
    for (let i = startPage; i <= endPage; i++) {
      pages.push(i);
    }

    return (
      <div className="flex items-center justify-center space-x-2 mt-10">
        <button
          onClick={() => setCurrentPage(Math.max(1, currentPage - 1))}
          disabled={currentPage === 1}
          className="p-2 rounded-lg border border-gray-300 bg-white disabled:opacity-50 disabled:cursor-not-allowed hover:bg-gray-50"
        >
          <ChevronLeft size={16} />
        </button>

        {pages.map((page) => (
          <button
            key={page}
            onClick={() => setCurrentPage(page)}
            className={`px-3.5 py-2 rounded-lg border text-sm font-medium ${
              page === currentPage
                ? 'bg-primary-600 text-white border-primary-600'
                : 'bg-white border-gray-300 hover:bg-gray-50'
            }`}
          >
            {page}
          </button>
        ))}

        <button
          onClick={() => setCurrentPage(Math.min(totalPages, currentPage + 1))}
          disabled={currentPage === totalPages}
          className="p-2 rounded-lg border border-gray-300 bg-white disabled:opacity-50 disabled:cursor-not-allowed hover:bg-gray-50"
        >
          <ChevronRight size={16} />
        </button>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-gray-50 py-8">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="mb-6">
          <h1 className="text-3xl font-bold text-gray-900 mb-1">
            {selectedCategory ? selectedCategory : onSaleOnly ? 'Deals & Offers' : 'All Products'}
          </h1>
          <p className="text-gray-600 text-sm">
            {totalProducts} product{totalProducts !== 1 ? 's' : ''} found
            {searchQuery && ` for "${searchQuery}"`}
          </p>
        </div>

        {/* Search, Sort, and Filters Bar */}
        <div className="bg-white rounded-2xl shadow-soft border border-gray-100 p-5 mb-6">
          <div className="flex flex-col lg:flex-row gap-4">
            <div className="flex-1">
              <form onSubmit={(e) => { e.preventDefault(); setCurrentPage(1); }} className="relative">
                <input
                  type="text"
                  placeholder="Search products by name, brand, or category..."
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="w-full pl-4 pr-20 py-2.5 border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                />
                <div className="absolute right-2 top-1/2 transform -translate-y-1/2 flex items-center space-x-1">
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => { setSearchQuery(''); setCurrentPage(1); }}
                      className="p-1 text-gray-400 hover:text-red-600 transition-colors"
                      title="Clear search"
                    >
                      <X size={16} />
                    </button>
                  )}
                  <button
                    type="submit"
                    className="p-1.5 text-gray-400 hover:text-primary-600 transition-colors"
                    title="Search"
                  >
                    <Search size={18} />
                  </button>
                </div>
              </form>
            </div>

            <div className="flex items-center space-x-3">
              <select
                value={`${sortBy}-${sortOrder}`}
                onChange={(e) => {
                  const [field, order] = e.target.value.split('-');
                  setSortBy(field);
                  setSortOrder(order);
                  setCurrentPage(1);
                }}
                className="input-field py-2.5 text-sm min-w-[170px]"
              >
                <option value="name-asc">Name: A to Z</option>
                <option value="name-desc">Name: Z to A</option>
                <option value="price-asc">Price: Low to High</option>
                <option value="price-desc">Price: High to Low</option>
                {filterMeta.has_ratings && <option value="rating-desc">Highest Rated</option>}
                <option value="newest-desc">Newest Arrivals</option>
              </select>

              <div className="flex items-center space-x-1">
                <button
                  onClick={() => setViewMode('grid')}
                  className={`p-2.5 rounded-lg border ${
                    viewMode === 'grid'
                      ? 'bg-primary-600 text-white border-primary-600'
                      : 'border-gray-300 hover:bg-gray-50'
                  }`}
                  title="Grid view"
                >
                  <Grid size={18} />
                </button>
                <button
                  onClick={() => setViewMode('list')}
                  className={`p-2.5 rounded-lg border ${
                    viewMode === 'list'
                      ? 'bg-primary-600 text-white border-primary-600'
                      : 'border-gray-300 hover:bg-gray-50'
                  }`}
                  title="List view"
                >
                  <List size={18} />
                </button>
              </div>

              <button
                onClick={() => setShowFilters(!showFilters)}
                className={`btn-secondary inline-flex items-center space-x-2 py-2.5 ${
                  showFilters ? 'border-primary-500 text-primary-600 bg-primary-50' : ''
                }`}
              >
                <Filter size={16} />
                <span>Filters</span>
              </button>
            </div>
          </div>

          {/* Dynamic Filters Panel (only renders filters that have real values) */}
          {showFilters && (
            <div className="mt-5 pt-5 border-t border-gray-200">
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4 items-end">
                {filterMeta.categories?.length > 0 && (
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1.5">
                      Category
                    </label>
                    <select
                      value={selectedCategory}
                      onChange={(e) => {
                        setSelectedCategory(e.target.value);
                        setCurrentPage(1);
                      }}
                      className="input-field"
                    >
                      <option value="">All Categories</option>
                      {filterMeta.categories.map((cat) => (
                        <option key={cat} value={cat}>{cat}</option>
                      ))}
                    </select>
                  </div>
                )}

                {filterMeta.brands?.length > 0 && (
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1.5">
                      Brand
                    </label>
                    <select
                      value={selectedBrand}
                      onChange={(e) => {
                        setSelectedBrand(e.target.value);
                        setCurrentPage(1);
                      }}
                      className="input-field"
                    >
                      <option value="">All Brands</option>
                      {filterMeta.brands.map((brand) => (
                        <option key={brand} value={brand}>{brand}</option>
                      ))}
                    </select>
                  </div>
                )}

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1.5">
                    Min Price (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    placeholder="0"
                    value={priceRange.min}
                    onChange={(e) => {
                      setPriceRange((prev) => ({ ...prev, min: e.target.value }));
                      setCurrentPage(1);
                    }}
                    className="input-field"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1.5">
                    Max Price (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    placeholder="20000"
                    value={priceRange.max}
                    onChange={(e) => {
                      setPriceRange((prev) => ({ ...prev, max: e.target.value }));
                      setCurrentPage(1);
                    }}
                    className="input-field"
                  />
                </div>

                {filterMeta.has_ratings && (
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1.5">
                      Customer Rating
                    </label>
                    <select
                      value={minRating}
                      onChange={(e) => {
                        setMinRating(e.target.value);
                        setCurrentPage(1);
                      }}
                      className="input-field"
                    >
                      <option value="">Any Rating</option>
                      <option value="4">4★ &amp; above</option>
                      <option value="3">3★ &amp; above</option>
                    </select>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-4 pb-2 md:col-span-2">
                  <label className="inline-flex items-center space-x-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={inStockOnly}
                      onChange={(e) => {
                        setInStockOnly(e.target.checked);
                        setCurrentPage(1);
                      }}
                      className="rounded border-gray-300 text-primary-600 focus:ring-primary-500 h-4 w-4"
                    />
                    <span className="text-sm font-medium text-gray-700">In Stock Only</span>
                  </label>

                  {filterMeta.has_discounts && (
                    <label className="inline-flex items-center space-x-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={onSaleOnly}
                        onChange={(e) => {
                          setOnSaleOnly(e.target.checked);
                          setCurrentPage(1);
                        }}
                        className="rounded border-gray-300 text-primary-600 focus:ring-primary-500 h-4 w-4"
                      />
                      <span className="text-sm font-medium text-gray-700">Deals Only</span>
                    </label>
                  )}

                  {hasActiveFilters && (
                    <button
                      onClick={clearFilters}
                      className="text-sm text-primary-600 hover:text-primary-700 font-medium ml-auto"
                    >
                      Reset All
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Active Filter Chips */}
          {hasActiveFilters && (
            <div className="mt-4 flex flex-wrap items-center gap-2">
              {selectedCategory && (
                <button
                  onClick={() => { setSelectedCategory(''); setCurrentPage(1); }}
                  className="inline-flex items-center space-x-1 bg-primary-50 text-primary-700 px-3 py-1 rounded-full text-xs font-medium hover:bg-primary-100"
                >
                  <span>Category: {selectedCategory}</span>
                  <X size={12} />
                </button>
              )}
              {selectedBrand && (
                <button
                  onClick={() => { setSelectedBrand(''); setCurrentPage(1); }}
                  className="inline-flex items-center space-x-1 bg-primary-50 text-primary-700 px-3 py-1 rounded-full text-xs font-medium hover:bg-primary-100"
                >
                  <span>Brand: {selectedBrand}</span>
                  <X size={12} />
                </button>
              )}
              {searchQuery && (
                <button
                  onClick={() => { setSearchQuery(''); setCurrentPage(1); }}
                  className="inline-flex items-center space-x-1 bg-primary-50 text-primary-700 px-3 py-1 rounded-full text-xs font-medium hover:bg-primary-100"
                >
                  <span>Search: "{searchQuery}"</span>
                  <X size={12} />
                </button>
              )}
              {(priceRange.min || priceRange.max) && (
                <button
                  onClick={() => { setPriceRange({ min: '', max: '' }); setCurrentPage(1); }}
                  className="inline-flex items-center space-x-1 bg-primary-50 text-primary-700 px-3 py-1 rounded-full text-xs font-medium hover:bg-primary-100"
                >
                  <span>Price: ₹{priceRange.min || '0'} – ₹{priceRange.max || '∞'}</span>
                  <X size={12} />
                </button>
              )}
              {minRating && (
                <button
                  onClick={() => { setMinRating(''); setCurrentPage(1); }}
                  className="inline-flex items-center space-x-1 bg-primary-50 text-primary-700 px-3 py-1 rounded-full text-xs font-medium hover:bg-primary-100"
                >
                  <span>{minRating}★ &amp; above</span>
                  <X size={12} />
                </button>
              )}
              {inStockOnly && (
                <button
                  onClick={() => { setInStockOnly(false); setCurrentPage(1); }}
                  className="inline-flex items-center space-x-1 bg-primary-50 text-primary-700 px-3 py-1 rounded-full text-xs font-medium hover:bg-primary-100"
                >
                  <span>In Stock Only</span>
                  <X size={12} />
                </button>
              )}
              {onSaleOnly && (
                <button
                  onClick={() => { setOnSaleOnly(false); setCurrentPage(1); }}
                  className="inline-flex items-center space-x-1 bg-primary-50 text-primary-700 px-3 py-1 rounded-full text-xs font-medium hover:bg-primary-100"
                >
                  <span>Deals Only</span>
                  <X size={12} />
                </button>
              )}
            </div>
          )}
        </div>

        {/* Products Grid / List */}
        {loading && products.length === 0 ? (
          <SkeletonGrid count={8} />
        ) : products.length === 0 ? (
          <div className="bg-white rounded-2xl shadow-soft text-center py-16 px-4">
            <div className="text-gray-400 text-5xl mb-4">🔍</div>
            <h3 className="text-xl font-semibold text-gray-900 mb-2">No products found</h3>
            <p className="text-gray-600 mb-6">
              Try adjusting your search or filter criteria
            </p>
            <button onClick={clearFilters} className="btn-primary">
              Clear Filters
            </button>
          </div>
        ) : (
          <div
            className={`grid gap-6 ${
              viewMode === 'grid'
                ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4'
                : 'grid-cols-1'
            }`}
          >
            {products.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                viewMode={viewMode}
                onQuickView={setQuickViewProduct}
              />
            ))}
          </div>
        )}

        {renderPagination()}
      </div>

      <QuickViewModal
        product={quickViewProduct}
        isOpen={Boolean(quickViewProduct)}
        onClose={() => setQuickViewProduct(null)}
      />
    </div>
  );
};

export default Products;
