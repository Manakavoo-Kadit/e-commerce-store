import axios from 'axios';

// Dynamic base URL: use environment variable or fallback to localhost
const isBrowser = typeof window !== 'undefined';
const isLocal = isBrowser && (
  window.location.hostname === 'localhost' ||
  window.location.hostname === '127.0.0.1'
);

const baseURL = isLocal
  ? 'http://localhost:8000'
  : (process.env.REACT_APP_API_URL || 'http://localhost:8000');

const api = axios.create({
  baseURL: baseURL,
  timeout: 10000,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request interceptor to add auth token
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Response interceptor to handle expired/invalid tokens without breaking login/signup error messages
api.interceptors.response.use(
  (response) => response,
  (error) => {
    const requestUrl = error.config?.url || '';
    const isAuthAttempt =
      requestUrl.includes('/auth/login') || requestUrl.includes('/auth/signup');

    if (error.response?.status === 401 && !isAuthAttempt) {
      localStorage.removeItem('token');
      if (window.location.pathname !== '/login') {
        window.location.href = '/login';
      }
    }
    return Promise.reject(error);
  }
);

// API endpoints with versioning
export const endpoints = {
  auth: {
    login: '/api/v1/auth/login',
    signup: '/api/v1/auth/signup',
    logout: '/api/v1/auth/logout',
    me: '/api/v1/auth/me',
    refresh: '/api/v1/auth/refresh',
    changePassword: '/api/v1/auth/change-password',
    forgotPassword: '/api/v1/auth/forgot-password',
    resetPassword: '/api/v1/auth/reset-password',
    addresses: '/api/v1/auth/addresses',
    addressDetail: (id) => `/api/v1/auth/addresses/${id}`,
  },

  products: {
    list: '/api/v1/products/',
    detail: (id) => `/api/v1/products/${id}`,
    categories: '/api/v1/products/categories',
    featured: '/api/v1/products/featured',
    deals: '/api/v1/products/deals',
    filtersMeta: '/api/v1/products/filters/meta',
    deliveryEstimate: '/api/v1/products/delivery-estimate',
    storeInfo: '/api/v1/products/store-info',
    search: '/api/v1/products/search/suggestions',
    related: (id) => `/api/v1/products/${id}/related`,
    reviews: (id) => `/api/v1/products/${id}/reviews`,
    questions: (id) => `/api/v1/products/${id}/questions`,
  },

  cart: {
    get: '/api/v1/cart',
    add: '/api/v1/cart/add',
    update: (id) => `/api/v1/cart/items/${id}`,
    remove: (id) => `/api/v1/cart/items/${id}`,
    clear: '/api/v1/cart',
    count: '/api/v1/cart/count',
    validatePromo: '/api/v1/cart/validate-promo',
  },

  orders: {
    create: '/api/v1/orders',
    list: '/api/v1/orders',
    detail: (id) => `/api/v1/orders/${id}`,
    tracking: (id) => `/api/v1/orders/${id}/tracking`,
    cancel: (id) => `/api/v1/orders/${id}/cancel`,
    returnOrder: (id) => `/api/v1/orders/${id}/return`,
  },

  admin: {
    stats: '/api/v1/admin/stats',
    products: {
      list: '/api/v1/admin/products',
      create: '/api/v1/admin/products',
      update: (id) => `/api/v1/admin/products/${id}`,
      delete: (id) => `/api/v1/admin/products/${id}`,
    },
    orders: {
      list: '/api/v1/admin/orders',
      detail: (id) => `/api/v1/admin/orders/${id}`,
      updateStatus: (id) => `/api/v1/admin/orders/${id}/status`,
    },
  },

  favorites: {
    list: '/api/v1/favorites',
    add: (productId) => `/api/v1/favorites/${productId}`,
    remove: (productId) => `/api/v1/favorites/${productId}`,
    check: (productId) => `/api/v1/favorites/check/${productId}`,
  },
};

export { api };
