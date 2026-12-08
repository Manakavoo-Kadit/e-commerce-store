import React, { useState, useEffect, useRef } from 'react';
import { Link, useNavigate, useLocation, useSearchParams } from 'react-router-dom';
import { Search, ShoppingCart, User, Menu, X, ChevronDown, Heart, Sparkles } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { api, endpoints } from '../api/api';

const QUICK_CATEGORIES = ['Electronics', 'Clothing', 'Home & Garden', 'Sports'];

const Header = () => {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isAccountOpen, setIsAccountOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [suggestions, setSuggestions] = useState([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [favoritesCount, setFavoritesCount] = useState(0);
  const { user, logout, isAuthenticated } = useAuth();
  const { cartItems, openDrawer } = useCart();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const searchBoxRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target)) {
        setShowSuggestions(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Debounced live search suggestions
  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (trimmed.length < 2) {
      setSuggestions([]);
      return;
    }

    const timer = setTimeout(async () => {
      try {
        const res = await api.get(`${endpoints.products.search}?q=${encodeURIComponent(trimmed)}`);
        setSuggestions(res.data?.suggestions || []);
      } catch {
        setSuggestions([]);
      }
    }, 250);

    return () => clearTimeout(timer);
  }, [searchQuery]);

  const handleSearch = (e) => {
    e.preventDefault();
    const trimmedQuery = searchQuery.trim();
    setShowSuggestions(false);
    if (trimmedQuery) {
      navigate(`/products?page=1&limit=12&sort_by=name&sort_order=asc&search=${encodeURIComponent(trimmedQuery)}`);
      setSearchQuery('');
    } else {
      navigate('/products?page=1&limit=12&sort_by=name&sort_order=asc');
      setSearchQuery('');
    }
  };

  const handleSelectSuggestion = (term) => {
    setShowSuggestions(false);
    setSearchQuery('');
    navigate(`/products?page=1&limit=12&sort_by=name&sort_order=asc&search=${encodeURIComponent(term)}`);
  };

  const clearSearch = () => {
    setSearchQuery('');
    setSuggestions([]);
    if (location.pathname === '/products') {
      const newParams = new URLSearchParams(searchParams);
      newParams.delete('search');
      newParams.set('page', '1');
      navigate(`/products?${newParams.toString()}`);
    }
  };

  const handleLogout = () => {
    logout();
    setIsAccountOpen(false);
    navigate('/');
  };

  const cartItemCount = cartItems.reduce((total, item) => total + item.quantity, 0);

  useEffect(() => {
    const updateFavoritesCount = async () => {
      if (!isAuthenticated) {
        setFavoritesCount(0);
        return;
      }

      try {
        const response = await api.get(endpoints.favorites.list);
        setFavoritesCount(response.data?.length || 0);
      } catch (error) {
        setFavoritesCount(0);
      }
    };

    updateFavoritesCount();
    const handleFavoritesChange = () => updateFavoritesCount();
    window.addEventListener('favoritesUpdated', handleFavoritesChange);
    return () => window.removeEventListener('favoritesUpdated', handleFavoritesChange);
  }, [isAuthenticated]);

  return (
    <header className="sticky top-0 z-50 bg-white shadow-soft border-b border-gray-200">
      {/* Announcement Bar */}
      <div className="bg-secondary-900 text-white text-xs sm:text-sm py-2 px-4">
        <div className="max-w-7xl mx-auto flex items-center justify-center space-x-2 text-center">
          <Sparkles size={14} className="text-yellow-400 flex-shrink-0" />
          <span>
            Free shipping on orders <strong>₹499+</strong> &middot; Use code{' '}
            <span className="font-semibold text-yellow-300">SAVE10</span> for 10% off or{' '}
            <span className="font-semibold text-yellow-300">WELCOME15</span> for 15% off!
          </span>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Main Header Row */}
        <div className="flex items-center justify-between h-16">
          {/* Logo */}
          <Link to="/" className="flex items-center space-x-2.5 flex-shrink-0">
            <div className="w-9 h-9 bg-gradient-to-br from-primary-600 to-primary-800 rounded-xl flex items-center justify-center shadow-sm">
              <span className="text-white font-bold text-lg">S</span>
            </div>
            <div className="hidden sm:block">
              <span className="text-xl font-bold text-gray-900 tracking-tight">ShopHub</span>
            </div>
          </Link>

          {/* Search Bar - Desktop */}
          <div className="hidden md:flex flex-1 max-w-xl mx-8 relative" ref={searchBoxRef}>
            <form onSubmit={handleSearch} className="w-full">
              <div className="relative">
                <input
                  type="text"
                  placeholder="Search headphones, apparel, gadgets..."
                  value={searchQuery}
                  onFocus={() => setShowSuggestions(true)}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setShowSuggestions(true);
                  }}
                  className="w-full pl-4 pr-20 py-2.5 bg-gray-50 border border-gray-300 rounded-full text-sm focus:outline-none focus:bg-white focus:ring-2 focus:ring-primary-500 focus:border-transparent transition-all"
                />
                <div className="absolute right-2 top-1/2 transform -translate-y-1/2 flex items-center space-x-1">
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={clearSearch}
                      className="p-1.5 text-gray-400 hover:text-red-600 transition-colors"
                      title="Clear search"
                    >
                      <X size={16} />
                    </button>
                  )}
                  <button
                    type="submit"
                    className="p-1.5 bg-primary-600 text-white rounded-full hover:bg-primary-700 transition-colors"
                    title="Search"
                  >
                    <Search size={16} />
                  </button>
                </div>
              </div>
            </form>

            {/* Search Suggestions Dropdown */}
            {showSuggestions && suggestions.length > 0 && (
              <div className="absolute left-0 right-0 top-full mt-1.5 bg-white rounded-xl shadow-strong border border-gray-200 py-1.5 z-50">
                {suggestions.map((item) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => handleSelectSuggestion(item)}
                    className="w-full px-4 py-2 text-left text-sm text-gray-700 hover:bg-primary-50 hover:text-primary-700 flex items-center space-x-2"
                  >
                    <Search size={14} className="text-gray-400" />
                    <span>{item}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Right side actions */}
          <div className="flex items-center space-x-3 sm:space-x-4">
            {isAuthenticated && (
              <Link
                to="/favorites"
                className="relative p-2 text-gray-600 hover:text-red-500 transition-colors rounded-full hover:bg-gray-100"
                title="Favorites"
              >
                <Heart size={22} />
                {favoritesCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 bg-red-500 text-white text-[11px] rounded-full h-5 w-5 flex items-center justify-center font-semibold">
                    {favoritesCount > 99 ? '99+' : favoritesCount}
                  </span>
                )}
              </Link>
            )}

            {/* Cart Button - opens slide-over CartDrawer */}
            <button
              type="button"
              onClick={openDrawer}
              className="relative p-2 text-gray-600 hover:text-primary-600 transition-colors rounded-full hover:bg-gray-100"
              title="Shopping Cart"
            >
              <ShoppingCart size={22} />
              {cartItemCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 bg-primary-600 text-white text-[11px] rounded-full h-5 w-5 flex items-center justify-center font-semibold">
                  {cartItemCount > 99 ? '99+' : cartItemCount}
                </span>
              )}
            </button>

            {/* Account Menu */}
            {user ? (
              <div className="relative">
                <button
                  onClick={() => setIsAccountOpen(!isAccountOpen)}
                  className="flex items-center space-x-2 px-2.5 py-1.5 text-gray-700 hover:text-primary-600 transition-colors rounded-full hover:bg-gray-100 border border-gray-200"
                >
                  <User size={18} />
                  <span className="hidden sm:block text-sm font-medium">{user.first_name}</span>
                  <ChevronDown size={15} />
                </button>

                {isAccountOpen && (
                  <div className="absolute right-0 mt-2 w-48 bg-white rounded-xl shadow-strong border border-gray-200 py-2 z-50">
                    <Link
                      to="/profile"
                      className="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-50"
                      onClick={() => setIsAccountOpen(false)}
                    >
                      My Account
                    </Link>
                    <Link
                      to="/orders"
                      className="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-50"
                      onClick={() => setIsAccountOpen(false)}
                    >
                      My Orders
                    </Link>
                    <Link
                      to="/cart"
                      className="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-50"
                      onClick={() => setIsAccountOpen(false)}
                    >
                      Shopping Cart
                    </Link>
                    <Link
                      to="/favorites"
                      className="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-50"
                      onClick={() => setIsAccountOpen(false)}
                    >
                      My Favorites
                    </Link>
                    {user.role === 'admin' && (
                      <Link
                        to="/admin"
                        className="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-50"
                        onClick={() => setIsAccountOpen(false)}
                      >
                        Admin Dashboard
                      </Link>
                    )}
                    <hr className="my-1.5" />
                    <button
                      onClick={handleLogout}
                      className="block w-full text-left px-4 py-2 text-sm text-red-600 hover:bg-red-50"
                    >
                      Sign Out
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex items-center space-x-2">
                <Link
                  to="/login"
                  className="text-sm text-gray-700 hover:text-primary-600 transition-colors font-medium px-2 py-1"
                >
                  Sign In
                </Link>
                <Link to="/signup" className="btn-primary text-sm py-1.5 px-4 rounded-full">
                  Sign Up
                </Link>
              </div>
            )}

            {/* Mobile menu button */}
            <button
              onClick={() => setIsMenuOpen(!isMenuOpen)}
              className="md:hidden p-2 text-gray-600 hover:text-primary-600 transition-colors"
            >
              {isMenuOpen ? <X size={24} /> : <Menu size={24} />}
            </button>
          </div>
        </div>

        {/* Category Sub-Navigation Bar (Desktop) */}
        <nav className="hidden md:flex items-center space-x-6 py-2.5 border-t border-gray-100 text-sm">
          <Link
            to="/products"
            className={`font-medium transition-colors ${
              location.pathname === '/products' && !searchParams.get('category')
                ? 'text-primary-600'
                : 'text-gray-600 hover:text-primary-600'
            }`}
          >
            All Products
          </Link>
          {QUICK_CATEGORIES.map((cat) => (
            <Link
              key={cat}
              to={`/products?category=${encodeURIComponent(cat)}`}
              className={`transition-colors ${
                searchParams.get('category') === cat
                  ? 'text-primary-600 font-medium'
                  : 'text-gray-600 hover:text-primary-600'
              }`}
            >
              {cat}
            </Link>
          ))}
          <Link
            to="/orders"
            className="ml-auto text-gray-600 hover:text-primary-600 transition-colors"
          >
            Track Orders
          </Link>
        </nav>

        {/* Mobile Search & Menu */}
        {isMenuOpen && (
          <div className="md:hidden py-4 border-t border-gray-200 space-y-4">
            <form onSubmit={handleSearch}>
              <div className="relative">
                <input
                  type="text"
                  placeholder="Search products..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-4 pr-12 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500"
                />
                <button
                  type="submit"
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-gray-500 hover:text-primary-600"
                >
                  <Search size={18} />
                </button>
              </div>
            </form>

            <div className="space-y-1">
              <Link
                to="/products"
                className="block px-3 py-2 text-gray-700 hover:bg-gray-50 rounded-lg font-medium"
                onClick={() => setIsMenuOpen(false)}
              >
                All Products
              </Link>
              {QUICK_CATEGORIES.map((cat) => (
                <Link
                  key={cat}
                  to={`/products?category=${encodeURIComponent(cat)}`}
                  className="block px-3 py-2 text-gray-600 hover:bg-gray-50 rounded-lg text-sm"
                  onClick={() => setIsMenuOpen(false)}
                >
                  {cat}
                </Link>
              ))}
              <Link
                to="/cart"
                className="block px-3 py-2 text-gray-700 hover:bg-gray-50 rounded-lg"
                onClick={() => setIsMenuOpen(false)}
              >
                Cart ({cartItemCount})
              </Link>
              {isAuthenticated && (
                <Link
                  to="/favorites"
                  className="block px-3 py-2 text-gray-700 hover:bg-gray-50 rounded-lg"
                  onClick={() => setIsMenuOpen(false)}
                >
                  My Favorites {favoritesCount > 0 && `(${favoritesCount})`}
                </Link>
              )}
              <Link
                to="/orders"
                className="block px-3 py-2 text-gray-700 hover:bg-gray-50 rounded-lg"
                onClick={() => setIsMenuOpen(false)}
              >
                My Orders
              </Link>
              {user?.role === 'admin' && (
                <Link
                  to="/admin"
                  className="block px-3 py-2 text-gray-700 hover:bg-gray-50 rounded-lg"
                  onClick={() => setIsMenuOpen(false)}
                >
                  Admin Dashboard
                </Link>
              )}
            </div>
          </div>
        )}
      </div>
    </header>
  );
};

export default Header;
