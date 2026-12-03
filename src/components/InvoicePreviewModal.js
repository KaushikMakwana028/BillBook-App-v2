import React, { useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  LayoutAnimation,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { colors, fonts } from "../theme";
import { InvoiceTemplateRenderer } from "./InvoiceTemplateRenderer";
import { invoiceService } from "../services/invoiceService";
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
} from "../utils/invoicePreferences";

/* ================================================================== */
/*  Config                                                             */
/* ================================================================== */

// Only 3 tabs, with plain names, so nothing is hidden or confusing.
const TABS = [
  { key: "style", label: "Style", icon: "brush-outline" },
  { key: "details", label: "Details", icon: "options-outline" },
  { key: "text", label: "Text", icon: "text-outline" },
];

const TOGGLES = [
  ["showLogo", "Business logo", "business-outline"],
  ["showCustomerDetails", "Customer details", "person-outline"],
  ["showDiscount", "Discounts", "pricetag-outline"],
  ["showAmountInWords", "Amount in words", "chatbox-ellipses-outline"],
  ["showTerms", "Terms & notes", "document-text-outline"],
  ["showSignature", "Signature", "create-outline"],
  ["showThankYou", "Thank-you footer", "heart-outline"],
];

const DENSITY = [
  { key: "standard", label: "Standard", icon: "reorder-three-outline" },
  { key: "compact", label: "Compact", icon: "reorder-two-outline" },
];

const PAGE_PAD = 16;

/* ================================================================== */
/*  Public wrapper                                                     */
/* ================================================================== */

export function InvoicePreviewModal(props) {
  if (!props.visible) return null;
  return <InvoicePreviewBody {...props} />;
}

/* ================================================================== */
/*  Small building blocks                                              */
/* ================================================================== */

function Block({ title, hint, right, children }) {
  return (
    <View style={s.block}>
      <View style={s.blockHead}>
        <View style={{ flex: 1 }}>
          <Text style={s.blockTitle}>{title}</Text>
          {hint ? <Text style={s.blockHint}>{hint}</Text> : null}
        </View>
        {right}
      </View>
      {children}
    </View>
  );
}

function TemplateThumb({ primary, accent }) {
  return (
    <View style={s.thumb}>
      <View style={[s.thumbHead, { backgroundColor: primary }]}>
        <View style={[s.thumbBadge, { backgroundColor: accent }]} />
      </View>
      <View style={s.thumbBody}>
        <View style={[s.thumbLine, { width: "68%" }]} />
        <View style={[s.thumbLine, { width: "42%" }]} />
        <View style={[s.thumbRow, { backgroundColor: "#EEF2F8" }]} />
        <View style={[s.thumbRow, { backgroundColor: "#EEF2F8" }]} />
        <View style={[s.thumbTotal, { backgroundColor: accent }]} />
      </View>
    </View>
  );
}

function ColorField({
  label,
  hex,
  current,
  presets,
  onPick,
  onType,
  placeholder,
}) {
  return (
    <View style={s.colorField}>
      <View style={s.colorFieldHead}>
        <Text style={s.colorFieldLabel}>{label}</Text>
        <View style={s.hexPill}>
          <View
            style={[
              s.hexPillDot,
              { backgroundColor: normalizeHex(current, "#cccccc") },
            ]}
          />
          <Text style={s.hexPillText}>
            {normalizeHex(current, "#cccccc").toUpperCase()}
          </Text>
        </View>
      </View>
      <View style={s.swatchRow}>
        {presets.map((c) => {
          const active = normalizeHex(current) === c;
          return (
            <Pressable key={c} onPress={() => onPick(c)} hitSlop={4}>
              <View style={[s.swatchRing, active && { borderColor: c }]}>
                <View style={[s.swatch, { backgroundColor: c }]}>
                  {active ? (
                    <Ionicons name="checkmark" size={14} color="#fff" />
                  ) : null}
                </View>
              </View>
            </Pressable>
          );
        })}
      </View>
      <TextInput
        value={hex}
        onChangeText={onType}
        placeholder={placeholder}
        placeholderTextColor={colors.muted}
        style={s.input}
        maxLength={7}
        autoCapitalize="characters"
        autoCorrect={false}
      />
    </View>
  );
}

/* ================================================================== */
/*  Main body                                                          */
/* ================================================================== */

