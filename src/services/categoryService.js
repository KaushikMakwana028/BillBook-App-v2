import { ENDPOINTS } from '../config/api';
import { apiClient } from './apiClient';

export const categoryService = {
  getCategories: async (params = {}, options = {}) => {
    return await apiClient.get(ENDPOINTS.GET_CATEGORIES, params, options);
  },

  getCategoryDetail: async (categoryId) => {
    return await apiClient.get(ENDPOINTS.GET_CATEGORY_DETAIL, { category_id: categoryId });
  },

  addCategory: async (payload) => {
    return await apiClient.post(ENDPOINTS.ADD_CATEGORY, payload);
  },

  updateCategory: async (payload) => {
    return await apiClient.post(ENDPOINTS.UPDATE_CATEGORY, payload);
  },

  deleteCategory: async (id) => {
    return await apiClient.post(ENDPOINTS.DELETE_CATEGORY, { id });
  },

  getProductsByCategory: async (categoryId) => {
    return await apiClient.get(ENDPOINTS.GET_PRODUCTS_BY_CATEGORY, { category_id: categoryId });
  },
};

export default categoryService;
