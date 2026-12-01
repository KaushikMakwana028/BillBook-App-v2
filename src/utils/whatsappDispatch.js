import { Alert, Linking } from 'react-native';
import { whatsappService } from '../services/whatsappService';

export async function dispatchInvoiceWhatsApp({
  saleId,
  invoiceNo,
  customerName = '',
  customerPhone = '',
  amountText = '',
  pdfUrl = '',
  isGuest = false,
  onStart,
  onDone,
}) {
  const cleanDigits = String(customerPhone || '').replace(/\D/g, '').slice(-10);
  if (!cleanDigits || cleanDigits.length < 10) {
    Alert.alert('Missing Customer Phone', 'This invoice does not have a valid 10-digit customer phone number.');
    return;
  }

  const openNativeFallback = (reason) => {
    const lineTotal = amountText ? ` for ${amountText}` : '';
    const linkLine = pdfUrl ? `\nView invoice: ${pdfUrl}` : '';
    const greeting = customerName ? `Hello ${customerName},` : 'Hello!';
    const text = encodeURIComponent(
      `${greeting} Here is your Tax Invoice #${invoiceNo || saleId}${lineTotal}.${linkLine}`
    );

    const launchWa = () => {
      Linking.openURL(`whatsapp://send?phone=91${cleanDigits}&text=${text}`).catch(() => {
        Linking.openURL(`https://wa.me/91${cleanDigits}?text=${text}`).catch(() => {
          Alert.alert('WhatsApp', 'Could not open WhatsApp on this device.');
        });
      });
    };

    if (!reason) {
      launchWa();
      return;
    }

    Alert.alert('WhatsApp Dispatch', reason, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Open WhatsApp', onPress: launchWa },
    ]);
  };

  if (isGuest || !saleId) {
    openNativeFallback(null);
    return;
  }

  onStart?.();
  try {
    const res = await whatsappService.sendInvoice(saleId, cleanDigits);
    if (res?.status) {
      const route = String(res?.data?.route || '').toLowerCase();
      const routeMsg =
        route === 'official'
          ? 'via BillBook Official Account (Meta Cloud API)'
          : 'via Connected WhatsApp Account';

      Alert.alert(
        'Invoice Sent',
        `Invoice #${invoiceNo || saleId} was dispatched ${routeMsg} to +91 ${cleanDigits}.`
      );
    } else {
      openNativeFallback(
        res?.message ||
          'Automatic WhatsApp dispatch could not complete. Open WhatsApp app to send manually?'
      );
    }
  } catch (err) {
    openNativeFallback(
      err?.message ||
        'Could not dispatch via server. Open WhatsApp app to send manually?'
    );
  } finally {
    onDone?.();
  }
}

export default dispatchInvoiceWhatsApp;
