import React, { useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Header } from '../components/Header';
import { useAuth } from '../context/AuthContext';
import { useAppAlert } from '../context/AlertContext';
import { authService } from '../services/authService';
import { clearPendingOrder } from '../utils/pendingPayment';
import { colors, fonts } from '../theme';

const CONSEQUENCES = [
  { icon: 'receipt-outline', text: 'All sales invoices, bills & generated PDFs' },
  { icon: 'cube-outline', text: 'All products, categories, barcodes & stock data' },
  { icon: 'people-outline', text: 'All customers, parties & balance records' },
  { icon: 'business-outline', text: 'Business profile, signature & custom templates' },
  { icon: 'card-outline', text: 'Subscription plan & payment history' },
];

export default function DeleteAccountScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const { user, signOut } = useAuth();
  const { showAlert } = useAppAlert();
  const isGuest = Boolean(user?.isGuest);

  const [permissionModal, setPermissionModal] = useState(false);
  const [confirmText, setConfirmText] = useState('');
  const [inputError, setInputError] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [shakeX] = useState(() => new Animated.Value(0));

  const shake = () => {
    Animated.sequence(
      [-10, 10, -8, 8, -4, 0].map((v) =>
        Animated.timing(shakeX, { toValue: v, duration: 45, useNativeDriver: true })
      )
    ).start();
  };

  const isMatched = confirmText.trim().toUpperCase() === 'DELETE';

  const openPermissionModal = () => {
    setConfirmText('');
    setInputError('');
    setPermissionModal(true);
  };

  const closePermissionModal = () => {
    if (deleting) return;
    setPermissionModal(false);
    setConfirmText('');
    setInputError('');
  };

  const handleConfirmDelete = async () => {
    if (!isMatched) {
      setInputError('Please type DELETE to confirm.');
      shake();
      return;
    }

    setDeleting(true);
    try {
      if (!isGuest) {
        const res = await authService.deleteAccount('DELETE');
        if (!res?.status) {
          setDeleting(false);
          showAlert({
            type: 'danger',
            title: 'Deletion Failed',
            message: res?.message || 'Could not delete your account right now.',
          });
          return;
        }
      }

      await clearPendingOrder();
      setPermissionModal(false);
      setDeleting(false);

      showAlert({
        type: 'success',
        icon: 'checkmark-circle',
        title: 'Account Deleted',
        message: isGuest
          ? 'Your guest session has been cleared.'
          : 'Your account and all business data have been permanently deleted.',
        dismissible: false,
        buttons: [
          {
            text: 'Okay',
            style: 'primary',
            onPress: () => signOut(),
          },
        ],
      });
    } catch (err) {
      setDeleting(false);
      showAlert({
        type: 'danger',
        title: 'Delete Failed',
        message: err?.response?.data?.message || err?.message || 'Network error while deleting account.',
      });
    }
  };

  return (
    <View style={s.screen}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, 20) + 40 }}
      >
        <Header
          title="Delete Account"
          subtitle="Permanent account & data removal"
          bottomSpace={24}
          onBack={() => navigation.goBack()}
        />

        <View style={s.body}>
          {/* Danger Hero Card */}
          <View style={s.dangerCard}>
            <View style={s.dangerHalo}>
              <View style={s.dangerIconCircle}>
                <Ionicons name="warning" size={30} color={colors.danger} />
              </View>
            </View>
            <Text style={s.dangerTitle}>Permanent Action</Text>
            <Text style={s.dangerSub}>
              Once you delete your account, all data stored on billbook24 is permanently erased and cannot be recovered.
            </Text>

            {!isGuest && (user?.business_name || user?.mobile) ? (
              <View style={s.accountPill}>
                <Ionicons name="person-circle-outline" size={18} color={colors.navy} />
                <Text style={s.accountPillText} numberOfLines={1}>
                  {user.business_name || user.name || 'Account'}
                  {user.mobile ? ` · +91 ${user.mobile}` : ''}
                </Text>
              </View>
            ) : null}
          </View>

          {/* Consequences Card */}
          <View style={s.card}>
            <Text style={s.sectionTitle}>What will be permanently deleted</Text>
            <View style={s.list}>
              {CONSEQUENCES.map((item, idx) => (
                <View key={item.icon} style={[s.row, idx > 0 && s.rowBorder]}>
                  <View style={s.rowIcon}>
                    <Ionicons name={item.icon} size={18} color={colors.danger} />
                  </View>
                  <Text style={s.rowText}>{item.text}</Text>
                </View>
              ))}
            </View>
          </View>

          {/* Actions */}
          <Pressable
            onPress={openPermissionModal}
            style={({ pressed }) => [pressed && { opacity: 0.9 }]}
          >
            <LinearGradient
              colors={['#EF4444', '#DC2626']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={s.deleteBtn}
            >
              <Ionicons name="trash-outline" size={20} color="#fff" />
              <Text style={s.deleteBtnText}>Delete My Account</Text>
            </LinearGradient>
          </Pressable>

          <Pressable
            onPress={() => navigation.goBack()}
            style={({ pressed }) => [s.keepBtn, pressed && { opacity: 0.85 }]}
          >
            <Text style={s.keepBtnText}>Keep My Account</Text>
          </Pressable>
        </View>
      </ScrollView>

      {/* Permission & Type "DELETE" Modal */}
      <Modal
        visible={permissionModal}
        transparent
        animationType="fade"
        onRequestClose={closePermissionModal}
      >
        <KeyboardAvoidingView
          style={s.modalBackdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <Pressable style={StyleSheet.absoluteFill} onPress={closePermissionModal} />

          <Animated.View style={[s.modalCard, { transform: [{ translateX: shakeX }] }]}>
            <View style={s.modalIconHalo}>
              <View style={s.modalIconCircle}>
                <Ionicons name="trash" size={28} color={colors.danger} />
              </View>
            </View>

            <Text style={s.modalTitle}>Confirm Permission</Text>
            <Text style={s.modalSub}>
              To confirm you want to permanently delete your account, type{' '}
              <Text style={s.deleteWord}>DELETE</Text> below and tap Okay.
            </Text>

            <View
              style={[
                s.inputWrap,
                isMatched && s.inputWrapOk,
                !!inputError && s.inputWrapErr,
              ]}
            >
              <TextInput
                value={confirmText}
                onChangeText={(t) => {
                  setConfirmText(t);
                  if (inputError) setInputError('');
                }}
                placeholder="Type DELETE"
                placeholderTextColor={colors.muted}
                autoCapitalize="characters"
                autoCorrect={false}
                editable={!deleting}
                style={s.input}
                returnKeyType="done"
                onSubmitEditing={handleConfirmDelete}
              />
              {isMatched ? (
                <Ionicons name="checkmark-circle" size={20} color={colors.success} />
              ) : null}
            </View>

            {!!inputError && <Text style={s.errText}>{inputError}</Text>}

            <View style={s.modalBtns}>
              <Pressable
                onPress={closePermissionModal}
                disabled={deleting}
                style={({ pressed }) => [s.modalCancelBtn, pressed && { opacity: 0.85 }]}
              >
                <Text style={s.modalCancelText}>Cancel</Text>
              </Pressable>

              <Pressable
                onPress={handleConfirmDelete}
                disabled={deleting}
                style={({ pressed }) => [
                  { flex: 1 },
                  !isMatched && { opacity: 0.65 },
                  pressed && { opacity: 0.9 },
                ]}
              >
                <LinearGradient
                  colors={['#EF4444', '#DC2626']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={s.modalOkayBtn}
                >
                  {deleting ? (
                    <ActivityIndicator size="small" color="#fff" />
                  ) : (
                    <Text style={s.modalOkayText}>Okay, Delete</Text>
                  )}
                </LinearGradient>
              </Pressable>
            </View>
          </Animated.View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const shadow = {
  shadowColor: colors.navy,
  shadowOpacity: 0.08,
  shadowRadius: 16,
  shadowOffset: { width: 0, height: 6 },
  elevation: 4,
};

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  body: { paddingHorizontal: 16, marginTop: -14 },

  dangerCard: {
    backgroundColor: '#fff',
    borderRadius: 24,
    padding: 22,
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: '#FECACA',
    marginBottom: 16,
    ...shadow,
  },
  dangerHalo: {
    width: 78,
    height: 78,
    borderRadius: 39,
    backgroundColor: '#FEF2F2',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  dangerIconCircle: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: '#FEE2E2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dangerTitle: { fontFamily: fonts.extrabold, fontSize: 20, color: colors.navy },
  dangerSub: {
    fontFamily: fonts.medium,
    fontSize: 13.5,
    color: colors.muted,
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 20,
  },
  accountPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#F4F6FA',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 7,
    marginTop: 14,
    maxWidth: '100%',
  },
  accountPillText: { fontFamily: fonts.bold, fontSize: 12.5, color: colors.navy },

  card: {
    backgroundColor: '#fff',
    borderRadius: 22,
    padding: 18,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: '#E8ECF2',
    ...shadow,
  },
  sectionTitle: { fontFamily: fonts.extrabold, fontSize: 15, color: colors.navy, marginBottom: 8 },
  list: { marginTop: 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11 },
  rowBorder: { borderTopWidth: 1, borderTopColor: '#F1F5F9' },
  rowIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: '#FEF2F2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowText: { flex: 1, fontFamily: fonts.medium, fontSize: 13.5, color: colors.navy, lineHeight: 19 },

  deleteBtn: {
    height: 52,
    borderRadius: 15,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  deleteBtnText: { fontFamily: fonts.bold, fontSize: 15, color: '#fff' },

  keepBtn: {
    marginTop: 12,
    height: 48,
    borderRadius: 15,
    backgroundColor: '#fff',
    borderWidth: 1.5,
    borderColor: '#DCE2EC',
    alignItems: 'center',
    justifyContent: 'center',
  },
  keepBtnText: { fontFamily: fonts.bold, fontSize: 14.5, color: colors.navy },

  /* Modal */
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(11, 46, 89, 0.56)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: '#fff',
    borderRadius: 26,
    padding: 24,
    alignItems: 'center',
    shadowColor: colors.navy,
    shadowOpacity: 0.24,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 12 },
    elevation: 16,
  },
  modalIconHalo: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: '#FEF2F2',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  modalIconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#FEE2E2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalTitle: { fontFamily: fonts.extrabold, fontSize: 19, color: colors.navy },
  modalSub: {
    fontFamily: fonts.medium,
    fontSize: 13.5,
    color: colors.muted,
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 20,
  },
  deleteWord: { fontFamily: fonts.extrabold, color: colors.danger },

  inputWrap: {
    width: '100%',
    height: 52,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: '#D5DBE5',
    borderRadius: 14,
    backgroundColor: '#F8FAFC',
    paddingHorizontal: 14,
    marginTop: 18,
  },
  inputWrapOk: { borderColor: colors.success, backgroundColor: '#F0FDF4' },
  inputWrapErr: { borderColor: colors.danger, backgroundColor: '#FEF2F2' },
  input: {
    flex: 1,
    fontFamily: fonts.extrabold,
    fontSize: 16,
    color: colors.navy,
    letterSpacing: 1.5,
  },
  errText: {
    alignSelf: 'flex-start',
    fontFamily: fonts.semibold,
    fontSize: 12,
    color: colors.danger,
    marginTop: 6,
    marginLeft: 4,
  },

  modalBtns: {
    flexDirection: 'row',
    gap: 10,
    width: '100%',
    marginTop: 20,
  },
  modalCancelBtn: {
    flex: 1,
    height: 48,
    borderRadius: 13,
    backgroundColor: '#F3F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalCancelText: { fontFamily: fonts.bold, fontSize: 14, color: colors.navy },
  modalOkayBtn: {
    height: 48,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalOkayText: { fontFamily: fonts.bold, fontSize: 14, color: '#fff' },
});
