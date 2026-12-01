/**
 * Profile & Business Settings API service.
 */

import { ENDPOINTS } from '../config/api';
import { apiClient } from './apiClient';

export const profileService = {
  getMyProfile: async (options = {}) => {
    return await apiClient.get(ENDPOINTS.GET_MY_PROFILE, {}, options);
  },

  updateMyProfile: async (payload) => {
    const isFormData = typeof FormData !== 'undefined' && payload instanceof FormData;
    return await apiClient.post(ENDPOINTS.UPDATE_MY_PROFILE, payload, isFormData);
  },
};

export default profileService;
