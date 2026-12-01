import { ENDPOINTS } from '../config/api';
import { apiClient } from './apiClient';

const doesProductMatchBarcode = (product, normalizedCode) => {
  if (!product || !normalizedCode) return false;
  const barcode = String(product.barcode || '').trim().toLowerCase();
  const sku = String(product.sku || '').trim().toLowerCase();
  const fallbackCode = product.id ? `bb${String(product.id).padStart(6, '0')}` : '';

  return (
    (barcode && barcode === normalizedCode) ||
    (sku && sku === normalizedCode) ||
    (fallbackCode && fallbackCode === normalizedCode)
  );
};

export const productService = {
  getProducts: async (params = {}, options = {}) => {
    return await apiClient.get(ENDPOINTS.GET_PRODUCTS, params, options);
  },

  getProductDetail: async (productId, options = {}) => {
    return await apiClient.get(ENDPOINTS.GET_PRODUCT_DETAIL, { product_id: productId }, options);
  },

  addProduct: async (payload) => {
    const isFormData = typeof FormData !== 'undefined' && payload instanceof FormData;
    return await apiClient.post(ENDPOINTS.ADD_PRODUCT, payload, isFormData);
  },

  updateProduct: async (payload) => {
    const isFormData = typeof FormData !== 'undefined' && payload instanceof FormData;
    return await apiClient.post(ENDPOINTS.UPDATE_PRODUCT, payload, isFormData);
  },

  deleteProduct: async (id) => {
    return await apiClient.post(ENDPOINTS.DELETE_PRODUCT, { id });
  },

  generateBarcode: async () => {
    return await apiClient.get(ENDPOINTS.GENERATE_BARCODE);
  },

  getBarcodeSheet: async (idsParam) => {
    return await apiClient.get(ENDPOINTS.GET_BARCODE_SHEET, { ids: idsParam });
  },

  findByBarcode: async (rawCode, cachedProducts = []) => {
    const code = String(rawCode || '').trim();
    if (!code) return null;

    const normalized = code.toLowerCase();

    // 1. Fast local match in already-loaded catalog
    const localMatch = (cachedProducts || []).find((p) =>
      doesProductMatchBarcode(p, normalized)
    );
    if (localMatch) {
      return localMatch;
    }

    // 2. Live search on BillBook server
    const res = await apiClient.get(
      ENDPOINTS.GET_PRODUCTS,
      { search: code, limit: 50 },
      { useCache: false }
    );

    if (res?.status && res?.data) {
      const list = Array.isArray(res.data) ? res.data : res.data.products || [];
      const exactMatch = list.find((p) => doesProductMatchBarcode(p, normalized));
      if (exactMatch) {
        return exactMatch;
      }
      if (list.length === 1) {
        return list[0];
      }
    }

    // 3. Fallback for BillBook auto-generated BB000001 barcode format
    const bbMatch = code.match(/^BB0*(\d+)$/i);
    if (bbMatch) {
      const parsedId = parseInt(bbMatch[1], 10);
      if (parsedId > 0) {
        const detailRes = await apiClient.get(
          ENDPOINTS.GET_PRODUCT_DETAIL,
          { product_id: parsedId },
          { useCache: false }
        );
        if (detailRes?.status && detailRes?.data) {
          return detailRes.data;
        }
      }
    }

    return null;
  },
};

export default productService;
