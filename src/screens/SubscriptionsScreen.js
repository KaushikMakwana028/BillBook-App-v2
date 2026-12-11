import React, { useCallback, useEffect, useState } from 'react';
import {
    ActivityIndicator,
    Linking,
    Pressable,
    RefreshControl,
    ScrollView,
    StyleSheet,
    Text,
    View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';

import { Header } from '../components/Header';
import { useAuth } from '../context/AuthContext';
import { useAppAlert } from '../context/AlertContext';
import { usePayment } from '../context/PaymentContext';
import { subscriptionService } from '../services/subscriptionService';
import { colors, fonts } from '../theme';

const COMPANY = {
    whatsapp: '918128966157',
};

const FALLBACK_PLANS = [
    {
        id: 1,
        slug: 'free-30-days',
        name: 'Free Trial',
        tagline: 'Automatic 30-day starter trial from signup',
        duration_days: 30,
        duration_label: '30 Days',
        price: 0,
        original_price: null,
        badge: 'FREE 30 DAYS',
        is_free: true,
        is_featured: false,
        features: [
            'Full billing & POS access',
            'Unlimited invoices & customers',
            'Barcode scanning & printing',
            'WhatsApp invoice sharing',
        ],
    },
    {
        id: 2,
        slug: '1-month',
        name: '1 Month Plan',
        tagline: 'Flexible monthly billing for your business',
        duration_days: 30,
        duration_label: '1 Month',
        price: 199,
        original_price: 299,
        badge: null,
        is_free: false,
        is_featured: false,
        features: [
            'Unlimited GST & retail invoices',
            'Inventory & barcode management',
            'Customer ledger & reports',
            'WhatsApp invoice sharing',
        ],
    },
    {
        id: 3,
        slug: '6-months',
        name: '6 Months Plan',
        tagline: 'Best balance of value & savings',
        duration_days: 180,
        duration_label: '6 Months',
        price: 999,
        original_price: 1194,
        badge: 'MOST POPULAR',
        is_free: false,
        is_featured: true,
        features: [
            'Everything in 1 Month Plan',
            'Save 16% vs monthly billing',
            'Priority WhatsApp & call support',
            'Custom invoice templates',
        ],
    },
    {
        id: 4,
        slug: '12-months',
        name: '12 Months Plan',
        tagline: 'Full year coverage with maximum savings',
        duration_days: 365,
        duration_label: '12 Months',
        price: 1799,
        original_price: 2388,
        badge: 'BEST VALUE',
        is_free: false,
        is_featured: false,
        features: [
            'Everything in 6 Months Plan',
            'Save 25% vs monthly billing',
            'Dedicated onboarding support',
            'Full-year uninterrupted access',
        ],
    },
];

const inr = (n) => {
    const num = Number(n) || 0;
    return `₹${num.toLocaleString('en-IN')}`;
};

const formatDate = (iso) => {
    if (!iso) return '—';
    const d = new Date(String(iso).replace(' ', 'T'));
    if (Number.isNaN(d.getTime())) return String(iso).slice(0, 10);
    return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};

export default function SubscriptionsScreen({ navigation }) {
    const { user, signOut, isPlanExpired } = useAuth();
    const { showAlert } = useAppAlert();
    const { creatingOrderPlanId, verifying, paymentVersion, startPlanCheckout, verifyOrder } = usePayment();
    const isGuest = Boolean(user?.isGuest);

    const [plans, setPlans] = useState(isGuest ? FALLBACK_PLANS : []);
    const [subscription, setSubscription] = useState(() =>
        isGuest
            ? {
                  has_active_plan: true,
                  status: 'trial',
                  is_trial: true,
                  is_paid: false,
                  is_expired: false,
                  plan_name: 'Free Trial',
                  duration_days: 30,
                  days_total: 30,
                  days_used: 0,
                  days_remaining: 30,
                  progress_percent: 0,
                  start_date: new Date().toISOString().slice(0, 10),
                  end_date: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
              }
            : user?.subscription || null
    );
    const [history, setHistory] = useState([]);
    const [loading, setLoading] = useState(!isGuest);
    const [refreshing, setRefreshing] = useState(false);
    const [errorMsg, setErrorMsg] = useState('');

    const fetchSubscriptionData = useCallback(async () => {
        if (isGuest) {
            return { plans: FALLBACK_PLANS, subscription: null, history: [], error: '' };
        }
        try {
            const res = await subscriptionService.getMySubscription({ useCache: false });
            if (res?.status && res?.data) {
                const dbPlans = Array.isArray(res.data.plans) ? res.data.plans : [];
                return {
                    plans: dbPlans.length > 0 ? dbPlans : FALLBACK_PLANS,
                    subscription: res.data.subscription || null,
                    history: Array.isArray(res.data.history) ? res.data.history : [],
                    error: '',
                };
            }
            return {
                plans: FALLBACK_PLANS,
                subscription: null,
                history: [],
                error: res?.message || 'Could not load plans from server.',
            };
        } catch (err) {
            try {
                const pRes = await subscriptionService.getPlans({ useCache: false });
                if (pRes?.status && pRes?.data) {
                    const dbPlans = Array.isArray(pRes.data.plans) ? pRes.data.plans : [];
                    return {
                        plans: dbPlans.length > 0 ? dbPlans : FALLBACK_PLANS,
                        subscription: pRes.data.subscription || null,
                        history: [],
                        error: '',
                    };
                }
            } catch {
                // fallback below
            }
            return {
                plans: FALLBACK_PLANS,
                subscription: null,
                history: [],
                error: err?.message || 'Unable to connect to subscription service.',
            };
        }
    }, [isGuest]);

    const loadData = useCallback(
        async (isPull = false) => {
            if (isGuest) {
                setPlans(FALLBACK_PLANS);
                setLoading(false);
                setRefreshing(false);
                return;
            }
            if (isPull) setRefreshing(true);
            else setLoading(true);
            setErrorMsg('');

            const result = await fetchSubscriptionData();
            setPlans(result.plans);
            if (result.subscription) setSubscription(result.subscription);
            setHistory(result.history);
            setErrorMsg(result.error);
            setLoading(false);
            setRefreshing(false);
        },
        [isGuest, fetchSubscriptionData]
    );

    useEffect(() => {
        if (isGuest) return undefined;
        let cancelled = false;
        fetchSubscriptionData().then((result) => {
            if (cancelled) return;
            setPlans(result.plans);
            if (result.subscription) setSubscription(result.subscription);
            setHistory(result.history);
            setErrorMsg(result.error);
            setLoading(false);
        });
        return () => {
            cancelled = true;
        };
    }, [isGuest, fetchSubscriptionData, paymentVersion]);

    const confirmLogout = () => {
        showAlert({
            type: 'confirm',
            icon: 'log-out-outline',
            title: 'Log out?',
            message: 'You will need to sign in again to access your account.',
            buttons: [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Log out', style: 'destructive', onPress: () => signOut() },
            ],
        });
    };

    const statusMeta = (() => {
        if (!subscription) {
            return {
                label: 'CHECKING',
                gradient: colors.gradientNavy,
                pillBg: 'rgba(255,255,255,0.18)',
                pillFg: '#fff',
                barColor: colors.orange,
            };
        }
        if (subscription.status === 'active') {
            return {
                label: 'ACTIVE PLAN',
                gradient: ['#0B2E59', '#0F4C81'],
                pillBg: '#22C55E',
                pillFg: '#fff',
                barColor: '#22C55E',
            };
        }
        if (subscription.status === 'trial') {
            return {
                label: 'FREE TRIAL',
                gradient: colors.gradientNavy,
                pillBg: colors.orange,
                pillFg: '#fff',
                barColor: colors.orange,
            };
        }
        return {
            label: 'EXPIRED',
            gradient: ['#991B1B', '#DC2626'],
            pillBg: 'rgba(255,255,255,0.22)',
            pillFg: '#fff',
            barColor: '#FCA5A5',
        };
    })();

    const daysRemaining = Number(subscription?.days_remaining ?? 0);
    const daysTotal = Math.max(1, Number(subscription?.days_total ?? 30));
    const progressPct = Math.min(100, Math.max(0, Number(subscription?.progress_percent ?? 0)));
    const remainingBarWidth = subscription?.is_expired ? 100 : Math.max(6, 100 - progressPct);

    return (
        <View style={s.screen}>
            <ScrollView
                showsVerticalScrollIndicator={false}
                contentContainerStyle={{ paddingBottom: 60 }}
                refreshControl={
                    <RefreshControl
                        refreshing={refreshing}
                        onRefresh={() => loadData(true)}
                        tintColor={colors.orange}
                    />
                }
            >
                <Header
                    title="Plans & Subscription"
                    subtitle="Choose the plan that fits your business"
                    bottomSpace={26}
                    onBack={() => navigation?.goBack?.()}
                    actions={
                        isPlanExpired
                            ? [{ icon: 'log-out-outline', onPress: confirmLogout }]
                            : undefined
                    }
                />

                <View style={s.body}>
                    {/* Hero Current Plan Banner */}
                    {subscription ? (
                        <LinearGradient
                            colors={statusMeta.gradient}
                            start={{ x: 0, y: 0 }}
                            end={{ x: 1, y: 1 }}
                            style={s.heroCard}
                        >
                            <View style={s.heroGlow} />

                            <View style={s.heroTop}>
                                <View style={{ flex: 1 }}>
                                    <View style={s.heroLabelRow}>
                                        <View style={[s.heroStatusPill, { backgroundColor: statusMeta.pillBg }]}>
                                            <View style={s.heroDot} />
                                            <Text style={[s.heroStatusText, { color: statusMeta.pillFg }]}>
                                                {statusMeta.label}
                                            </Text>
                                        </View>
                                    </View>
                                    <Text style={s.heroPlanName}>
                                        {subscription.plan_name || 'Free Trial'}
                                    </Text>
                                </View>

                                <View style={s.daysBadge}>
                                    <Text style={s.daysBadgeNum}>
                                        {subscription.is_expired ? '0' : daysRemaining}
                                    </Text>
                                    <Text style={s.daysBadgeLabel}>
                                        {subscription.is_expired
                                            ? 'EXPIRED'
                                            : daysRemaining === 1
                                            ? 'DAY LEFT'
                                            : 'DAYS LEFT'}
                                    </Text>
                                </View>
                            </View>

                            <View style={s.heroProgressTrack}>
                                <View
                                    style={[
                                        s.heroProgressFill,
                                        {
                                            width: `${remainingBarWidth}%`,
                                            backgroundColor: statusMeta.barColor,
                                        },
                                    ]}
                                />
                            </View>

                            <View style={s.heroDatesRow}>
                                <View style={s.heroDateChip}>
                                    <Ionicons name="calendar-outline" size={13} color="rgba(255,255,255,0.8)" />
                                    <Text style={s.heroDateText}>
                                        Started {formatDate(subscription.start_date)}
                                    </Text>
                                </View>
                                <View style={s.heroDateChip}>
                                    <Ionicons name="time-outline" size={13} color="rgba(255,255,255,0.8)" />
                                    <Text style={s.heroDateText}>
                                        {subscription.is_expired ? 'Ended ' : 'Valid till '}
                                        {formatDate(subscription.end_date)}
                                    </Text>
                                </View>
                            </View>
                        </LinearGradient>
                    ) : null}

                    {!!errorMsg && (
                        <View style={s.warnBox}>
                            <Ionicons name="alert-circle-outline" size={18} color={colors.orangeDark} />
                            <Text style={s.warnText}>{errorMsg}</Text>
                        </View>
                    )}

                    <View style={s.sectionHead}>
                        <Text style={s.sectionTitle}>Available Plans</Text>
                        <Text style={s.sectionSub}>Instant activation via Razorpay</Text>
                    </View>

                    {loading ? (
                        <View style={s.loadingBox}>
                            <ActivityIndicator size="large" color={colors.orange} />
                            <Text style={s.loadingText}>Loading plans...</Text>
                        </View>
                    ) : (
                        plans.map((p) => {
                            const isFree = Boolean(p.is_free || Number(p.price) <= 0);
                            const isCurrentPaid =
                                Boolean(subscription?.is_paid) &&
                                Number(subscription?.plan_id) === Number(p.id) &&
                                subscription?.status === 'active';
                            const isCurrentTrial =
                                isFree && Boolean(subscription?.is_trial) && subscription?.status === 'trial';
                            const isActiveCard = isCurrentPaid || isCurrentTrial;
                            const busy = creatingOrderPlanId === p.id;
                            const savings =
                                !isFree && p.original_price && Number(p.original_price) > Number(p.price)
                                    ? Math.round(Number(p.original_price) - Number(p.price))
                                    : 0;

                            return (
                                <View
                                    key={p.id || p.slug}
                                    style={[
                                        s.planCard,
                                        p.is_featured && !isActiveCard && s.planCardFeatured,
                                        isActiveCard && s.planCardActive,
                                    ]}
                                >
                                    {/* Top-right Ribbon: Active Plan takes priority and highlights strongly */}
                                    {isActiveCard ? (
                                        <View style={[s.ribbon, s.ribbonActive]}>
                                            <Ionicons name="checkmark-circle" size={13} color="#fff" />
                                            <Text style={s.ribbonText}>CURRENTLY ACTIVE</Text>
                                        </View>
                                    ) : p.badge ? (
                                        <View style={[s.ribbon, isFree && { backgroundColor: colors.navy }]}>
                                            <Ionicons
                                                name={isFree ? 'gift-outline' : 'star'}
                                                size={12}
                                                color="#fff"
                                            />
                                            <Text style={s.ribbonText}>{p.badge}</Text>
                                        </View>
                                    ) : null}

                                    <View style={s.planHeaderRow}>
                                        <Text style={s.planName}>{p.name}</Text>
                                        {isActiveCard && p.badge && !isFree ? (
                                            <View style={s.secondaryTag}>
                                                <Text style={s.secondaryTagText}>{p.badge}</Text>
                                            </View>
                                        ) : null}
                                    </View>
                                    {!!p.tagline && <Text style={s.planTagline}>{p.tagline}</Text>}

                                    <View style={s.priceRow}>
                                        <Text style={[s.price, isActiveCard && { color: '#15803D' }]}>
                                            {isFree ? 'FREE' : inr(p.price)}
                                        </Text>
                                        <Text style={s.cycle}>/ {p.duration_label || `${p.duration_days} Days`}</Text>
                                        {savings > 0 ? (
                                            <>
                                                <Text style={s.strike}>{inr(p.original_price)}</Text>
                                                <View style={s.saveChip}>
                                                    <Text style={s.saveChipText}>Save {inr(savings)}</Text>
                                                </View>
                                            </>
                                        ) : null}
                                    </View>

                                    {isActiveCard ? (
                                        <View style={s.activeStrip}>
                                            <View style={s.activeStripDot} />
                                            <Text style={s.activeStripText}>
                                                Active till {formatDate(subscription?.end_date)} · {daysRemaining} of{' '}
                                                {daysTotal} days left
                                            </Text>
                                        </View>
                                    ) : null}

                                    <View style={s.features}>
                                        {(Array.isArray(p.features) ? p.features : []).map((f) => (
                                            <View key={f} style={s.featureRow}>
                                                <Ionicons
                                                    name="checkmark-circle"
                                                    size={18}
                                                    color={isActiveCard ? colors.success : colors.orange}
                                                />
                                                <Text style={s.featureText}>{f}</Text>
                                            </View>
                                        ))}
                                    </View>

                                    {isFree ? (
                                        <View style={[s.freeFooter, isCurrentTrial && s.freeFooterActive]}>
                                            <Ionicons
                                                name={isCurrentTrial ? 'sparkles' : 'checkmark-done-outline'}
                                                size={18}
                                                color={isCurrentTrial ? '#15803D' : colors.muted}
                                            />
                                            <Text
                                                style={[
                                                    s.freeFooterText,
                                                    isCurrentTrial && { color: '#15803D' },
                                                ]}
                                            >
                                                {isCurrentTrial
                                                    ? `Free Trial Active · ${daysRemaining} of ${daysTotal} days left`
                                                    : subscription?.is_paid
                                                    ? 'Included 30-day starter trial'
                                                    : '30-day free trial period ended'}
                                            </Text>
                                        </View>
                                    ) : (
                                        <Pressable
                                            accessibilityRole="button"
                                            disabled={Boolean(creatingOrderPlanId)}
                                            onPress={() => startPlanCheckout(p)}
                                            style={({ pressed }) => [
                                                { marginTop: 18 },
                                                pressed && { opacity: 0.9 },
                                                busy && { opacity: 0.7 },
                                            ]}
                                        >
                                            <LinearGradient
                                                colors={
                                                    isCurrentPaid
                                                        ? ['#16A34A', '#15803D']
                                                        : p.is_featured
                                                        ? colors.gradientOrange
                                                        : colors.gradientNavy
                                                }
                                                start={{ x: 0, y: 0 }}
                                                end={{ x: 1, y: 1 }}
                                                style={s.ctaGrad}
                                            >
                                                {busy ? (
                                                    <ActivityIndicator color="#fff" size="small" />
                                                ) : (
                                                    <>
                                                        <Ionicons
                                                            name={isCurrentPaid ? 'refresh-circle' : 'shield-checkmark'}
                                                            size={18}
                                                            color="#fff"
                                                        />
                                                        <Text style={s.ctaGradText}>
                                                            {isCurrentPaid
                                                                ? `Extend Plan (+${p.duration_label || '30 Days'}) · ${inr(p.price)}`
                                                                : `Activate for ${inr(p.price)}`}
                                                        </Text>
                                                    </>
                                                )}
                                            </LinearGradient>
                                        </Pressable>
                                    )}
                                </View>
                            );
                        })
                    )}

                    {history.length > 0 ? (
                        <View style={s.historyCard}>
                            <Text style={s.historyTitle}>Recent Transactions</Text>
                            {history.map((h, idx) => {
                                const isPendingRow = String(h.status || '').toLowerCase() === 'created';
                                return (
                                    <View key={h.id || idx} style={[s.historyRow, idx > 0 && s.historyBorder]}>
                                        <View style={s.historyIcon}>
                                            <Ionicons
                                                name={h.status === 'paid' ? 'checkmark-done' : 'time-outline'}
                                                size={17}
                                                color={h.status === 'paid' ? colors.success : colors.orangeDark}
                                            />
                                        </View>
                                        <View style={{ flex: 1 }}>
                                            <Text style={s.historyPlan}>{h.plan_name || 'Subscription'}</Text>
                                            <Text style={s.historyMeta}>
                                                {formatDate(h.created_at)} · #{h.razorpay_payment_id || h.razorpay_order_id}
                                            </Text>
                                        </View>
                                        <View style={{ alignItems: 'flex-end' }}>
                                            <Text style={s.historyAmount}>{inr(h.amount)}</Text>
                                            {isPendingRow ? (
                                                <Pressable
                                                    disabled={verifying}
                                                    onPress={() =>
                                                        verifyOrder({
                                                            orderId: h.razorpay_order_id,
                                                            orderObj: {
                                                                orderId: h.razorpay_order_id,
                                                                planName: h.plan_name || 'Subscription',
                                                                amount: h.amount,
                                                            },
                                                            silent: false,
                                                        })
                                                    }
                                                >
                                                    <Text style={s.checkLink}>
                                                        {verifying ? 'Checking...' : 'Check Status'}
                                                    </Text>
                                                </Pressable>
                                            ) : (
                                                <Text
                                                    style={[
                                                        s.historyStatus,
                                                        {
                                                            color:
                                                                h.status === 'paid'
                                                                    ? colors.success
                                                                    : colors.orangeDark,
                                                        },
                                                    ]}
                                                >
                                                    {String(h.status || 'created').toUpperCase()}
                                                </Text>
                                            )}
                                        </View>
                                    </View>
                                );
                            })}
                        </View>
                    ) : null}

                    <View style={s.helpCard}>
                        <View style={s.helpIconBox}>
                            <Ionicons name="chatbubbles-outline" size={20} color={colors.navy} />
                        </View>
                        <View style={{ flex: 1 }}>
                            <Text style={s.helpTitle}>Need help with billing?</Text>
                            <Text style={s.helpSub}>Talk to Vision Technolabs support on WhatsApp.</Text>
                        </View>
                        <Pressable
                            accessibilityRole="button"
                            onPress={() =>
                                Linking.openURL(
                                    `https://wa.me/${COMPANY.whatsapp}?text=${encodeURIComponent(
                                        'Hi, I need help with my billbook24 subscription plan.'
                                    )}`
                                ).catch(() =>
                                    showAlert({
                                        type: 'warning',
                                        title: 'Unable to open',
                                        message: 'No app is available to open WhatsApp.',
                                    })
                                )
                            }
                            style={({ pressed }) => [s.helpBtn, pressed && { opacity: 0.85 }]}
                        >
                            <Text style={s.helpBtnText}>WhatsApp</Text>
                        </Pressable>
                    </View>
                </View>
            </ScrollView>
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
    body: { paddingHorizontal: 16, marginTop: -18 },

    /* Hero Current Plan Card */
    heroCard: {
        borderRadius: 24,
        padding: 20,
        marginBottom: 20,
        overflow: 'hidden',
        shadowColor: colors.navy,
        shadowOpacity: 0.22,
        shadowRadius: 18,
        shadowOffset: { width: 0, height: 10 },
        elevation: 8,
    },
    heroGlow: {
        position: 'absolute',
        top: -40,
        right: -30,
        width: 150,
        height: 150,
        borderRadius: 75,
        backgroundColor: 'rgba(255,255,255,0.08)',
    },
    heroTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    heroLabelRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 6 },
    heroStatusPill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        borderRadius: 999,
        paddingHorizontal: 10,
        paddingVertical: 4,
    },
    heroDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#fff' },
    heroStatusText: { fontFamily: fonts.extrabold, fontSize: 10.5, letterSpacing: 0.6 },
    heroPlanName: { fontFamily: fonts.extrabold, fontSize: 22, color: '#fff' },

    daysBadge: {
        backgroundColor: 'rgba(255,255,255,0.14)',
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.22)',
        borderRadius: 16,
        paddingHorizontal: 14,
        paddingVertical: 10,
        alignItems: 'center',
        minWidth: 82,
    },
    daysBadgeNum: { fontFamily: fonts.extrabold, fontSize: 22, color: '#fff', lineHeight: 24 },
    daysBadgeLabel: { fontFamily: fonts.bold, fontSize: 9.5, color: 'rgba(255,255,255,0.85)', letterSpacing: 0.5, marginTop: 2 },

    heroProgressTrack: {
        height: 7,
        backgroundColor: 'rgba(255,255,255,0.18)',
        borderRadius: 999,
        marginTop: 16,
        overflow: 'hidden',
    },
    heroProgressFill: { height: '100%', borderRadius: 999 },

    heroDatesRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        marginTop: 12,
        gap: 8,
        flexWrap: 'wrap',
    },
    heroDateChip: { flexDirection: 'row', alignItems: 'center', gap: 5 },
    heroDateText: { fontFamily: fonts.medium, fontSize: 12, color: 'rgba(255,255,255,0.86)' },

    sectionHead: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'baseline',
        marginBottom: 14,
        paddingHorizontal: 2,
    },
    sectionTitle: { fontFamily: fonts.extrabold, fontSize: 17, color: colors.navy },
    sectionSub: { fontFamily: fonts.medium, fontSize: 12, color: colors.muted },

    warnBox: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        backgroundColor: '#FFF4E5',
        borderRadius: 14,
        padding: 12,
        marginBottom: 14,
    },
    warnText: { flex: 1, fontFamily: fonts.medium, fontSize: 12.5, color: colors.orangeDark },

    loadingBox: { alignItems: 'center', paddingVertical: 40 },
    loadingText: { fontFamily: fonts.medium, fontSize: 13, color: colors.muted, marginTop: 10 },

    /* Plan Cards */
    planCard: {
        backgroundColor: colors.card,
        borderRadius: 22,
        padding: 20,
        marginBottom: 18,
        borderWidth: 1,
        borderColor: '#E8ECF2',
        ...shadow,
    },
    planCardFeatured: { borderColor: colors.orange, borderWidth: 1.8 },
    planCardActive: {
        backgroundColor: '#F0FDF4',
        borderColor: '#16A34A',
        borderWidth: 2,
        shadowColor: '#16A34A',
        shadowOpacity: 0.18,
        shadowRadius: 18,
        elevation: 6,
    },

    ribbon: {
        position: 'absolute',
        top: -11,
        right: 16,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        backgroundColor: colors.orange,
        borderRadius: 999,
        paddingHorizontal: 11,
        paddingVertical: 4,
    },
    ribbonActive: {
        backgroundColor: '#16A34A',
        paddingHorizontal: 12,
        paddingVertical: 5,
    },
    ribbonText: { fontFamily: fonts.extrabold, fontSize: 10, color: '#fff', letterSpacing: 0.5 },

    planHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap', paddingRight: 90 },
    planName: { fontFamily: fonts.extrabold, fontSize: 19, color: colors.navy },
    secondaryTag: {
        backgroundColor: '#FFF4E5',
        borderRadius: 999,
        paddingHorizontal: 8,
        paddingVertical: 3,
    },
    secondaryTagText: { fontFamily: fonts.bold, fontSize: 10, color: colors.orangeDark },
    planTagline: { fontFamily: fonts.medium, fontSize: 12.5, color: colors.muted, marginTop: 3 },

    priceRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 6, marginTop: 14, flexWrap: 'wrap' },
    price: { fontFamily: fonts.extrabold, fontSize: 30, color: colors.navy, lineHeight: 34 },
    cycle: { fontFamily: fonts.medium, fontSize: 13.5, color: colors.muted, marginBottom: 4 },
    strike: {
        fontFamily: fonts.medium,
        fontSize: 14,
        color: colors.muted,
        textDecorationLine: 'line-through',
        marginBottom: 4,
        marginLeft: 2,
    },
    saveChip: {
        backgroundColor: '#DCFCE7',
        borderRadius: 999,
        paddingHorizontal: 8,
        paddingVertical: 3,
        marginBottom: 4,
    },
    saveChipText: { fontFamily: fonts.extrabold, fontSize: 11, color: '#15803D' },

    activeStrip: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        backgroundColor: '#DCFCE7',
        borderRadius: 12,
        paddingHorizontal: 12,
        paddingVertical: 9,
        marginTop: 14,
    },
    activeStripDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#16A34A' },
    activeStripText: { flex: 1, fontFamily: fonts.bold, fontSize: 12.5, color: '#15803D' },

    features: { marginTop: 16, gap: 9 },
    featureRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
    featureText: { flex: 1, fontFamily: fonts.medium, fontSize: 13.5, color: colors.navy, lineHeight: 19 },

    freeFooter: {
        marginTop: 16,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        backgroundColor: '#F4F6FA',
        borderRadius: 12,
        paddingHorizontal: 12,
        paddingVertical: 11,
    },
    freeFooterActive: {
        backgroundColor: '#DCFCE7',
    },
    freeFooterText: { fontFamily: fonts.bold, fontSize: 13, color: colors.navy },

    ctaGrad: {
        height: 50,
        borderRadius: 14,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
    },
    ctaGradText: { fontFamily: fonts.bold, fontSize: 14.5, color: '#fff' },

    historyCard: {
        backgroundColor: '#fff',
        borderRadius: 20,
        padding: 16,
        marginBottom: 16,
        ...shadow,
    },
    historyTitle: { fontFamily: fonts.extrabold, fontSize: 15, color: colors.navy, marginBottom: 8 },
    historyRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10 },
    historyBorder: { borderTopWidth: 1, borderTopColor: '#EEF1F6' },
    historyIcon: {
        width: 34,
        height: 34,
        borderRadius: 10,
        backgroundColor: '#F4F6FA',
        alignItems: 'center',
        justifyContent: 'center',
    },
    historyPlan: { fontFamily: fonts.bold, fontSize: 13.5, color: colors.navy },
    historyMeta: { fontFamily: fonts.medium, fontSize: 11.5, color: colors.muted, marginTop: 2 },
    historyAmount: { fontFamily: fonts.extrabold, fontSize: 14, color: colors.navy },
    historyStatus: { fontFamily: fonts.bold, fontSize: 10.5, marginTop: 2 },
    checkLink: { fontFamily: fonts.bold, fontSize: 11.5, color: colors.blue, marginTop: 3 },

    helpCard: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        backgroundColor: '#fff',
        borderRadius: 18,
        padding: 14,
        marginTop: 4,
        ...shadow,
    },
    helpIconBox: {
        width: 40,
        height: 40,
        borderRadius: 12,
        backgroundColor: '#EFF6FF',
        alignItems: 'center',
        justifyContent: 'center',
    },
    helpTitle: { fontFamily: fonts.bold, fontSize: 14, color: colors.navy },
    helpSub: { fontFamily: fonts.medium, fontSize: 12, color: colors.muted, marginTop: 2 },
    helpBtn: { backgroundColor: colors.navy, borderRadius: 10, paddingHorizontal: 14, paddingVertical: 8 },
    helpBtnText: { fontFamily: fonts.bold, fontSize: 12.5, color: '#fff' },
});
