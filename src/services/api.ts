import axios from 'axios';
let onUnauthorized: (() => void) | undefined;

export const setUnauthorizedHandler = (handler: () => void) => {
  onUnauthorized = handler;
};

// Determine the base URL based on environment
const getBaseURL = () => {
  // Importing this module in a Node/SSR renderer must not require a DOM.
  if (typeof window === 'undefined') return undefined;
  // In production, use environment variable
  if (import.meta.env.PROD) {
    return import.meta.env.VITE_API_URL || window.location.origin;
  }
  
  // In development mode - use the WebContainer internal URL
  if (import.meta.env.DEV) {
    // The backend should be accessible on the same host but different port
    const currentOrigin = window.location.origin;
    // Replace the port with 5000 for the backend
    const backendURL = currentOrigin.replace(/:\d+/, ':5000');
    return backendURL;
  }
  
  // Fallback
  return window.location.origin;
};

const baseURL = getBaseURL();

console.log('API Base URL:', baseURL);
console.log('Environment:', import.meta.env.MODE);
console.log('Production mode:', import.meta.env.PROD);
console.log('VITE_API_URL:', import.meta.env.VITE_API_URL);

const api = axios.create({
  baseURL,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 10000, // 10 second timeout
});

// Request interceptor for adding auth token
api.interceptors.request.use(
  (config) => {
    const token = typeof localStorage === 'undefined' ? null : localStorage.getItem('token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    console.log('Making request to:', (config.baseURL ?? '') + (config.url ?? ''));
    return config;
  },
  (error) => {
    console.error('Request interceptor error:', error);
    return Promise.reject(error);
  }
);

// Response interceptor for handling errors
api.interceptors.response.use(
  (response) => {
    console.log('Response received:', response.status, response.config.url);
    return response;
  },
  async (error) => {
    console.error('API Error:', {
      message: error.message,
      code: error.code,
      status: error.response?.status,
      url: error.config?.url,
      baseURL: error.config?.baseURL
    });
    
    if (error.response?.status === 401) onUnauthorized?.();
    return Promise.reject(error);
  }
);

export default api;