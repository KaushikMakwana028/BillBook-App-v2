import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  AppState,
  Linking,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';

import { colors, fonts } from '../theme';

const IN_WEBVIEW_SCHEMES = ['http:', 'https:', 'about:', 'data:', 'blob:'];
const PAYMENT_APP_SCHEMES = [
  'upi:',
  'tez:',
  'gpay:',
  'phonepe:',
  'paytmmp:',
  'paytm:',
  'credpay:',
  'bhim:',
  'amazonpay:',
  'whatsapp:',
  'mobikwik:',
  'freecharge:',
];

function parseAndroidIntentUrl(rawUrl) {
  // Format: intent://pay?pa=...#Intent;scheme=tez;package=com.google.android.apps.nbu.paisa.user;S.browser_fallback_url=...;end
  const hashIdx = rawUrl.indexOf('#Intent;');
  const basePart = hashIdx >= 0 ? rawUrl.slice('intent://'.length, hashIdx) : rawUrl.slice('intent://'.length);
  const metaPart = hashIdx >= 0 ? rawUrl.slice(hashIdx + '#Intent;'.length) : '';

  const schemeMatch = metaPart.match(/scheme=([^;]+)/i);
  const pkgMatch = metaPart.match(/package=([^;]+)/i);
  const fallbackMatch = metaPart.match(/S\.browser_fallback_url=([^;]+)/i);

  const scheme = schemeMatch?.[1] || 'upi';
  const targetUrl = `${scheme}://${basePart}`;
  const fallbackUrl = fallbackMatch?.[1] ? decodeURIComponent(fallbackMatch[1]) : null;
  const packageName = pkgMatch?.[1] || null;

  return { targetUrl, fallbackUrl, packageName };
}

async function openExternalPaymentApp(rawUrl, onSwitchedToApp) {
  let targetUrl = rawUrl;
  let fallbackUrl = null;

  if (rawUrl.toLowerCase().startsWith('intent://')) {
    const parsed = parseAndroidIntentUrl(rawUrl);
    targetUrl = parsed.targetUrl;
    fallbackUrl = parsed.fallbackUrl;
  }

  try {
    onSwitchedToApp?.();
    await Linking.openURL(targetUrl);
    return true;
  } catch {
    if (fallbackUrl) {
      try {
        await Linking.openURL(fallbackUrl);
        return true;
      } catch {
        // fall through
      }
    }
    Alert.alert(
      'Payment App Unavailable',
      'The selected UPI / payment app is not installed on this device. Please select another UPI app or pay via Card / Netbanking.'
    );
    return false;
  }
}

export function RazorpayCheckoutModal({
  visible,
  order,
  verifying = false,
  onClose,
  onPaymentSuccess,
  onPaymentFailed,
  onManualVerify,
}) {
  if (!visible || !order?.checkoutUrl) return null;
  return (
    <RazorpayCheckoutBody
      order={order}
      verifying={verifying}
      onClose={onClose}
      onPaymentSuccess={onPaymentSuccess}
      onPaymentFailed={onPaymentFailed}
      onManualVerify={onManualVerify}
    />
  );
}

