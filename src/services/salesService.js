/**
 * Sales & Invoices API service.
 */

import { ENDPOINTS } from '../config/api';
import { apiClient } from './apiClient';

export const salesService = {
  getSales: async (params = {}, options = {}) => {
    return await apiClient.get(ENDPOINTS.GET_SALES, params, options);
  },

  getSaleDetail: async (saleId, options = {}) => {
    return await apiClient.get(ENDPOINTS.GET_SALE_DETAIL, { sale_id: saleId }, options);
  },

  createSale: async (payload) => {
    return await apiClient.post(ENDPOINTS.ADD_SALE, payload);
  },

  updateSale: async (payload) => {
    return await apiClient.post(ENDPOINTS.UPDATE_SALE, payload);
  },

  deleteSale: async (saleId) => {
    return await apiClient.post(ENDPOINTS.DELETE_SALE, { id: saleId, sale_id: saleId });
  },
};

export default salesService;
