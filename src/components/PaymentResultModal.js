import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';

import { colors, fonts } from '../theme';

const formatDate = (iso) => {
  if (!iso) return '—';
  const d = new Date(String(iso).replace(' ', 'T'));
  if (Number.isNaN(d.getTime())) return String(iso).slice(0, 10);
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};

const inr = (n) => `₹${(Number(n) || 0).toLocaleString('en-IN')}`;

export function PaymentResultModal({
  state,
  busy = false,
  onClose,
  onCheckStatus,
  onResumeCheckout,
}) {
  if (!state?.visible) return null;
  return (
    <PaymentResultBody
      state={state}
      busy={busy}
      onClose={onClose}
      onCheckStatus={onCheckStatus}
      onResumeCheckout={onResumeCheckout}
    />
  );
}

function PaymentResultBody({ state, busy, onClose, onCheckStatus, onResumeCheckout }) {
  const [scaleAnim] = useState(() => new Animated.Value(0.4));
  const [fadeAnim] = useState(() => new Animated.Value(0));

  useEffect(() => {
    Animated.parallel([
      Animated.spring(scaleAnim, {
        toValue: 1,
        friction: 5,
        tension: 70,
        useNativeDriver: true,
      }),
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 280,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start();
  }, [scaleAnim, fadeAnim]);

  const mode = state.mode; // 'success' | 'recovered_pending' | 'failed'
  const sub = state.subscription || null;
  const order = state.order || null;

  if (mode === 'success') {
    return (
      <Modal visible transparent animationType="fade" onRequestClose={onClose}>
        <View style={s.backdrop}>
          <Animated.View style={[s.card, { opacity: fadeAnim, transform: [{ scale: scaleAnim }] }]}>
            <View style={s.successHalo}>
              <LinearGradient colors={['#22C55E', '#16A34A']} style={s.successCircle}>
                <Ionicons name="checkmark" size={40} color="#fff" />
              </LinearGradient>
            </View>

            {state.recoveredFromBackground ? (
              <View style={s.recoveredPill}>
                <Ionicons name="refresh-circle" size={14} color={colors.blue} />
                <Text style={s.recoveredPillText}>Restored after background close</Text>
              </View>
            ) : (
              <View style={s.activePill}>
                <Ionicons name="sparkles" size={13} color={colors.success} />
                <Text style={s.activePillText}>PLAN ACTIVATED</Text>
              </View>
            )}

            <Text style={s.title}>Payment Successful!</Text>
            <Text style={s.subtitle}>
              {state.message ||
                `Your ${sub?.plan_name || order?.planName || 'subscription'} is now active. All features are unlocked!`}
            </Text>

            <View style={s.summaryBox}>
              <SummaryRow label="Plan" value={sub?.plan_name || order?.planName || 'Active Plan'} />
              <SummaryRow
                label="Amount Paid"
                value={inr(sub?.amount_paid ?? order?.amount ?? 0)}
              />
              {sub?.days_remaining !== undefined ? (
                <SummaryRow label="Validity" value={`${sub.days_remaining} days`} />
              ) : null}
              {sub?.end_date ? (
                <SummaryRow label="Valid Till" value={formatDate(sub.end_date)} />
              ) : null}
              {sub?.payment_id ? (
                <SummaryRow label="Payment ID" value={String(sub.payment_id)} mono />
              ) : null}
            </View>

            <Pressable onPress={onClose} style={({ pressed }) => [{ width: '100%' }, pressed && { opacity: 0.92 }]}>
              <LinearGradient
                colors={colors.gradientOrange}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={s.primaryBtn}
              >
                <Text style={s.primaryBtnText}>Continue to billbook24</Text>
                <Ionicons name="arrow-forward" size={18} color="#fff" />
              </LinearGradient>
            </Pressable>
          </Animated.View>
        </View>
      </Modal>
    );
  }

  if (mode === 'recovered_pending') {
    return (
      <Modal visible transparent animationType="fade" onRequestClose={onClose}>
        <View style={s.backdrop}>
          <Animated.View style={[s.card, { opacity: fadeAnim, transform: [{ scale: scaleAnim }] }]}>
            <View style={[s.iconBox, { backgroundColor: '#FFF4E5' }]}>
              <Ionicons name="phone-portrait-outline" size={34} color={colors.orangeDark} />
            </View>

            <View style={s.warnPill}>
              <Text style={s.warnPillText}>APP CLOSED IN BACKGROUND</Text>
            </View>

            <Text style={s.title}>Pending Payment Found</Text>
            <Text style={s.subtitle}>
              Your device closed billbook24 in the background (low memory) while paying for{' '}
              <Text style={{ fontFamily: fonts.bold, color: colors.navy }}>
                {order?.planName || 'your plan'} ({inr(order?.amount || 0)})
              </Text>
              .
            </Text>

            <View style={s.infoBox}>
              <Ionicons name="information-circle-outline" size={18} color={colors.blue} />
              <Text style={s.infoBoxText}>
                If money was already debited, tap &quot;Check Payment Status&quot;. Otherwise tap &quot;Resume Checkout&quot;.
              </Text>
            </View>

            <Pressable
              onPress={onCheckStatus}
              disabled={busy}
              style={({ pressed }) => [{ width: '100%' }, pressed && { opacity: 0.9 }]}
            >
              <LinearGradient colors={colors.gradientNavy} style={s.primaryBtn}>
                {busy ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <>
                    <Ionicons name="checkmark-done-outline" size={18} color="#fff" />
                    <Text style={s.primaryBtnText}>Check Payment Status</Text>
                  </>
                )}
              </LinearGradient>
            </Pressable>

            {order?.checkoutUrl ? (
              <Pressable
                onPress={onResumeCheckout}
                disabled={busy}
                style={({ pressed }) => [s.secondaryBtn, pressed && { opacity: 0.88 }]}
              >
                <Ionicons name="card-outline" size={17} color={colors.navy} />
                <Text style={s.secondaryBtnText}>Resume Razorpay Checkout</Text>
              </Pressable>
            ) : null}

            <Pressable onPress={onClose} disabled={busy} style={s.dismissBtn}>
              <Text style={s.dismissText}>Dismiss</Text>
            </Pressable>
          </Animated.View>
        </View>
      </Modal>
    );
  }

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={s.backdrop}>
        <Animated.View style={[s.card, { opacity: fadeAnim, transform: [{ scale: scaleAnim }] }]}>
          <View style={[s.iconBox, { backgroundColor: '#FDECEC' }]}>
            <Ionicons name="alert-circle" size={38} color={colors.danger} />
          </View>

          <Text style={s.title}>Payment Not Completed</Text>
          <Text style={s.subtitle}>
            {state.message || 'The payment could not be completed. No amount was charged if it failed.'}
          </Text>

          {order?.checkoutUrl ? (
            <Pressable
              onPress={onResumeCheckout}
              style={({ pressed }) => [{ width: '100%' }, pressed && { opacity: 0.92 }]}
            >
              <LinearGradient colors={colors.gradientOrange} style={s.primaryBtn}>
                <Ionicons name="refresh" size={18} color="#fff" />
                <Text style={s.primaryBtnText}>Retry Payment</Text>
              </LinearGradient>
            </Pressable>
          ) : null}

          <Pressable onPress={onClose} style={s.dismissBtn}>
            <Text style={s.dismissText}>Close</Text>
          </Pressable>
        </Animated.View>
      </View>
    </Modal>
  );
}