function InvoicePreviewBody({
  visible,
  onClose,
  sale,
  initialPrefs,
  businessInfo,
  isGuest = false,
  startCustomizing = true,
  allowCustomize = true,
  pdfUrl = "",
  onSaved,
}) {
  const insets = useSafeAreaInsets();
  const { height, width } = useWindowDimensions();

  const initialState = useRef({
    ...DEFAULT_INVOICE_PREFS,
    ...initialPrefs,
  }).current;
  const [prefs, setPrefs] = useState(initialState);
  const [sheetOpen, setSheetOpen] = useState(
    allowCustomize && startCustomizing,
  );
  const [tab, setTab] = useState("style");
  const [customColorsOpen, setCustomColorsOpen] = useState(false);
  const [primaryHex, setPrimaryHex] = useState(
    normalizeHex(
      initialPrefs?.primaryColor,
      DEFAULT_INVOICE_PREFS.primaryColor,
    ),
  );
  const [accentHex, setAccentHex] = useState(
    normalizeHex(initialPrefs?.accentColor, DEFAULT_INVOICE_PREFS.accentColor),
  );
  const [saving, setSaving] = useState(false);
  const [justSaved, setJustSaved] = useState(false);

  const sheetHeight = Math.min(400, Math.round(height * 0.5));
  const themeCardW = Math.floor((width - PAGE_PAD * 2 - 10 * 2) / 3);

  const hasChanges = useMemo(
    () => JSON.stringify(prefs) !== JSON.stringify(initialState),
    [prefs, initialState],
  );

  const setField = (key, val) => {
    setJustSaved(false);
    setPrefs((p) => ({ ...p, [key]: val }));
  };

  const animate = () =>
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);

  const toggleSheet = () => {
    animate();
    setSheetOpen((v) => !v);
  };

  const applyPrimary = (hex) => {
    const clean = normalizeHex(hex, prefs.primaryColor);
    setPrimaryHex(clean);
    setField("primaryColor", clean);
  };

  const applyAccent = (hex) => {
    const clean = normalizeHex(hex, prefs.accentColor);
    setAccentHex(clean);
    setField("accentColor", clean);
  };

  const handleReset = () => {
    setPrefs(initialState);
    setPrimaryHex(
      normalizeHex(
        initialState.primaryColor,
        DEFAULT_INVOICE_PREFS.primaryColor,
      ),
    );
    setAccentHex(
      normalizeHex(initialState.accentColor, DEFAULT_INVOICE_PREFS.accentColor),
    );
    setJustSaved(false);
  };

  const handleSave = async () => {
    setSaving(true);
    const toSave = {
      ...prefs,
      primaryColor: normalizeHex(
        prefs.primaryColor,
        DEFAULT_INVOICE_PREFS.primaryColor,
      ),
      accentColor: normalizeHex(
        prefs.accentColor,
        DEFAULT_INVOICE_PREFS.accentColor,
      ),
      termsText:
        (prefs.termsText || "").trim() || DEFAULT_INVOICE_PREFS.termsText,
      footerMessage:
        (prefs.footerMessage || "").trim() ||
        DEFAULT_INVOICE_PREFS.footerMessage,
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
          Alert.alert(
            "Saved locally",
            res?.message || "Could not sync settings to server.",
          );
        }
      }

      const tmplName =
        INVOICE_TEMPLATES.find((t) => t.id === toSave.templateId)?.name ||
        `Template #${toSave.templateId}`;

      setJustSaved(true);
      if (onSaved) onSaved(toSave);
      Alert.alert(
        "Template Saved",
        `"${tmplName}" and custom styles are now active.`,
      );
    } catch (err) {
      Alert.alert(
        "Saved locally",
        err?.message || "Network issue syncing settings.",
      );
      if (onSaved) onSaved(toSave);
    } finally {
      setSaving(false);
    }
  };

  const activeTemplate =
    INVOICE_TEMPLATES.find((t) => t.id === Number(prefs.templateId)) ||
    INVOICE_TEMPLATES[0];

  /* --------------------------- Tab: Style --------------------------- */

  const renderStyle = () => (
    <>
      <Block title="Template" hint="Pick the overall layout">
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={s.tmplRow}
        >
          {INVOICE_TEMPLATES.map((t) => {
            const active = Number(prefs.templateId) === t.id;
            return (
              <Pressable
                key={t.id}
                onPress={() => setField("templateId", t.id)}
                style={[
                  s.tmplCard,
                  active && {
                    borderColor: prefs.primaryColor,
                    backgroundColor: "#F8FBFF",
                  },
                ]}
              >
                <TemplateThumb
                  primary={prefs.primaryColor}
                  accent={prefs.accentColor}
                />
                <Text style={s.tmplName} numberOfLines={1}>
                  {t.name}
                </Text>
                {t.layoutLabel ? (
                  <Text style={s.tmplSub} numberOfLines={1}>
                    {t.layoutLabel}
                  </Text>
                ) : null}
                {active ? (
                  <View
                    style={[s.tick, { backgroundColor: prefs.primaryColor }]}
                  >
                    <Ionicons name="checkmark" size={12} color="#fff" />
                  </View>
                ) : null}
              </Pressable>
            );
          })}
        </ScrollView>
      </Block>

      <Block title="Color theme" hint="Tap one to apply instantly">
        <View style={s.themeGrid}>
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
                style={[
                  s.themeCard,
                  { width: themeCardW },
                  selected && {
                    borderColor: pair.primary,
                    backgroundColor: "#F8FBFF",
                  },
                ]}
              >
                <View style={s.themeBar}>
                  <View style={{ flex: 2, backgroundColor: pair.primary }} />
                  <View style={{ flex: 1, backgroundColor: pair.accent }} />
                </View>
                <Text style={s.themeName} numberOfLines={1}>
                  {pair.name}
                </Text>
                {selected ? (
                  <View
                    style={[s.tickSmall, { backgroundColor: pair.primary }]}
                  >
                    <Ionicons name="checkmark" size={10} color="#fff" />
                  </View>
                ) : null}
              </Pressable>
            );
          })}
        </View>

        <Pressable
          onPress={() => {
            animate();
            setCustomColorsOpen((v) => !v);
          }}
          style={s.customToggle}
        >
          <View style={s.customToggleIcon}>
            <Ionicons
              name="color-wand-outline"
              size={16}
              color={colors.orangeDark}
            />
          </View>
          <Text style={s.customToggleText}>Pick your own colors</Text>
          <Ionicons
            name={customColorsOpen ? "chevron-up" : "chevron-down"}
            size={18}
            color={colors.slate}
          />
        </Pressable>

        {customColorsOpen ? (
          <View style={s.customBox}>
            <ColorField
              label="Main color"
              hex={primaryHex}
              current={prefs.primaryColor}
              presets={PRIMARY_COLOR_PRESETS}
              onPick={applyPrimary}
              placeholder="#0B2E59"
              onType={(v) => {
                setPrimaryHex(v);
                if (isValidHex(v))
                  setField("primaryColor", normalizeHex(v, prefs.primaryColor));
              }}
            />
            <View style={s.divider} />
            <ColorField
              label="Accent color"
              hex={accentHex}
              current={prefs.accentColor}
              presets={ACCENT_COLOR_PRESETS}
              onPick={applyAccent}
              placeholder="#F28C1E"
              onType={(v) => {
                setAccentHex(v);
                if (isValidHex(v))
                  setField("accentColor", normalizeHex(v, prefs.accentColor));
              }}
            />
          </View>
        ) : null}
      </Block>
    </>
  );

  /* -------------------------- Tab: Details -------------------------- */

  const renderDetails = () => (
    <>
      <Block
        title="Invoice heading"
        hint="Title shown at the top of the invoice"
      >
        <View style={s.chipWrap}>
          {INVOICE_TITLE_OPTIONS.map((title) => {
            const active = prefs.invoiceTitle === title;
            return (
              <Pressable
                key={title}
                onPress={() => setField("invoiceTitle", title)}
                style={[
                  s.chip,
                  active && {
                    backgroundColor: prefs.primaryColor,
                    borderColor: prefs.primaryColor,
                  },
                ]}
              >
                <Text style={[s.chipText, active && { color: "#fff" }]}>
                  {title}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </Block>

      <Block title="Spacing" hint="Compact fits more on one page">
        <View style={s.segment}>
          {DENSITY.map((d) => {
            const active = prefs.density === d.key;
            return (
              <Pressable
                key={d.key}
                onPress={() => setField("density", d.key)}
                style={[
                  s.segItem,
                  active && { backgroundColor: prefs.primaryColor },
                ]}
              >
                <Ionicons
                  name={d.icon}
                  size={16}
                  color={active ? "#fff" : colors.slate}
                />
                <Text style={[s.segText, active && { color: "#fff" }]}>
                  {d.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </Block>

      <Block title="Show on invoice" hint="Turn sections on or off">
        <View style={s.listCard}>
          {TOGGLES.map(([key, label, icon], i) => (
            <View key={key} style={[s.toggleRow, i > 0 && s.toggleBorder]}>
              <View style={s.toggleIcon}>
                <Ionicons name={icon} size={16} color={colors.navy} />
              </View>
              <Text style={s.toggleText}>{label}</Text>
              <Switch
                value={Boolean(prefs[key])}
                onValueChange={(v) => setField(key, v)}
                trackColor={{ false: "#D5DBE5", true: "#FBD2A5" }}
                thumbColor={prefs[key] ? colors.orange : "#fff"}
              />
            </View>
          ))}
        </View>
      </Block>
    </>
  );

  /* --------------------------- Tab: Text ---------------------------- */

  const renderText = () => (
    <>
      <Block
        title="Terms & conditions"
        hint="Shown at the bottom of the invoice"
      >
        <TextInput
          value={prefs.termsText}
          onChangeText={(v) => setField("termsText", v)}
          placeholder="e.g. Goods once sold will not be taken back."
          placeholderTextColor={colors.muted}
          style={[s.input, s.textArea]}
          multiline
          textAlignVertical="top"
        />
      </Block>
      <Block title="Thank-you note" hint="A short message in the footer">
        <TextInput
          value={prefs.footerMessage}
          onChangeText={(v) => setField("footerMessage", v)}
          placeholder="Thank you for your business!"
          placeholderTextColor={colors.muted}
          style={s.input}
        />
      </Block>
    </>
  );

  const tabBody = {
    style: renderStyle,
    details: renderDetails,
    text: renderText,
  }[tab]();

  /* ============================== UI =============================== */

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="fullScreen"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <StatusBar barStyle="light-content" />
      <KeyboardAvoidingView
        style={s.container}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        {/* ------------------------- Header ------------------------- */}
        <LinearGradient
          colors={colors.gradientNavy}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[s.header, { paddingTop: insets.top + 10 }]}
        >
          <Pressable hitSlop={10} onPress={onClose} style={s.headerBtn}>
            <Ionicons name="close" size={22} color="#fff" />
          </Pressable>

          <View style={s.headerCenter}>
            <Text style={s.headerTitle} numberOfLines={1}>
              Invoice Preview
            </Text>
            <View style={s.headerMeta}>
              <View
                style={[s.metaDot, { backgroundColor: prefs.accentColor }]}
              />
              <Text style={s.headerSub} numberOfLines={1}>
                {activeTemplate.name}
              </Text>
            </View>
          </View>

          {allowCustomize ? (
            <View
              style={[
                s.statusPill,
                hasChanges ? s.statusUnsaved : s.statusSaved,
              ]}
            >
              <Ionicons
                name={hasChanges ? "ellipse" : "checkmark-circle"}
                size={hasChanges ? 8 : 14}
                color={hasChanges ? "#FFB347" : "#7EE2A8"}
              />
              <Text style={s.statusText}>
                {hasChanges ? "Unsaved" : "Saved"}
              </Text>
            </View>
          ) : (
            <View style={{ width: 38 }} />
          )}
        </LinearGradient>

        {/* ----------------------- Live preview ---------------------- */}
        <ScrollView
          style={s.canvas}
          contentContainerStyle={s.canvasContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <View style={s.paper}>
            <View
              style={[s.paperStripe, { backgroundColor: prefs.accentColor }]}
            />
            <InvoiceTemplateRenderer
              sale={sale || SAMPLE_PREVIEW_SALE}
              settings={prefs}
              businessInfo={businessInfo}
            />
          </View>
        </ScrollView>

        {/* ------------------------- Sheet --------------------------- */}
        {allowCustomize && sheetOpen ? (
          <View style={[s.sheet, { height: sheetHeight }]}>
            <Pressable onPress={toggleSheet} hitSlop={10} style={s.handleWrap}>
              <View style={s.handle} />
            </Pressable>

            <View style={s.sheetHead}>
              <View style={{ flex: 1 }}>
                <Text style={s.sheetTitle}>Customize invoice</Text>
                <Text style={s.sheetSub}>
                  Changes show live in the preview above
                </Text>
              </View>
              {hasChanges ? (
                <Pressable onPress={handleReset} style={s.resetBtn} hitSlop={6}>
                  <Ionicons
                    name="refresh-outline"
                    size={14}
                    color={colors.orangeDark}
                  />
                  <Text style={s.resetText}>Reset</Text>
                </Pressable>
              ) : null}
            </View>

            <View style={s.tabs}>
              {TABS.map((t) => {
                const active = tab === t.key;
                return (
                  <Pressable
                    key={t.key}
                    onPress={() => setTab(t.key)}
                    style={[s.tab, active && s.tabActive]}
                  >
                    <Ionicons
                      name={t.icon}
                      size={16}
                      color={active ? prefs.primaryColor : colors.muted}
                    />
                    <Text
                      style={[
                        s.tabText,
                        active && { color: prefs.primaryColor },
                      ]}
                    >
                      {t.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <ScrollView
              style={{ flex: 1 }}
              contentContainerStyle={s.sheetBody}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              nestedScrollEnabled
            >
              {tabBody}
            </ScrollView>
          </View>
        ) : null}

        {/* ----------------------- Bottom bar ------------------------ */}
        <View
          style={[s.bottomBar, { paddingBottom: Math.max(insets.bottom, 12) }]}
        >
          {allowCustomize ? (
            <>
              <Pressable
                onPress={toggleSheet}
                style={[
                  s.ghostBtn,
                  sheetOpen && { backgroundColor: "#EAF0F8" },
                ]}
              >
                <Ionicons
                  name={sheetOpen ? "chevron-down" : "color-palette-outline"}
                  size={18}
                  color={colors.navy}
                />
                <Text style={s.ghostText}>
                  {sheetOpen ? "Hide" : "Customize"}
                </Text>
              </Pressable>

              <Pressable
                style={{ flex: 1 }}
                onPress={handleSave}
                disabled={saving}
              >
                {({ pressed }) => (
                  <LinearGradient
                    colors={colors.gradientOrange}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={[
                      s.primaryBtn,
                      (pressed || saving) && { opacity: 0.9 },
                    ]}
                  >
                    {saving ? (
                      <ActivityIndicator color="#fff" size="small" />
                    ) : (
                      <>
                        <Ionicons
                          name={
                            justSaved && !hasChanges
                              ? "checkmark-done"
                              : "checkmark-circle-outline"
                          }
                          size={19}
                          color="#fff"
                        />
                        <Text style={s.primaryText}>
                          {justSaved && !hasChanges ? "Saved" : "Save & Apply"}
                        </Text>
                      </>
                    )}
                  </LinearGradient>
                )}
              </Pressable>
            </>
          ) : (
            <>
              <Pressable
                style={[s.ghostBtn, !pdfUrl && { flex: 1 }]}
                onPress={onClose}
              >
                <Text style={s.ghostText}>Close</Text>
              </Pressable>
              {pdfUrl ? (
                <Pressable
                  style={{ flex: 1 }}
                  onPress={() =>
                    Linking.openURL(pdfUrl).catch(() =>
                      Alert.alert("PDF", "Could not open PDF link."),
                    )
                  }
                >
                  {({ pressed }) => (
                    <LinearGradient
                      colors={colors.gradientNavy}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 1 }}
                      style={[s.primaryBtn, pressed && { opacity: 0.9 }]}
                    >
                      <Ionicons
                        name="document-text-outline"
                        size={19}
                        color="#fff"
                      />
                      <Text style={s.primaryText}>Open PDF</Text>
                    </LinearGradient>
                  )}
                </Pressable>
              ) : null}
            </>
          )}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

/* ================================================================== */
/*  Styles                                                             */
/* ================================================================== */

const lift = Platform.select({
  ios: {
    shadowColor: "#0B2E59",
    shadowOpacity: 0.12,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
  },
  android: { elevation: 5 },
});

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#E8EDF5" },

  /* Header */
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: PAGE_PAD,
    paddingBottom: 16,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
    zIndex: 2,
    ...lift,
  },
  headerBtn: {
    width: 38,
    height: 38,
    borderRadius: 13,
    backgroundColor: "rgba(255,255,255,0.16)",
    alignItems: "center",
    justifyContent: "center",
  },
  headerCenter: { flex: 1, marginHorizontal: 12 },
  headerTitle: { fontFamily: fonts.bold, fontSize: 17, color: "#fff" },
  headerMeta: { flexDirection: "row", alignItems: "center", marginTop: 3 },
  metaDot: { width: 8, height: 8, borderRadius: 4, marginRight: 6 },
  headerSub: {
    fontFamily: fonts.medium,
    fontSize: 12,
    color: "rgba(255,255,255,0.8)",
    flexShrink: 1,
  },
  statusPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 11,
    height: 32,
    borderRadius: 999,
  },
  statusUnsaved: { backgroundColor: "rgba(255,179,71,0.18)" },
  statusSaved: { backgroundColor: "rgba(126,226,168,0.16)" },
  statusText: { fontFamily: fonts.bold, fontSize: 12, color: "#fff" },

  /* Preview */
  canvas: { flex: 1 },
  canvasContent: { padding: PAGE_PAD, paddingTop: 18, paddingBottom: 30 },
  paper: {
    backgroundColor: "#fff",
    borderRadius: 18,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "#E1E8F2",
    ...lift,
  },
  paperStripe: { height: 5, width: "100%" },

  /* Sheet */
  sheet: {
    backgroundColor: "#fff",
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    ...Platform.select({
      ios: {
        shadowColor: "#000",
        shadowOpacity: 0.12,
        shadowRadius: 16,
        shadowOffset: { width: 0, height: -5 },
      },
      android: { elevation: 14 },
    }),
  },
  handleWrap: { alignItems: "center", paddingTop: 9, paddingBottom: 4 },
  handle: {
    width: 42,
    height: 4.5,
    borderRadius: 3,
    backgroundColor: "#D3DAE6",
  },
  sheetHead: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: PAGE_PAD,
    paddingTop: 6,
    paddingBottom: 10,
  },
  sheetTitle: { fontFamily: fonts.bold, fontSize: 16, color: colors.navy },
  sheetSub: {
    fontFamily: fonts.medium,
    fontSize: 11.5,
    color: colors.muted,
    marginTop: 1,
  },
  resetBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: "#FFF3E4",
  },
  resetText: { fontFamily: fonts.bold, fontSize: 12, color: colors.orangeDark },

  tabs: {
    flexDirection: "row",
    borderBottomWidth: 1,
    borderBottomColor: "#E8EDF4",
    paddingHorizontal: PAGE_PAD,
  },
  tab: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 11,
    borderBottomWidth: 2.5,
    borderBottomColor: "transparent",
  },
  tabActive: { borderBottomColor: colors.orange },
  tabText: { fontFamily: fonts.bold, fontSize: 13, color: colors.muted },
  sheetBody: { paddingHorizontal: PAGE_PAD, paddingTop: 6, paddingBottom: 24 },

  /* Blocks */
  block: { marginTop: 14 },
  blockHead: { flexDirection: "row", alignItems: "flex-end", marginBottom: 10 },
  blockTitle: { fontFamily: fonts.bold, fontSize: 14, color: colors.navy },
  blockHint: {
    fontFamily: fonts.medium,
    fontSize: 11.5,
    color: colors.muted,
    marginTop: 1,
  },

  /* Template */
  tmplRow: { gap: 10, paddingRight: 6 },
  tmplCard: {
    width: 118,
    padding: 8,
    borderRadius: 16,
    borderWidth: 1.8,
    borderColor: "#E3E9F2",
    backgroundColor: "#fff",
  },
  tmplName: {
    fontFamily: fonts.bold,
    fontSize: 12.5,
    color: colors.navy,
    marginTop: 8,
  },
  tmplSub: {
    fontFamily: fonts.medium,
    fontSize: 10.5,
    color: colors.muted,
    marginTop: 1,
  },
  tick: {
    position: "absolute",
    top: 12,
    right: 12,
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: "#fff",
  },
  thumb: {
    height: 92,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#E3E9F2",
    backgroundColor: "#fff",
    overflow: "hidden",
  },
  thumbHead: {
    height: 22,
    justifyContent: "center",
    alignItems: "flex-end",
    paddingRight: 6,
  },
  thumbBadge: { width: 16, height: 6, borderRadius: 3 },
  thumbBody: { padding: 7, gap: 5 },
  thumbLine: { height: 4, borderRadius: 2, backgroundColor: "#CBD5E1" },
  thumbRow: { height: 5, borderRadius: 2, width: "100%" },
  thumbTotal: {
    height: 7,
    width: "38%",
    borderRadius: 3,
    alignSelf: "flex-end",
    marginTop: 1,
  },

  /* Color themes */
  themeGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  themeCard: {
    padding: 8,
    borderRadius: 14,
    borderWidth: 1.8,
    borderColor: "#E3E9F2",
    backgroundColor: "#fff",
  },
  themeBar: {
    flexDirection: "row",
    height: 30,
    borderRadius: 8,
    overflow: "hidden",
  },
  themeName: {
    fontFamily: fonts.semibold,
    fontSize: 11.5,
    color: colors.navy,
    marginTop: 7,
    textAlign: "center",
  },
  tickSmall: {
    position: "absolute",
    top: -6,
    right: -6,
    width: 18,
    height: 18,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: "#fff",
  },
  customToggle: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 12,
    padding: 10,
    borderRadius: 14,
    backgroundColor: "#F6F8FC",
    borderWidth: 1,
    borderColor: "#E8EDF4",
  },
  customToggleIcon: {
    width: 30,
    height: 30,
    borderRadius: 10,
    backgroundColor: "#FFF3E4",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 10,
  },
  customToggleText: {
    flex: 1,
    fontFamily: fonts.bold,
    fontSize: 13,
    color: colors.navy,
  },
  customBox: {
    marginTop: 10,
    padding: 12,
    borderRadius: 14,
    backgroundColor: "#F6F8FC",
    borderWidth: 1,
    borderColor: "#E8EDF4",
  },
  divider: { height: 1, backgroundColor: "#E3E9F2", marginVertical: 12 },
  colorField: {},
  colorFieldHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  colorFieldLabel: {
    fontFamily: fonts.bold,
    fontSize: 12.5,
    color: colors.slate,
  },
  hexPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#fff",
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "#E3E9F2",
  },
  hexPillDot: { width: 10, height: 10, borderRadius: 5 },
  hexPillText: { fontFamily: fonts.bold, fontSize: 11, color: colors.navy },
  swatchRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    marginBottom: 10,
  },
  swatchRing: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 2,
    borderColor: "transparent",
    alignItems: "center",
    justifyContent: "center",
  },
  swatch: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "rgba(0,0,0,0.06)",
  },

  /* Details */
  chipWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1.2,
    borderColor: "#DCE3EE",
    backgroundColor: "#fff",
  },
  chipText: { fontFamily: fonts.bold, fontSize: 12.5, color: colors.navy },
  segment: {
    flexDirection: "row",
    padding: 4,
    borderRadius: 14,
    backgroundColor: "#F1F4F9",
    gap: 4,
  },
  segItem: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 10,
    borderRadius: 11,
  },
  segText: { fontFamily: fonts.bold, fontSize: 13, color: colors.slate },
  listCard: {
    backgroundColor: "#F8FAFC",
    borderRadius: 16,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: "#E8EDF4",
  },
  toggleRow: { flexDirection: "row", alignItems: "center", paddingVertical: 7 },
  toggleBorder: { borderTopWidth: 1, borderTopColor: "#E8EDF4" },
  toggleIcon: {
    width: 30,
    height: 30,
    borderRadius: 10,
    backgroundColor: "#E9EFF8",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 10,
  },
  toggleText: {
    flex: 1,
    fontFamily: fonts.semibold,
    fontSize: 13.5,
    color: colors.navy,
  },

  /* Inputs */
  input: {
    minHeight: 46,
    borderRadius: 13,
    borderWidth: 1.2,
    borderColor: "#DCE3EE",
    backgroundColor: "#fff",
    paddingHorizontal: 12,
    fontFamily: fonts.medium,
    fontSize: 13.5,
    color: colors.navy,
  },
  textArea: { minHeight: 96, paddingTop: 12 },

  /* Bottom bar */
  bottomBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: "#fff",
    paddingHorizontal: PAGE_PAD,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: "#E2E8F0",
  },
  ghostBtn: {
    height: 50,
    paddingHorizontal: 18,
    borderRadius: 15,
    backgroundColor: "#F1F4F9",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
  },
  ghostText: { fontFamily: fonts.bold, fontSize: 14, color: colors.navy },
  primaryBtn: {
    height: 50,
    borderRadius: 15,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
  },
  primaryText: { fontFamily: fonts.bold, fontSize: 15, color: "#fff" },
});

export default InvoicePreviewModal;
