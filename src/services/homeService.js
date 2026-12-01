/**
 * Dashboard / Home analytics API service.
 */

import { ENDPOINTS } from '../config/api';
import { apiClient } from './apiClient';

export const homeService = {
  getDashboardData: async (params = {}, bypassCache = false) => {
    return await apiClient.get(ENDPOINTS.DASHBOARD, params, {
      useCache: !bypassCache,
      cacheTTL: 20000,
    });
  },
};

export default homeService;
