import { ENDPOINTS } from '../config/api';
import { apiClient } from './apiClient';

export const whatsappService = {
  getStatus: async () => {
    return await apiClient.get(ENDPOINTS.WHATSAPP_STATUS);
  },

  getQr: async () => {
    return await apiClient.get(ENDPOINTS.WHATSAPP_QR);
  },

  getPairingCode: async (phone = '') => {
    const cleanPhone = String(phone || '').replace(/\D/g, '');
    return await apiClient.post(ENDPOINTS.WHATSAPP_PAIRING_CODE, { phone: cleanPhone });
  },

  logout: async () => {
    return await apiClient.post(ENDPOINTS.WHATSAPP_LOGOUT);
  },

  sendInvoice: async (saleId, phone = '') => {
    const cleanPhone = String(phone || '').replace(/\D/g, '');
    return await apiClient.post(ENDPOINTS.SEND_INVOICE_WHATSAPP, {
      sale_id: saleId,
      phone: cleanPhone,
    });
  },
};

export default whatsappService;
