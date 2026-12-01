/**
 * Party / Customer API service.
 */

import { ENDPOINTS } from '../config/api';
import { apiClient } from './apiClient';

export const partyService = {
  getParties: async (params = {}, options = {}) => {
    return await apiClient.get(ENDPOINTS.GET_PARTIES, params, options);
  },

  customerLookup: async (phone) => {
    const clean = String(phone || '').replace(/\D/g, '');
    return await apiClient.get(ENDPOINTS.CUSTOMER_LOOKUP, { phone: clean });
  },

  addParty: async (payload) => {
    return await apiClient.post(ENDPOINTS.ADD_PARTY, payload);
  },

  updateParty: async (payload) => {
    return await apiClient.post(ENDPOINTS.UPDATE_PARTY, payload);
  },

  deleteParty: async (id) => {
    return await apiClient.post(ENDPOINTS.DELETE_PARTY, { id });
  },
};

export default partyService;
