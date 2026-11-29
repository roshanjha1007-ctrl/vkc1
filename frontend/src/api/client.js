import axios from 'axios';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
  withCredentials: true,
  headers: { 'Content-Type': 'application/json' },
});

api.interceptors.request.use((config) => {
  if (typeof document !== 'undefined' && !['get', 'head', 'options'].includes(String(config.method || 'get').toLowerCase())) {
    const csrfCookie = document.cookie.split('; ').find((part) => part.startsWith('bs_csrf='));
    if (csrfCookie) {
      config.headers = config.headers || {};
      config.headers['X-CSRF-Token'] = decodeURIComponent(csrfCookie.slice('bs_csrf='.length));
    }
  }
  return config;
});

export default api;
