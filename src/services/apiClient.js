/**
 * Centralized HTTP client with JWT Bearer token management, timeout protection, and GET caching.
 */

import { BASE_URL } from '../config/api';
import { storage } from '../utils/storage';

export const TOKEN_STORAGE_KEY = 'billbook_token';

class ApiClient {
  constructor() {
    this.token = null;
    this.cache = new Map();
    this.defaultTimeout = 30000;
    this.onPlanExpired = null;
  }

  setPlanExpiredHandler(handler) {
    this.onPlanExpired = typeof handler === 'function' ? handler : null;
  }

  setToken(token) {
    this.token = token || null;
    this.cache.clear();
  }

  clearToken() {
    this.token = null;
    this.cache.clear();
  }

  clearCache() {
    this.cache.clear();
  }

  buildUrl(endpoint, params = {}) {
    const base = BASE_URL.endsWith('/') ? BASE_URL : `${BASE_URL}/`;
    const cleanEndpoint = endpoint.startsWith('/') ? endpoint.slice(1) : endpoint;
    let url = `${base}${cleanEndpoint}`;

    const paramKeys = Object.keys(params).filter((key) => {
      const val = params[key];
      return val !== undefined && val !== null && val !== '';
    });

    if (paramKeys.length > 0) {
      const queryString = paramKeys
        .map((k) => `${encodeURIComponent(k)}=${encodeURIComponent(params[k])}`)
        .join('&');
      url += (url.includes('?') ? '&' : '?') + queryString;
    }

    return url;
  }

  sendFormDataXhr(url, method, body, requestHeaders, timeout) {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open(method, url);
      xhr.timeout = timeout;

      Object.entries(requestHeaders).forEach(([k, v]) => {
        if (v !== undefined && v !== null && k.toLowerCase() !== 'content-type') {
          xhr.setRequestHeader(k, String(v));
        }
      });

      xhr.onload = () => {
        resolve({
          ok: xhr.status >= 200 && xhr.status < 300,
          status: xhr.status,
          text: async () => xhr.responseText || '',
        });
      };

      xhr.onerror = () => {
        reject(new Error('Network request failed. Please check your internet connection.'));
      };

      xhr.ontimeout = () => {
        const timeoutErr = new Error('Connection timed out. Please check your network connection.');
        timeoutErr.name = 'AbortError';
        reject(timeoutErr);
      };

      xhr.send(body);
    });
  }

  async request(endpoint, options = {}) {
    const {
      method = 'GET',
      params = {},
      body = null,
      headers = {},
      isFormData = false,
      useCache = true,
      cacheTTL = 30000,
      timeout = this.defaultTimeout,
    } = options;

    const url = this.buildUrl(endpoint, params);
    const cacheKey = `${method}:${url}`;

    if (method === 'GET' && useCache && this.cache.has(cacheKey)) {
      const cached = this.cache.get(cacheKey);
      if (Date.now() - cached.timestamp < cacheTTL) {
        return cached.data;
      }
    }

    const requestHeaders = {
      Accept: 'application/json',
      ...headers,
    };

    if (!isFormData) {
      requestHeaders['Content-Type'] = 'application/json';
    }

    if (!this.token) {
      try {
        const storedToken = await storage.getItem(TOKEN_STORAGE_KEY);
        if (storedToken) {
          this.token = storedToken;
        }
      } catch {
        // ignore storage read error
      }
    }

    if (this.token) {
      requestHeaders.Authorization = `Bearer ${this.token}`;
    }

    const useXhrFormData =
      typeof XMLHttpRequest !== 'undefined' &&
      (isFormData || (typeof FormData !== 'undefined' && body instanceof FormData));

    const controller =
      !useXhrFormData && typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timeoutId = controller ? setTimeout(() => controller.abort(), timeout) : null;

    const config = {
      method,
      headers: requestHeaders,
      signal: controller ? controller.signal : undefined,
    };

    if (body) {
      config.body = isFormData ? body : JSON.stringify(body);
    }

    try {
      const response = useXhrFormData
        ? await this.sendFormDataXhr(url, method, body, requestHeaders, timeout)
        : await fetch(url, config);
      if (timeoutId) clearTimeout(timeoutId);

      const text = await response.text();

      let json;
      try {
        json = JSON.parse(text);
      } catch {
        throw new Error(text || `Server responded with status ${response.status}`);
      }

      if (!response.ok && !json.status) {
        if (response.status === 403 && json?.data?.plan_expired && this.onPlanExpired) {
          this.onPlanExpired(json.data.subscription || null);
        }
        const error = new Error(json.message || `Request failed with code ${response.status}`);
        error.response = { data: json, status: response.status };
        throw error;
      }

      if (method === 'GET' && json?.status) {
        this.cache.set(cacheKey, { timestamp: Date.now(), data: json });
      }

      if (method !== 'GET') {
        this.cache.clear();
      }

      return json;
    } catch (error) {
      if (timeoutId) clearTimeout(timeoutId);

      if (error.name === 'AbortError') {
        const timeoutErr = new Error('Connection timed out. Please check your network connection.');
        timeoutErr.response = {
          data: { status: false, message: 'Request timed out. Please try again.' },
          status: 408,
        };
        throw timeoutErr;
      }

      if (!error.response) {
        error.response = {
          data: {
            status: false,
            message: error.message || 'Network request failed. Please check your internet connection.',
          },
        };
      }
      throw error;
    }
  }

  get(endpoint, params = {}, options = {}) {
    return this.request(endpoint, {
      method: 'GET',
      params,
      useCache: options.useCache !== undefined ? options.useCache : true,
      cacheTTL: options.cacheTTL || 30000,
      ...options,
    });
  }

  post(endpoint, body = {}, isFormData = false, options = {}) {
    return this.request(endpoint, { method: 'POST', body, isFormData, ...options });
  }

  put(endpoint, body = {}, isFormData = false, options = {}) {
    return this.request(endpoint, { method: 'PUT', body, isFormData, ...options });
  }

  delete(endpoint, body = {}, options = {}) {
    return this.request(endpoint, { method: 'DELETE', body, ...options });
  }
}

export const apiClient = new ApiClient();
export default apiClient;
