import React, { useEffect, useState } from 'react';
import {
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

const TYPE_META = {
  danger: {
    icon: 'trash-outline',
    bg: '#FEE2E2',
    halo: '#FEF2F2',
    fg: '#DC2626',
    gradient: ['#EF4444', '#DC2626'],
  },
  warning: {
    icon: 'alert-circle',
    bg: '#FEF3C7',
    halo: '#FFFBEB',
    fg: '#D97706',
    gradient: colors.gradientOrange,
  },
  success: {
    icon: 'checkmark-circle',
    bg: '#DCFCE7',
    halo: '#F0FDF4',
    fg: '#16A34A',
    gradient: ['#22C55E', '#16A34A'],
  },
  confirm: {
    icon: 'help-circle',
    bg: '#DBEAFE',
    halo: '#EFF6FF',
    fg: colors.blue,
    gradient: colors.gradientNavy,
  },
  info: {
    icon: 'information-circle',
    bg: '#E0E7FF',
    halo: '#EEF2FF',
    fg: colors.navy,
    gradient: colors.gradientNavy,
  },
};

export function AppAlertModal({ alertState, onDismiss }) {
  if (!alertState?.visible) return null;
  return <AppAlertBody alertState={alertState} onDismiss={onDismiss} />;
}

function AppAlertBody({ alertState, onDismiss }) {
  const [scaleAnim] = useState(() => new Animated.Value(0.86));
  const [fadeAnim] = useState(() => new Animated.Value(0));

  useEffect(() => {
    Animated.parallel([
      Animated.spring(scaleAnim, {
        toValue: 1,
        friction: 6,
        tension: 80,
        useNativeDriver: true,
      }),
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 200,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start();
  }, [scaleAnim, fadeAnim]);

  const meta = TYPE_META[alertState.type] || TYPE_META.info;
  const iconName = alertState.icon || meta.icon;
  const rawButtons =
    Array.isArray(alertState.buttons) && alertState.buttons.length > 0
      ? alertState.buttons
      : [{ text: 'Okay', style: 'primary' }];

  const handlePress = (btn) => {
    onDismiss?.();
    if (typeof btn?.onPress === 'function') {
      setTimeout(() => btn.onPress(), 40);
    }
  };

  return (
    <Modal
      visible
      transparent
      animationType="fade"
      onRequestClose={() => {
        if (alertState.dismissible !== false) onDismiss?.();
      }}
    >
      <Pressable
        style={s.backdrop}
        onPress={() => {
          if (alertState.dismissible !== false) onDismiss?.();
        }}
      >
        <Animated.View
          style={[s.card, { opacity: fadeAnim, transform: [{ scale: scaleAnim }] }]}
          onStartShouldSetResponder={() => true}
        >
          <View style={[s.halo, { backgroundColor: meta.halo }]}>
            <View style={[s.iconCircle, { backgroundColor: meta.bg }]}>
              <Ionicons name={iconName} size={30} color={meta.fg} />
            </View>
          </View>

          {!!alertState.title && <Text style={s.title}>{alertState.title}</Text>}
          {!!alertState.message && <Text style={s.message}>{alertState.message}</Text>}

          <View style={[s.btnRow, rawButtons.length > 2 && { flexDirection: 'column' }]}>
            {rawButtons.map((btn, idx) => {
              const isCancel = btn.style === 'cancel';
              const isDestructive = btn.style === 'destructive';
              const isPrimary = btn.style === 'primary' || (!isCancel && !isDestructive && idx === rawButtons.length - 1);

              if (isCancel) {
                return (
                  <Pressable
                    key={`${btn.text}-${idx}`}
                    onPress={() => handlePress(btn)}
                    style={({ pressed }) => [
                      s.btnBase,
                      rawButtons.length <= 2 && { flex: 1 },
                      s.cancelBtn,
                      pressed && { opacity: 0.85 },
                    ]}
                  >
                    <Text style={s.cancelText}>{btn.text || 'Cancel'}</Text>
                  </Pressable>
                );
              }

              const gradColors = isDestructive
                ? ['#EF4444', '#DC2626']
                : alertState.type === 'warning' && isPrimary
                ? colors.gradientOrange
                : meta.gradient;

              return (
                <Pressable
                  key={`${btn.text}-${idx}`}
                  onPress={() => handlePress(btn)}
                  style={({ pressed }) => [
                    rawButtons.length <= 2 ? { flex: 1 } : { width: '100%' },
                    pressed && { opacity: 0.9 },
                  ]}
                >
                  <LinearGradient
                    colors={gradColors}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={s.btnBase}
                  >
                    <Text style={s.primaryText}>{btn.text || 'Okay'}</Text>
                  </LinearGradient>
                </Pressable>
              );
            })}
          </View>
        </Animated.View>
      </Pressable>
    </Modal>
  );
}

const s = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(11, 46, 89, 0.52)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 22,
  },
  card: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: '#fff',
    borderRadius: 26,
    paddingHorizontal: 22,
    paddingTop: 26,
    paddingBottom: 22,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E8ECF2',
    shadowColor: colors.navy,
    shadowOpacity: 0.22,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 12 },
    elevation: 14,
  },
  halo: {
    width: 80,
    height: 80,
    borderRadius: 40,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  iconCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontFamily: fonts.extrabold,
    fontSize: 19,
    color: colors.navy,
    textAlign: 'center',
  },
  message: {
    fontFamily: fonts.medium,
    fontSize: 13.5,
    color: colors.muted,
    textAlign: 'center',
    marginTop: 7,
    lineHeight: 20,
  },
  btnRow: {
    flexDirection: 'row',
    gap: 10,
    width: '100%',
    marginTop: 22,
  },
  btnBase: {
    height: 46,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  cancelBtn: {
    backgroundColor: '#F3F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  cancelText: {
    fontFamily: fonts.bold,
    fontSize: 14,
    color: colors.navy,
  },
  primaryText: {
    fontFamily: fonts.bold,
    fontSize: 14,
    color: '#fff',
  },
});
