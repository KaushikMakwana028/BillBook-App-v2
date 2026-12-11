/**
 * Authentication API service: login OTP, resend OTP, register, verify OTP, profile & logout.
 */

import { ENDPOINTS } from '../config/api';
import { apiClient } from './apiClient';

export const authService = {
  sendLoginOtp: async (mobile) => {
    return await apiClient.post(ENDPOINTS.SEND_OTP, { mobile });
  },

  resendLoginOtp: async (mobile) => {
    return await apiClient.post(ENDPOINTS.RESEND_OTP, { mobile });
  },

  verifyLoginOtp: async (mobile, otp) => {
    return await apiClient.post(ENDPOINTS.VERIFY_OTP, { mobile, otp });
  },

  registerUser: async (email, mobile) => {
    return await apiClient.post(ENDPOINTS.REGISTER, { email, mobile });
  },

  verifyRegisterOtp: async (payload) => {
    return await apiClient.post(ENDPOINTS.REGISTER_VERIFY_OTP, payload);
  },

  getMyProfile: async () => {
    return await apiClient.get(ENDPOINTS.GET_MY_PROFILE);
  },

  updateMyProfile: async (payload) => {
    const isFormData = typeof FormData !== 'undefined' && payload instanceof FormData;
    return await apiClient.post(ENDPOINTS.UPDATE_MY_PROFILE, payload, isFormData);
  },

  logout: async () => {
    try {
      return await apiClient.post(ENDPOINTS.LOGOUT);
    } catch {
      return { status: true };
    }
  },

  deleteAccount: async (confirmText = 'DELETE') => {
    return await apiClient.post(ENDPOINTS.DELETE_ACCOUNT, { confirm_text: confirmText });
  },
};

export default authService;
