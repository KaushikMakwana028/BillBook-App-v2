import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, fonts } from '../theme';
import { InvoiceTemplateRenderer } from './InvoiceTemplateRenderer';
import { invoiceService } from '../services/invoiceService';
import {
  ACCENT_COLOR_PRESETS,
  COLOR_PAIR_THEMES,
  DEFAULT_INVOICE_PREFS,
  INVOICE_TEMPLATES,
  INVOICE_TITLE_OPTIONS,
  PRIMARY_COLOR_PRESETS,
  SAMPLE_PREVIEW_SALE,
  isValidHex,
  normalizeHex,
  saveLocalInvoicePrefs,
} from '../utils/invoicePreferences';

export function InvoicePreviewModal(props) {
  if (!props.visible) return null;
  return <InvoicePreviewBody {...props} />;
}

function InvoicePreviewBody({
  visible,
  onClose,
  sale,
  initialPrefs,
  businessInfo,
  isGuest = false,
  startCustomizing = true,
  onSaved,
}) {
  const insets = useSafeAreaInsets();
  const [prefs, setPrefs] = useState({ ...DEFAULT_INVOICE_PREFS, ...initialPrefs });
  const [customizeOpen, setCustomizeOpen] = useState(startCustomizing);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [primaryHex, setPrimaryHex] = useState(
    normalizeHex(initialPrefs?.primaryColor, DEFAULT_INVOICE_PREFS.primaryColor)
  );
  const [accentHex, setAccentHex] = useState(
    normalizeHex(initialPrefs?.accentColor, DEFAULT_INVOICE_PREFS.accentColor)
  );
  const [saving, setSaving] = useState(false);

  const setField = (key, val) => setPrefs((p) => ({ ...p, [key]: val }));

  const applyPrimary = (hex) => {
    const clean = normalizeHex(hex, prefs.primaryColor);
    setPrimaryHex(clean);
    setField('primaryColor', clean);
  };

  const applyAccent = (hex) => {
    const clean = normalizeHex(hex, prefs.accentColor);
    setAccentHex(clean);
    setField('accentColor', clean);
  };

  const handleSave = async () => {
    setSaving(true);
    const toSave = {
      ...prefs,
      primaryColor: normalizeHex(prefs.primaryColor, DEFAULT_INVOICE_PREFS.primaryColor),
      accentColor: normalizeHex(prefs.accentColor, DEFAULT_INVOICE_PREFS.accentColor),
      termsText: (prefs.termsText || '').trim() || DEFAULT_INVOICE_PREFS.termsText,
      footerMessage: (prefs.footerMessage || '').trim() || DEFAULT_INVOICE_PREFS.footerMessage,
    };

    try {
      await saveLocalInvoicePrefs(toSave);

      if (!isGuest) {
        const res = await invoiceService.saveInvoiceSettings({
          template_id: toSave.templateId,
          primary_color: toSave.primaryColor,
          accent_color: toSave.accentColor,
          signature_url: toSave.signatureUrl,
        });
        if (!res?.status) {
          Alert.alert('Saved locally', res?.message || 'Could not sync settings to server.');
        }
      }

      const tmplName =
        INVOICE_TEMPLATES.find((t) => t.id === toSave.templateId)?.name ||
        `Template #${toSave.templateId}`;

      if (onSaved) onSaved(toSave);
      Alert.alert('Template Saved', `"${tmplName}" and custom styles are now active.`);
    } catch (err) {
      Alert.alert('Saved locally', err?.message || 'Network issue syncing settings.');
      if (onSaved) onSaved(toSave);
    } finally {
      setSaving(false);
    }
  };

  const activeTemplate =
    INVOICE_TEMPLATES.find((t) => t.id === Number(prefs.templateId)) || INVOICE_TEMPLATES[0];

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={[s.container, { paddingTop: insets.top }]}>
        {/* Modal Top Bar */}
        <View style={s.topBar}>
          <Pressable hitSlop={10} onPress={onClose} style={s.iconBtn}>
            <Ionicons name="close" size={22} color={colors.navy} />
          </Pressable>
          <View style={{ flex: 1, marginHorizontal: 10 }}>
            <Text style={s.topTitle} numberOfLines={1}>
              Invoice Preview
            </Text>
            <Text style={s.topSub} numberOfLines={1}>
              {activeTemplate.name} · {activeTemplate.layoutLabel}
            </Text>
          </View>
          <Pressable
            onPress={() => setCustomizeOpen((v) => !v)}
            style={[s.customizeToggle, customizeOpen && s.customizeToggleActive]}
          >
            <Ionicons
              name="color-palette-outline"
              size={16}
              color={customizeOpen ? '#fff' : colors.navy}
            />
            <Text style={[s.customizeToggleText, customizeOpen && { color: '#fff' }]}>
              {customizeOpen ? 'Hide Tools' : 'Customize'}
            </Text>
          </Pressable>
        </View>

        {/* Inline Customize Drawer inside Preview */}
        {customizeOpen ? (
          <View style={s.drawer}>
            {/* Template Switcher Pills */}
            <Text style={s.drawerLabel}>Template Style</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={s.pillRow}
            >
              {INVOICE_TEMPLATES.map((t) => {
                const active = Number(prefs.templateId) === t.id;
                return (
                  <Pressable
                    key={t.id}
                    onPress={() => setField('templateId', t.id)}
                    style={[
                      s.tmplPill,
                      active && { backgroundColor: prefs.primaryColor, borderColor: prefs.primaryColor },
                    ]}
                  >
                    <Text style={[s.tmplPillText, active && { color: '#fff' }]}>{t.name}</Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            {/* Quick Color Pairs */}
            <View style={s.drawerHeadRow}>
              <Text style={s.drawerLabel}>Theme Colors</Text>
              <Pressable onPress={() => setAdvancedOpen((v) => !v)} style={s.moreBtn}>
                <Ionicons
                  name={advancedOpen ? 'chevron-up' : 'options-outline'}
                  size={14}
                  color={colors.orangeDark}
                />
                <Text style={s.moreBtnText}>
                  {advancedOpen ? 'Less Options' : 'More Customize'}
                </Text>
              </Pressable>
            </View>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={s.pillRow}
            >
              {COLOR_PAIR_THEMES.map((pair) => {
                const selected =
                  normalizeHex(prefs.primaryColor) === pair.primary &&
                  normalizeHex(prefs.accentColor) === pair.accent;
                return (
                  <Pressable
                    key={pair.name}
                    onPress={() => {
                      applyPrimary(pair.primary);
                      applyAccent(pair.accent);
                    }}
                    style={[s.pairPill, selected && { borderColor: pair.primary, borderWidth: 1.8 }]}
                  >
                    <View style={s.pairDots}>
                      <View style={[s.dot, { backgroundColor: pair.primary }]} />
                      <View style={[s.dot, { backgroundColor: pair.accent, marginLeft: -4 }]} />
                    </View>
                    <Text style={s.pairText}>{pair.name}</Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            {/* Expanded Full Customization inside Preview */}
            {advancedOpen ? (
              <ScrollView style={s.advScroll} nestedScrollEnabled showsVerticalScrollIndicator={false}>
                <Text style={s.subLabel}>Primary Color ({primaryHex})</Text>
                <View style={s.swatchRow}>
                  {PRIMARY_COLOR_PRESETS.map((c) => (
                    <Pressable
                      key={c}
                      onPress={() => applyPrimary(c)}
                      style={[
                        s.swatch,
                        { backgroundColor: c },
                        normalizeHex(prefs.primaryColor) === c && s.swatchActive,
                      ]}
                    />
                  ))}
                  <TextInput
                    value={primaryHex}
                    onChangeText={(v) => {
                      setPrimaryHex(v);
                      if (isValidHex(v)) setField('primaryColor', normalizeHex(v, prefs.primaryColor));
                    }}
                    placeholder="#0B2E59"
                    placeholderTextColor={colors.muted}
                    style={s.hexInput}
                    maxLength={7}
                    autoCapitalize="characters"
                  />
                </View>

                <Text style={s.subLabel}>Accent Color ({accentHex})</Text>
                <View style={s.swatchRow}>
                  {ACCENT_COLOR_PRESETS.map((c) => (
                    <Pressable
                      key={c}
                      onPress={() => applyAccent(c)}
                      style={[
                        s.swatch,
                        { backgroundColor: c },
                        normalizeHex(prefs.accentColor) === c && s.swatchActive,
                      ]}
                    />
                  ))}
                  <TextInput
                    value={accentHex}
                    onChangeText={(v) => {
                      setAccentHex(v);
                      if (isValidHex(v)) setField('accentColor', normalizeHex(v, prefs.accentColor));
                    }}
                    placeholder="#F28C1E"
                    placeholderTextColor={colors.muted}
                    style={s.hexInput}
                    maxLength={7}
                    autoCapitalize="characters"
                  />
                </View>

                <Text style={s.subLabel}>Invoice Heading</Text>
                <View style={s.wrapRow}>
                  {INVOICE_TITLE_OPTIONS.map((title) => {
                    const active = prefs.invoiceTitle === title;
                    return (
                      <Pressable
                        key={title}
                        onPress={() => setField('invoiceTitle', title)}
                        style={[s.miniChip, active && s.miniChipActive]}
                      >
                        <Text style={[s.miniChipText, active && { color: '#fff' }]}>{title}</Text>
                      </Pressable>
                    );
                  })}
                </View>

                <Text style={s.subLabel}>Layout Spacing</Text>
                <View style={s.wrapRow}>
                  {[
                    { key: 'standard', label: 'Standard' },
                    { key: 'compact', label: 'Compact' },
                  ].map((d) => {
                    const active = prefs.density === d.key;
                    return (
                      <Pressable
                        key={d.key}
                        onPress={() => setField('density', d.key)}
                        style={[s.miniChip, active && s.miniChipActive]}
                      >
                        <Text style={[s.miniChipText, active && { color: '#fff' }]}>{d.label}</Text>
                      </Pressable>
                    );
                  })}
                </View>

                <View style={s.togglesBox}>
                  {[
                    ['showLogo', 'Business Logo Badge'],
                    ['showCustomerDetails', 'Customer Details'],
                    ['showDiscount', 'Show Discounts'],
                    ['showAmountInWords', 'Amount in Words'],
                    ['showTerms', 'Terms & Notes'],
                    ['showSignature', 'Signature Block'],
                    ['showThankYou', 'Thank You Footer'],
                  ].map(([key, label]) => (
                    <View key={key} style={s.toggleRow}>
                      <Text style={s.toggleText}>{label}</Text>
                      <Switch
                        value={Boolean(prefs[key])}
                        onValueChange={(v) => setField(key, v)}
                        trackColor={{ false: '#D5DBE5', true: '#FBD2A5' }}
                        thumbColor={prefs[key] ? colors.orange : '#fff'}
                      />
                    </View>
                  ))}
                </View>

                <Text style={s.subLabel}>Terms & Conditions</Text>
                <TextInput
                  value={prefs.termsText}
                  onChangeText={(v) => setField('termsText', v)}
                  placeholder="Terms & conditions..."
                  placeholderTextColor={colors.muted}
                  style={s.textInput}
                />

                <Text style={s.subLabel}>Footer Thank-You Note</Text>
                <TextInput
                  value={prefs.footerMessage}
                  onChangeText={(v) => setField('footerMessage', v)}
                  placeholder="Thank you for your business!"
                  placeholderTextColor={colors.muted}
                  style={[s.textInput, { marginBottom: 6 }]}
                />
              </ScrollView>
            ) : null}
          </View>
        ) : null}

        {/* Live Invoice Canvas */}
        <ScrollView
          style={s.canvas}
          contentContainerStyle={s.canvasContent}
          showsVerticalScrollIndicator={false}
        >
          <InvoiceTemplateRenderer
            sale={sale || SAMPLE_PREVIEW_SALE}
            settings={prefs}
            businessInfo={businessInfo}
          />
        </ScrollView>

        {/* Bottom Apply & Save Bar */}
        <View style={[s.bottomBar, { paddingBottom: Math.max(insets.bottom, 12) }]}>
          <Pressable style={s.cancelBtn} onPress={onClose}>
            <Text style={s.cancelText}>Close</Text>
          </Pressable>
          <Pressable style={{ flex: 1 }} onPress={handleSave} disabled={saving}>
            {({ pressed }) => (
              <LinearGradient
                colors={colors.gradientOrange}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={[s.saveBtn, (pressed || saving) && { opacity: 0.9 }]}
              >
                {saving ? (
                  <ActivityIndicator color="#fff" size="small" />
                ) : (
                  <>
                    <Ionicons name="checkmark-circle-outline" size={18} color="#fff" />
                    <Text style={s.saveText}>Apply & Save Template</Text>
                  </>
                )}
              </LinearGradient>
            )}
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#EEF2F7' },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: '#F3F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  topTitle: { fontFamily: fonts.bold, fontSize: 15.5, color: colors.navy },
  topSub: { fontFamily: fonts.medium, fontSize: 11.5, color: colors.muted, marginTop: 1 },
  customizeToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: '#EEF3FA',
  },
  customizeToggleActive: { backgroundColor: colors.navy },
  customizeToggleText: { fontFamily: fonts.bold, fontSize: 12, color: colors.navy },

  drawer: {
    backgroundColor: '#fff',
    paddingTop: 10,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  drawerHeadRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingRight: 14,
    marginTop: 8,
  },
  drawerLabel: {
    fontFamily: fonts.bold,
    fontSize: 11.5,
    color: colors.slate,
    paddingHorizontal: 14,
    marginBottom: 6,
  },
  moreBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: '#FFF3E4',
  },
  moreBtnText: { fontFamily: fonts.bold, fontSize: 11, color: colors.orangeDark },
  pillRow: { paddingHorizontal: 14, gap: 8, paddingBottom: 2 },
  tmplPill: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: '#F9FAFC',
  },
  tmplPillText: { fontFamily: fonts.bold, fontSize: 12, color: colors.navy },
  pairPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: '#fff',
  },
  pairDots: { flexDirection: 'row', alignItems: 'center' },
  dot: { width: 14, height: 14, borderRadius: 7, borderWidth: 1, borderColor: '#fff' },
  pairText: { fontFamily: fonts.semibold, fontSize: 11.5, color: colors.navy },

  advScroll: { maxHeight: 230, marginTop: 8, paddingHorizontal: 14 },
  subLabel: { fontFamily: fonts.bold, fontSize: 11.5, color: colors.slate, marginTop: 8, marginBottom: 5 },
  swatchRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 7 },
  swatch: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: '#fff' },
  swatchActive: { borderColor: colors.orange, transform: [{ scale: 1.15 }] },
  hexInput: {
    height: 30,
    minWidth: 78,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: '#F9FAFC',
    paddingHorizontal: 8,
    fontFamily: fonts.bold,
    fontSize: 11.5,
    color: colors.navy,
  },
  wrapRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  miniChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: '#F9FAFC',
  },
  miniChipActive: { backgroundColor: colors.navy, borderColor: colors.navy },
  miniChipText: { fontFamily: fonts.bold, fontSize: 11, color: colors.navy },
  togglesBox: {
    marginTop: 8,
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 2,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 4,
  },
  toggleText: { fontFamily: fonts.semibold, fontSize: 12.5, color: colors.navy },
  textInput: {
    height: 38,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: '#F9FAFC',
    paddingHorizontal: 10,
    fontFamily: fonts.medium,
    fontSize: 12.5,
    color: colors.navy,
  },

  canvas: { flex: 1 },
  canvasContent: { padding: 14, paddingBottom: 28 },

  bottomBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#fff',
    paddingHorizontal: 14,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
  },
  cancelBtn: {
    height: 46,
    paddingHorizontal: 18,
    borderRadius: 13,
    backgroundColor: '#F3F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelText: { fontFamily: fonts.bold, fontSize: 14, color: colors.navy },
  saveBtn: {
    height: 46,
    borderRadius: 13,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  saveText: { fontFamily: fonts.bold, fontSize: 14, color: '#fff' },
});

export default InvoicePreviewModal;
