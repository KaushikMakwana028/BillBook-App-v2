import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  LayoutAnimation,
  Linking,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  UIManager,
  View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Header } from './Header';
import { useAuth } from '../context/AuthContext';
import { useAppAlert } from '../context/AlertContext';
import { colors, fonts } from '../theme';

if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

const VALID_IONICONS = new Set([
  'shield-checkmark-outline',
  'folder-open-outline',
  'analytics-outline',
  'card-outline',
  'lock-closed-outline',
  'trash-outline',
  'mail-outline',
  'checkmark-done-circle-outline',
  'person-circle-outline',
  'pricetags-outline',
  'document-text-outline',
  'ban-outline',
  'power-outline',
  'business-outline',
  'receipt-outline',
  'refresh-circle-outline',
]);

function safeIconName(name, fallback) {
  if (typeof name === 'string' && VALID_IONICONS.has(name)) {
    return name;
  }
  return fallback;
}

function formatReadableDate(raw) {
  if (!raw) return 'Recently updated';
  const str = String(raw).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(str)) {
    const parsed = new Date(str.includes('T') ? str : `${str}T00:00:00`);
    if (!Number.isNaN(parsed.getTime())) {
      try {
        return parsed.toLocaleDateString('en-IN', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
        });
      } catch {
        return str;
      }
    }
  }
  return str;
}