function SummaryRow({ label, value, mono = false }) {
  return (
    <View style={s.sumRow}>
      <Text style={s.sumLabel}>{label}</Text>
      <Text style={[s.sumValue, mono && { fontSize: 12 }]} numberOfLines={1}>
        {value}
      </Text>
    </View>
  );
}

const s = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(11, 46, 89, 0.55)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  card: {
    width: '100%',
    maxWidth: 400,
    backgroundColor: '#fff',
    borderRadius: 26,
    padding: 24,
    alignItems: 'center',
    shadowColor: colors.navy,
    shadowOpacity: 0.2,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 12 },
    elevation: 14,
  },
  successHalo: {
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: '#DCFCE7',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  successCircle: {
    width: 74,
    height: 74,
    borderRadius: 37,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBox: {
    width: 74,
    height: 74,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  activePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#E7F7EE',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 5,
    marginBottom: 10,
  },
  activePillText: { fontFamily: fonts.extrabold, fontSize: 11, color: colors.success, letterSpacing: 0.6 },
  recoveredPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#EFF6FF',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 5,
    marginBottom: 10,
  },
  recoveredPillText: { fontFamily: fonts.bold, fontSize: 11, color: colors.blue },
  warnPill: {
    backgroundColor: '#FFF4E5',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 5,
    marginBottom: 10,
  },
  warnPillText: { fontFamily: fonts.extrabold, fontSize: 10.5, color: colors.orangeDark, letterSpacing: 0.5 },

  title: { fontFamily: fonts.extrabold, fontSize: 22, color: colors.navy, textAlign: 'center' },
  subtitle: {
    fontFamily: fonts.medium,
    fontSize: 13.5,
    color: colors.muted,
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 20,
  },

  summaryBox: {
    width: '100%',
    backgroundColor: '#F8FAFC',
    borderRadius: 16,
    padding: 14,
    marginTop: 16,
    marginBottom: 18,
    borderWidth: 1,
    borderColor: '#E8ECF2',
    gap: 9,
  },
  sumRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  sumLabel: { fontFamily: fonts.medium, fontSize: 12.5, color: colors.muted },
  sumValue: { fontFamily: fonts.bold, fontSize: 13.5, color: colors.navy, maxWidth: '62%' },

  infoBox: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: '#EFF6FF',
    borderRadius: 14,
    padding: 12,
    marginTop: 14,
    marginBottom: 18,
  },
  infoBoxText: { flex: 1, fontFamily: fonts.medium, fontSize: 12.5, color: colors.navy, lineHeight: 18 },

  primaryBtn: {
    width: '100%',
    height: 50,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  primaryBtnText: { fontFamily: fonts.bold, fontSize: 15, color: '#fff' },

  secondaryBtn: {
    width: '100%',
    height: 46,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: colors.navy,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 10,
  },
  secondaryBtnText: { fontFamily: fonts.bold, fontSize: 14, color: colors.navy },

  dismissBtn: { marginTop: 12, paddingVertical: 8, paddingHorizontal: 18 },
  dismissText: { fontFamily: fonts.bold, fontSize: 13.5, color: colors.muted },
});
