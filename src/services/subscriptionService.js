/**
 * Subscription Plans & Razorpay Checkout API service.
 */

import { ENDPOINTS } from '../config/api';
import { apiClient } from './apiClient';

export const subscriptionService = {
  getPlans: async (options = {}) => {
    return await apiClient.get(ENDPOINTS.GET_PLANS, {}, options);
  },

  getMySubscription: async (options = {}) => {
    return await apiClient.get(ENDPOINTS.GET_MY_SUBSCRIPTION, {}, options);
  },

  createSubscriptionOrder: async (planId) => {
    return await apiClient.post(ENDPOINTS.CREATE_SUBSCRIPTION_ORDER, { plan_id: planId });
  },

  verifySubscriptionPayment: async (payload) => {
    return await apiClient.post(ENDPOINTS.VERIFY_SUBSCRIPTION_PAYMENT, payload);
  },
};

export default subscriptionService;