export default function LegalDocumentView({
  navigation,
  variant = 'privacy', // 'privacy' | 'terms'
  fetcher,
  fallbackDoc,
}) {
  const insets = useSafeAreaInsets();
  const { user, isPlanExpired } = useAuth();
  const { showAlert } = useAppAlert();

  const isPrivacy = variant === 'privacy';
  const accentColor = isPrivacy ? colors.blue : colors.orangeDark;
  const heroGradient = isPrivacy ? [colors.navy, colors.blue] : ['#0B2E59', '#1D4ED8'];
  const headerIcon = isPrivacy ? 'shield-checkmark' : 'document-text';

  const [doc, setDoc] = useState(fallbackDoc);
  const [source, setSource] = useState('loading'); // 'loading' | 'api' | 'default'
  const [syncError, setSyncError] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [collapsedMap, setCollapsedMap] = useState({});
  const [activeChipIdx, setActiveChipIdx] = useState(0);

  const scrollRef = useRef(null);
  const sectionYRef = useRef({});
  const [intro] = useState(() => new Animated.Value(0));

  const applyResponse = useCallback(
    (res) => {
      if (res?.doc) {
        setDoc(res.doc);
        setSource(res.source || 'default');
        setSyncError(res.source === 'default' ? res.error : null);
      }
    },
    []
  );

  const loadDocument = useCallback(
    async ({ forceRefresh = false } = {}) => {
      try {
        const res = await fetcher({ useCache: !forceRefresh });
        applyResponse(res);
      } catch (err) {
        setDoc(fallbackDoc);
        setSource('default');
        setSyncError(err?.message || 'Unable to sync from server');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [applyResponse, fetcher, fallbackDoc]
  );

  useEffect(() => {
    let cancelled = false;
    fetcher({ useCache: true })
      .then((res) => {
        if (!cancelled) applyResponse(res);
      })
      .catch((err) => {
        if (!cancelled) {
          setDoc(fallbackDoc);
          setSource('default');
          setSyncError(err?.message || 'Unable to sync from server');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [applyResponse, fallbackDoc, fetcher]);

  useEffect(() => {
    Animated.timing(intro, {
      toValue: 1,
      duration: 420,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [intro]);

  const onRefresh = () => {
    setRefreshing(true);
    loadDocument({ forceRefresh: true });
  };

  const sections = Array.isArray(doc?.sections) ? doc.sections : [];

  const allCollapsed =
    sections.length > 0 && sections.every((sec, i) => Boolean(collapsedMap[sec.id || i]));

  const toggleAllSections = () => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    if (allCollapsed) {
      setCollapsedMap({});
      return;
    }
    const next = {};
    sections.forEach((sec, i) => {
      next[sec.id || i] = true;
    });
    setCollapsedMap(next);
  };

  const toggleSection = (key) => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setCollapsedMap((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  const jumpToSection = (idx, key) => {
    setActiveChipIdx(idx);
    if (collapsedMap[key]) {
      LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
      setCollapsedMap((prev) => ({ ...prev, [key]: false }));
    }
    const y = sectionYRef.current[idx];
    if (typeof y === 'number' && scrollRef.current) {
      scrollRef.current.scrollTo({ y: Math.max(0, y - 12), animated: true });
    }
  };

  const contactEmail = doc?.contact?.email || doc?.contact_email || 'contact@visiontechnolabs.com';
  const contactPhone = doc?.contact?.phone || '';
  const contactWebsite = doc?.contact?.website || '';

  const openContactEmail = async () => {
    const subject = encodeURIComponent(`${doc?.title || 'Legal'} Inquiry - ${doc?.app_name || 'billbook24'}`);
    try {
      await Linking.openURL(`mailto:${contactEmail}?subject=${subject}`);
    } catch {
      showAlert({
        type: 'info',
        icon: 'mail-outline',
        title: 'Contact Email',
        message: `Please write to us at ${contactEmail}`,
      });
    }
  };

  const openExternal = async (url, fallbackTitle) => {
    try {
      await Linking.openURL(url);
    } catch {
      showAlert({
        type: 'info',
        icon: 'information-circle-outline',
        title: fallbackTitle,
        message: url,
      });
    }
  };

  const switchLegalDoc = () => {
    if (isPrivacy) {
      navigation.replace('TermsConditions');
    } else {
      navigation.replace('PrivacyPolicy');
    }
  };

  return (
    <View style={s.screen}>
      <ScrollView
        ref={scrollRef}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={colors.orange}
            colors={[colors.orange, colors.navy]}
          />
        }
        contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, 16) + 36 }}
      >
        <Header
          title={doc?.title || (isPrivacy ? 'Privacy Policy' : 'Terms & Conditions')}
          subtitle={doc?.company_name ? `${doc.company_name} · ${doc.app_name || 'billbook24'}` : 'billbook24 Legal'}
          onBack={() => navigation.goBack()}
          bottomSpace={28}
          actions={[
            {
              icon: allCollapsed ? 'expand-outline' : 'contract-outline',
              onPress: toggleAllSections,
            },
            {
              icon: 'refresh-outline',
              onPress: onRefresh,
            },
          ]}
        />

        <Animated.View
          style={[
            s.body,
            {
              opacity: intro,
              transform: [
                {
                  translateY: intro.interpolate({
                    inputRange: [0, 1],
                    outputRange: [16, 0],
                  }),
                },
              ],
            },
          ]}
        >
          {/* Floating Hero Card */}
          <View style={s.heroCard}>
            <View style={s.heroTopRow}>
              <LinearGradient
                colors={heroGradient}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={s.heroBadgeIcon}
              >
                <Ionicons name={headerIcon} size={26} color="#fff" />
              </LinearGradient>

              <View style={{ flex: 1 }}>
                <Text style={s.heroTitle}>{doc?.title}</Text>
                {doc?.subtitle ? <Text style={s.heroSubtitle}>{doc.subtitle}</Text> : null}
              </View>
            </View>

            {/* Metadata Pills */}
            <View style={s.metaRow}>
              <View style={s.metaPill}>
                <Ionicons name="layers-outline" size={13} color={colors.navy} />
                <Text style={s.metaPillText}>Version {doc?.version || '1.0'}</Text>
              </View>

              <View style={s.metaPill}>
                <Ionicons name="calendar-outline" size={13} color={colors.navy} />
                <Text style={s.metaPillText}>
                  Updated {formatReadableDate(doc?.last_updated || doc?.effective_date)}
                </Text>
              </View>

              <View
                style={[
                  s.metaPill,
                  source === 'api' ? s.metaPillLive : s.metaPillDefault,
                ]}
              >
                <View
                  style={[
                    s.statusDot,
                    { backgroundColor: source === 'api' ? colors.success : colors.orangeDark },
                  ]}
                />
                <Text
                  style={[
                    s.metaPillText,
                    { color: source === 'api' ? colors.success : colors.orangeDark },
                  ]}
                >
                  {loading
                    ? 'Syncing...'
                    : source === 'api'
                      ? 'Synced via API'
                      : 'Standard Copy'}
                </Text>
              </View>
            </View>

            {/* Summary Callout */}
            {doc?.summary ? (
              <View style={[s.summaryBox, { borderLeftColor: accentColor }]}>
                <View style={s.summaryHead}>
                  <Ionicons name="sparkles-outline" size={15} color={accentColor} />
                  <Text style={[s.summaryLabel, { color: accentColor }]}>Key Highlights</Text>
                </View>
                <Text style={s.summaryText}>{doc.summary}</Text>
              </View>
            ) : null}

            {/* Subtle Retry Notice if API unreachable */}
            {source === 'default' && syncError ? (
              <Pressable
                onPress={onRefresh}
                style={({ pressed }) => [s.syncNotice, pressed && { opacity: 0.8 }]}
              >
                <Ionicons name="cloud-offline-outline" size={15} color={colors.slate} />
                <Text style={s.syncNoticeText} numberOfLines={2}>
                  Showing standard document copy. Tap to retry live sync.
                </Text>
                <Ionicons name="refresh" size={14} color={colors.blue} />
              </Pressable>
            ) : null}
          </View>

          {/* Loading Indicator Bar on Initial Fetch */}
          {loading ? (
            <View style={s.loadingBar}>
              <ActivityIndicator size="small" color={colors.orange} />
              <Text style={s.loadingText}>Fetching latest policy from server...</Text>
            </View>
          ) : null}

          {/* Quick Jump Chips */}
          {sections.length > 1 ? (
            <View style={s.chipsWrap}>
              <View style={s.sectionHeadRow}>
                <Text style={s.sectionHeaderLabel}>Sections ({sections.length})</Text>
                <Pressable onPress={toggleAllSections} hitSlop={8}>
                  <Text style={s.toggleAllText}>
                    {allCollapsed ? 'Expand all' : 'Collapse all'}
                  </Text>
                </Pressable>
              </View>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={s.chipsScroll}
              >
                {sections.map((sec, idx) => {
                  const key = sec.id || idx;
                  const active = activeChipIdx === idx;
                  return (
                    <Pressable
                      key={String(key)}
                      onPress={() => jumpToSection(idx, key)}
                      style={({ pressed }) => [
                        s.chip,
                        active && { backgroundColor: colors.navy, borderColor: colors.navy },
                        pressed && { opacity: 0.85 },
                      ]}
                    >
                      <Text style={[s.chipNum, active && { color: colors.orangeLight }]}>
                        {String(idx + 1).padStart(2, '0')}
                      </Text>
                      <Text
                        style={[s.chipText, active && { color: '#fff' }]}
                        numberOfLines={1}
                      >
                        {sec.title}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>
          ) : null}

          {/* Document Section Cards */}
          {sections.map((sec, idx) => {
            const key = sec.id || idx;
            const collapsed = Boolean(collapsedMap[key]);
            const bullets = Array.isArray(sec.bullets) ? sec.bullets.filter(Boolean) : [];
            const iconName = safeIconName(
              sec.icon,
              isPrivacy ? 'shield-checkmark-outline' : 'document-text-outline'
            );

            return (
              <View
                key={String(key)}
                onLayout={(e) => {
                  sectionYRef.current[idx] = e.nativeEvent.layout.y;
                }}
                style={s.sectionCard}
              >
                <Pressable
                  onPress={() => toggleSection(key)}
                  style={({ pressed }) => [s.sectionPress, pressed && { opacity: 0.8 }]}
                >
                  <View style={[s.sectionIconBox, { backgroundColor: `${accentColor}16` }]}>
                    <Ionicons name={iconName} size={20} color={accentColor} />
                  </View>

                  <View style={{ flex: 1 }}>
                    <Text style={s.sectionStep}>SECTION {String(idx + 1).padStart(2, '0')}</Text>
                    <Text style={s.sectionTitle}>{sec.title}</Text>
                  </View>

                  <View style={s.chevronPill}>
                    <Ionicons
                      name={collapsed ? 'chevron-down' : 'chevron-up'}
                      size={16}
                      color={colors.slate}
                    />
                  </View>
                </Pressable>

                {!collapsed ? (
                  <View style={s.sectionContent}>
                    {sec.body ? <Text style={s.sectionBody}>{sec.body}</Text> : null}

                    {bullets.length > 0 ? (
                      <View style={s.bulletsList}>
                        {bullets.map((bullet, bIdx) => (
                          <View key={bIdx} style={s.bulletRow}>
                            <View style={[s.bulletDot, { backgroundColor: accentColor }]} />
                            <Text style={s.bulletText}>{bullet}</Text>
                          </View>
                        ))}
                      </View>
                    ) : null}
                  </View>
                ) : null}
              </View>
            );
          })}

          {/* Support & Cross-Navigation Footer Card */}
          <View style={s.footerCard}>
            <View style={s.footerCardHead}>
              <View style={s.footerIconWrap}>
                <Ionicons name="help-buoy-outline" size={22} color={colors.orange} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={s.footerCardTitle}>Questions about these terms?</Text>
                <Text style={s.footerCardSub}>
                  Reach out to {doc?.company_name || 'Vision Technolabs'} for clarifications.
                </Text>
              </View>
            </View>

            <View style={s.footerActions}>
              <Pressable
                onPress={openContactEmail}
                style={({ pressed }) => [s.primaryFooterBtn, pressed && { opacity: 0.9 }]}
              >
                <Ionicons name="mail-outline" size={17} color="#fff" />
                <Text style={s.primaryFooterBtnText}>Email Support</Text>
              </Pressable>

              <Pressable
                onPress={switchLegalDoc}
                style={({ pressed }) => [s.secondaryFooterBtn, pressed && { opacity: 0.85 }]}
              >
                <Ionicons
                  name={isPrivacy ? 'document-text-outline' : 'shield-checkmark-outline'}
                  size={17}
                  color={colors.navy}
                />
                <Text style={s.secondaryFooterBtnText}>
                  {isPrivacy ? 'Terms & Conditions' : 'Privacy Policy'}
                </Text>
              </Pressable>
            </View>

            {(contactPhone || contactWebsite) ? (
              <View style={s.contactChipsRow}>
                {contactPhone ? (
                  <Pressable
                    onPress={() => openExternal(`tel:${contactPhone.replace(/\s+/g, '')}`, 'Phone')}
                    style={({ pressed }) => [s.contactChip, pressed && { opacity: 0.8 }]}
                  >
                    <Ionicons name="call-outline" size={14} color={colors.blue} />
                    <Text style={s.contactChipText}>{contactPhone}</Text>
                  </Pressable>
                ) : null}
                {contactWebsite ? (
                  <Pressable
                    onPress={() => openExternal(contactWebsite, 'Website')}
                    style={({ pressed }) => [s.contactChip, pressed && { opacity: 0.8 }]}
                  >
                    <Ionicons name="globe-outline" size={14} color={colors.blue} />
                    <Text style={s.contactChipText} numberOfLines={1}>
                      {contactWebsite.replace(/^https?:\/\//i, '')}
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            ) : null}

            {isPrivacy && user && !isPlanExpired ? (
              <Pressable
                onPress={() => navigation.navigate('DeleteAccount')}
                style={({ pressed }) => [s.deleteShortcut, pressed && { opacity: 0.8 }]}
              >
                <Ionicons name="trash-outline" size={15} color={colors.danger} />
                <Text style={s.deleteShortcutText}>Manage or permanently delete account</Text>
                <Ionicons name="chevron-forward" size={15} color={colors.danger} />
              </Pressable>
            ) : null}
          </View>
        </Animated.View>
      </ScrollView>
    </View>
  );
}

const cardShadow = {
  shadowColor: colors.navy,
  shadowOpacity: 0.07,
  shadowRadius: 14,
  shadowOffset: { width: 0, height: 5 },
  elevation: 3,
};

const s = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  body: {
    paddingHorizontal: 16,
    marginTop: -28,
  },

  heroCard: {
    backgroundColor: colors.card,
    borderRadius: 22,
    padding: 18,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#E8EDF4',
    ...cardShadow,
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    marginBottom: 14,
  },
  heroBadgeIcon: {
    width: 54,
    height: 54,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroTitle: {
    fontFamily: fonts.extrabold,
    fontSize: 20,
    color: colors.navy,
  },
  heroSubtitle: {
    fontFamily: fonts.medium,
    fontSize: 13,
    color: colors.muted,
    marginTop: 3,
    lineHeight: 18,
  },

  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 14,
  },
  metaPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#F3F6FA',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 20,
  },
  metaPillLive: {
    backgroundColor: '#ECFDF3',
  },
  metaPillDefault: {
    backgroundColor: '#FFF7ED',
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  metaPillText: {
    fontFamily: fonts.semibold,
    fontSize: 11.5,
    color: colors.navy,
  },

  summaryBox: {
    backgroundColor: '#F8FAFD',
    borderRadius: 14,
    padding: 13,
    borderLeftWidth: 3.5,
  },
  summaryHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 4,
  },
  summaryLabel: {
    fontFamily: fonts.bold,
    fontSize: 12,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  summaryText: {
    fontFamily: fonts.medium,
    fontSize: 13.5,
    lineHeight: 20,
    color: '#2A3F5F',
  },

  syncNotice: {
    marginTop: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#F3F6FA',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  syncNoticeText: {
    flex: 1,
    fontFamily: fonts.medium,
    fontSize: 12,
    color: colors.slate,
  },

  loadingBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: colors.card,
    borderRadius: 14,
    paddingVertical: 10,
    marginBottom: 14,
    ...cardShadow,
  },
  loadingText: {
    fontFamily: fonts.semibold,
    fontSize: 12.5,
    color: colors.slate,
  },

  chipsWrap: {
    marginBottom: 14,
  },
  sectionHeadRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
    paddingHorizontal: 4,
  },
  sectionHeaderLabel: {
    fontFamily: fonts.bold,
    fontSize: 12,
    letterSpacing: 0.8,
    color: colors.muted,
    textTransform: 'uppercase',
  },
  toggleAllText: {
    fontFamily: fonts.bold,
    fontSize: 12.5,
    color: colors.blue,
  },
  chipsScroll: {
    gap: 8,
    paddingVertical: 2,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 7,
    maxWidth: 200,
  },
  chipNum: {
    fontFamily: fonts.extrabold,
    fontSize: 11.5,
    color: colors.orangeDark,
  },
  chipText: {
    fontFamily: fonts.semibold,
    fontSize: 12.5,
    color: colors.navy,
    flexShrink: 1,
  },

  sectionCard: {
    backgroundColor: colors.card,
    borderRadius: 20,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#EBF0F6',
    overflow: 'hidden',
    ...cardShadow,
  },
  sectionPress: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 15,
    paddingVertical: 14,
  },
  sectionIconBox: {
    width: 42,
    height: 42,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionStep: {
    fontFamily: fonts.bold,
    fontSize: 10.5,
    letterSpacing: 0.7,
    color: colors.muted,
    marginBottom: 1,
  },
  sectionTitle: {
    fontFamily: fonts.bold,
    fontSize: 15.5,
    color: colors.navy,
  },
  chevronPill: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#F3F6FA',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionContent: {
    paddingHorizontal: 16,
    paddingBottom: 16,
    paddingTop: 2,
    borderTopWidth: 1,
    borderTopColor: '#F1F4F8',
  },
  sectionBody: {
    fontFamily: fonts.medium,
    fontSize: 13.8,
    lineHeight: 21.5,
    color: '#2B405E',
    marginTop: 10,
  },
  bulletsList: {
    marginTop: 10,
    gap: 8,
  },
  bulletRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: '#F9FBFD',
    borderRadius: 12,
    paddingHorizontal: 11,
    paddingVertical: 9,
  },
  bulletDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginTop: 7,
  },
  bulletText: {
    flex: 1,
    fontFamily: fonts.medium,
    fontSize: 13.2,
    lineHeight: 19.5,
    color: '#344B6B',
  },

  footerCard: {
    backgroundColor: colors.card,
    borderRadius: 20,
    padding: 16,
    marginTop: 4,
    borderWidth: 1,
    borderColor: '#E8EDF4',
    ...cardShadow,
  },
  footerCardHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 14,
  },
  footerIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: `${colors.orange}1C`,
    alignItems: 'center',
    justifyContent: 'center',
  },
  footerCardTitle: {
    fontFamily: fonts.extrabold,
    fontSize: 15.5,
    color: colors.navy,
  },
  footerCardSub: {
    fontFamily: fonts.medium,
    fontSize: 12.5,
    color: colors.muted,
    marginTop: 2,
  },
  footerActions: {
    flexDirection: 'row',
    gap: 10,
  },
  primaryFooterBtn: {
    flex: 1,
    height: 44,
    borderRadius: 13,
    backgroundColor: colors.navy,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  primaryFooterBtnText: {
    fontFamily: fonts.bold,
    fontSize: 13.5,
    color: '#fff',
  },
  secondaryFooterBtn: {
    flex: 1,
    height: 44,
    borderRadius: 13,
    backgroundColor: '#F3F6FA',
    borderWidth: 1,
    borderColor: '#DCE4EE',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  secondaryFooterBtnText: {
    fontFamily: fonts.bold,
    fontSize: 13,
    color: colors.navy,
  },
  contactChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 10,
  },
  contactChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#F3F6FA',
    borderRadius: 999,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  contactChipText: {
    fontFamily: fonts.semibold,
    fontSize: 12,
    color: colors.navy,
  },
  deleteShortcut: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#F1F4F8',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  deleteShortcutText: {
    fontFamily: fonts.semibold,
    fontSize: 12.5,
    color: colors.danger,
  },
});