function RazorpayCheckoutBody({
  order,
  verifying,
  onClose,
  onPaymentSuccess,
  onPaymentFailed,
  onManualVerify,
}) {
  const insets = useSafeAreaInsets();
  const [webLoading, setWebLoading] = useState(true);
  const [switchedToUpiApp, setSwitchedToUpiApp] = useState(false);

  const handledRef = useRef(false);
  const switchedRef = useRef(false);

  useEffect(() => {
    switchedRef.current = switchedToUpiApp;
  }, [switchedToUpiApp]);

  // When returning from external UPI app (GPay / PhonePe / Paytm), wait briefly for WebView JS,
  // then run silent verification fallback if needed.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active' && switchedRef.current && !handledRef.current) {
        setTimeout(() => {
          if (!handledRef.current) {
            onManualVerify?.(true);
          }
        }, 1200);
      }
    });
    return () => sub.remove();
  }, [onManualVerify]);

  const handleShouldStartLoad = (request) => {
    const url = String(request?.url || '');
    const lower = url.toLowerCase();

    if (!url) return false;

    if (IN_WEBVIEW_SCHEMES.some((s) => lower.startsWith(s))) {
      return true;
    }

    if (lower.startsWith('billbook24://')) {
      if (!handledRef.current) {
        onManualVerify?.(true);
      }
      return false;
    }

    if (
      lower.startsWith('intent://') ||
      PAYMENT_APP_SCHEMES.some((s) => lower.startsWith(s))
    ) {
      openExternalPaymentApp(url, () => setSwitchedToUpiApp(true));
      return false;
    }

    // Any other unknown deep link -> attempt Linking safely
    openExternalPaymentApp(url, () => setSwitchedToUpiApp(true));
    return false;
  };

  const handleWebMessage = (event) => {
    const raw = event?.nativeEvent?.data;
    if (!raw) return;

    let msg;
    try {
      msg = JSON.parse(raw);
    } catch {
      return;
    }

    if (msg?.type === 'payment_success') {
      if (handledRef.current) return;
      handledRef.current = true;
      onPaymentSuccess?.({
        orderId: msg.razorpay_order_id || order.orderId,
        paymentId: msg.razorpay_payment_id,
        signature: msg.razorpay_signature,
      });
      return;
    }

    if (msg?.type === 'payment_callback_result') {
      if (handledRef.current) return;
      if (msg.success) {
        handledRef.current = true;
        onManualVerify?.(false);
      } else {
        onPaymentFailed?.(msg.message || 'Payment verification failed.');
      }
      return;
    }

    if (msg?.type === 'payment_failed') {
      onPaymentFailed?.(msg.description || 'Payment failed. Please try again.');
      return;
    }

    if (msg?.type === 'payment_cancelled') {
      onClose?.(false);
    }
  };

  const confirmClose = () => {
    if (verifying) return;
    Alert.alert(
      'Cancel Checkout?',
      'If you already paid in a UPI app, tap "Verify Payment" instead of cancelling.',
      [
        { text: 'Keep Paying', style: 'cancel' },
        {
          text: 'Verify Payment',
          onPress: () => onManualVerify?.(false),
        },
        {
          text: 'Close',
          style: 'destructive',
          onPress: () => onClose?.(true),
        },
      ]
    );
  };

  const inrAmount = `₹${Number(order.amount || 0).toLocaleString('en-IN')}`;

  return (
    <Modal visible animationType="slide" presentationStyle="fullScreen" onRequestClose={confirmClose}>
      <View style={s.screen}>
        {/* Branded Top Bar */}
        <LinearGradient
          colors={colors.gradientNavy}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[s.topBar, { paddingTop: Math.max(insets.top, 12) + 6 }]}
        >
          <View style={s.lockBadge}>
            <Ionicons name="shield-checkmark" size={18} color="#fff" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={s.topTitle} numberOfLines={1}>
              {order.planName || 'Subscription'}
            </Text>
            <Text style={s.topSub}>Razorpay Secure Checkout · {inrAmount}</Text>
          </View>
          <View style={s.amountPill}>
            <Text style={s.amountPillText}>{inrAmount}</Text>
          </View>
          <Pressable onPress={confirmClose} hitSlop={10} style={s.closeBtn}>
            <Ionicons name="close" size={20} color="#fff" />
          </Pressable>
        </LinearGradient>

        {/* WebView Content */}
        <View style={s.webWrap}>
          {Platform.OS === 'web' ? (
            <View style={s.webFallback}>
              <Ionicons name="card-outline" size={44} color={colors.navy} />
              <Text style={s.webFallbackTitle}>Complete Payment in Browser</Text>
              <Text style={s.webFallbackSub}>
                Razorpay WebView is optimized for Android &amp; iOS. Open checkout in a new tab and return here to verify.
              </Text>
              <Pressable
                onPress={() => Linking.openURL(order.checkoutUrl)}
                style={s.primaryBtn}
              >
                <Text style={s.primaryBtnText}>Open Checkout ({inrAmount})</Text>
              </Pressable>
            </View>
          ) : (
            <WebView
              source={{ uri: order.checkoutUrl }}
              style={{ flex: 1, backgroundColor: '#F8FAFC' }}
              javaScriptEnabled
              domStorageEnabled
              thirdPartyCookiesEnabled
              sharedCookiesEnabled
              originWhitelist={['*']}
              setSupportMultipleWindows={false}
              onLoadStart={() => setWebLoading(true)}
              onLoadEnd={() => setWebLoading(false)}
              onShouldStartLoadWithRequest={handleShouldStartLoad}
              onMessage={handleWebMessage}
            />
          )}

          {(webLoading || verifying) && (
            <View style={s.overlay}>
              <View style={s.loaderCard}>
                <ActivityIndicator size="large" color={colors.orange} />
                <Text style={s.loaderTitle}>
                  {verifying ? 'Verifying Payment...' : 'Loading Secure Checkout...'}
                </Text>
                <Text style={s.loaderSub}>
                  {verifying
                    ? 'Confirming transaction with Razorpay'
                    : 'Preparing UPI, Card & Netbanking options'}
                </Text>
              </View>
            </View>
          )}
        </View>

        {/* Bottom Helper Bar */}
        <View style={[s.bottomBar, { paddingBottom: Math.max(insets.bottom, 10) }]}>
          <View style={{ flex: 1 }}>
            <Text style={s.bottomTitle}>
              {switchedToUpiApp ? 'Returned from payment app?' : '100% Encrypted by Razorpay'}
            </Text>
            <Text style={s.bottomSub}>
              {switchedToUpiApp
                ? 'Tap Verify Now if confirmation does not appear automatically.'
                : 'Select UPI (GPay, PhonePe, Paytm), Card, or Netbanking above.'}
            </Text>
          </View>
          <Pressable
            onPress={() => onManualVerify?.(false)}
            disabled={verifying}
            style={({ pressed }) => [s.verifyBtn, pressed && { opacity: 0.88 }]}
          >
            <Text style={s.verifyBtnText}>{verifying ? 'Checking...' : 'Verify Now'}</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#F8FAFC' },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingBottom: 14,
  },
  lockBadge: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  topTitle: { fontFamily: fonts.extrabold, fontSize: 15.5, color: '#fff' },
  topSub: { fontFamily: fonts.medium, fontSize: 11.5, color: 'rgba(255,255,255,0.78)', marginTop: 1 },
  amountPill: {
    backgroundColor: colors.orange,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  amountPillText: { fontFamily: fonts.extrabold, fontSize: 12.5, color: '#fff' },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },

  webWrap: { flex: 1, position: 'relative' },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(248, 250, 252, 0.92)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  loaderCard: {
    backgroundColor: '#fff',
    borderRadius: 20,
    paddingVertical: 24,
    paddingHorizontal: 26,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E8ECF2',
    shadowColor: colors.navy,
    shadowOpacity: 0.08,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 4,
  },
  loaderTitle: { fontFamily: fonts.extrabold, fontSize: 15.5, color: colors.navy, marginTop: 12 },
  loaderSub: { fontFamily: fonts.medium, fontSize: 12.5, color: colors.muted, marginTop: 4, textAlign: 'center' },

  webFallback: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28 },
  webFallbackTitle: { fontFamily: fonts.extrabold, fontSize: 18, color: colors.navy, marginTop: 12 },
  webFallbackSub: {
    fontFamily: fonts.medium,
    fontSize: 13.5,
    color: colors.muted,
    textAlign: 'center',
    marginTop: 6,
    marginBottom: 20,
    lineHeight: 20,
  },
  primaryBtn: {
    backgroundColor: colors.orange,
    borderRadius: 14,
    paddingHorizontal: 24,
    paddingVertical: 14,
  },
  primaryBtnText: { fontFamily: fonts.bold, fontSize: 14.5, color: '#fff' },

  bottomBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#fff',
    paddingHorizontal: 14,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#E8ECF2',
  },
  bottomTitle: { fontFamily: fonts.bold, fontSize: 12.5, color: colors.navy },
  bottomSub: { fontFamily: fonts.medium, fontSize: 11, color: colors.muted, marginTop: 1 },
  verifyBtn: {
    backgroundColor: colors.navy,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  verifyBtnText: { fontFamily: fonts.bold, fontSize: 12.5, color: '#fff' },
});
