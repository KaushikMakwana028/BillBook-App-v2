import { ENDPOINTS } from '../config/api';
import { apiClient } from './apiClient';

export const invoiceService = {
  getInvoiceSettings: async (options = {}) => {
    return await apiClient.get(ENDPOINTS.GET_INVOICE_SETTINGS, {}, options);
  },

  saveInvoiceSettings: async (payload = {}) => {
    const cleanPayload = {};
    if (payload.template_id !== undefined) cleanPayload.template_id = payload.template_id;
    if (payload.primary_color !== undefined) cleanPayload.primary_color = payload.primary_color;
    if (payload.accent_color !== undefined) cleanPayload.accent_color = payload.accent_color;
    if (payload.signature_url !== undefined) cleanPayload.signature_url = payload.signature_url;
    return await apiClient.post(ENDPOINTS.SAVE_INVOICE_SETTINGS, cleanPayload);
  },

  getInvoiceTemplates: async () => {
    return await apiClient.get(ENDPOINTS.GET_INVOICE_TEMPLATES);
  },

  uploadSignature: async (formData) => {
    return await apiClient.post(ENDPOINTS.UPLOAD_SIGNATURE, formData, true);
  },

  removeSignature: async () => {
    return await apiClient.post(ENDPOINTS.REMOVE_SIGNATURE);
  },
};

export default invoiceService;
