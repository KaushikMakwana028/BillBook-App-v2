import React, { useCallback, useEffect, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    Linking,
    Pressable,
    RefreshControl,
    ScrollView,
    StyleSheet,
    Text,
    View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { Header } from '../components/Header';
import { useAuth } from '../context/AuthContext';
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

const openUrl = async (url) => {
    try {
        await Linking.openURL(url);
    } catch {
        Alert.alert('Unable to open', 'No app is available to open this link.');
    }
};

export default function SubscriptionsScreen({ navigation }) {
    const { user, signOut, isPlanExpired } = useAuth();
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
        Alert.alert('Log out?', 'You will need to sign in again to access your account.', [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Log out', style: 'destructive', onPress: () => signOut() },
        ]);
    };

    const statusMeta = (() => {
        if (!subscription) {
            return { label: 'CHECKING', bg: '#E8EEF7', fg: colors.navy };
        }
        if (subscription.status === 'active') {
            return { label: 'ACTIVE PLAN', bg: '#E7F7EE', fg: colors.success };
        }
        if (subscription.status === 'trial') {
            return { label: 'FREE TRIAL', bg: '#FFF4E5', fg: colors.orangeDark };
        }
        return { label: 'EXPIRED', bg: '#FDECEC', fg: colors.danger };
    })();

    const daysRemaining = Number(subscription?.days_remaining ?? 0);
    const daysTotal = Math.max(1, Number(subscription?.days_total ?? 30));
    const progressPct = Math.min(100, Math.max(0, Number(subscription?.progress_percent ?? 0)));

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
                    bottomSpace={22}
                    onBack={() => navigation?.goBack?.()}
                    actions={
                        isPlanExpired
                            ? [{ icon: 'log-out-outline', onPress: confirmLogout }]
                            : undefined
                    }
                />

                <View style={s.body}>
                    {subscription ? (
                        <View style={s.statusCard}>
                            <View style={s.statusTop}>
                                <View style={{ flex: 1 }}>
                                    <Text style={s.statusCaption}>CURRENT PLAN</Text>
                                    <Text style={s.statusTitle}>{subscription.plan_name || 'Free Trial'}</Text>
                                </View>
                                <View style={[s.statusBadge, { backgroundColor: statusMeta.bg }]}>
                                    <Text style={[s.statusBadgeText, { color: statusMeta.fg }]}>
                                        {statusMeta.label}
                                    </Text>
                                </View>
                            </View>

                            <View style={s.daysRow}>
                                <Text style={s.daysCount}>
                                    {subscription.is_expired
                                        ? 'Your plan has expired'
                                        : `${daysRemaining} ${daysRemaining === 1 ? 'day' : 'days'} remaining`}
                                </Text>
                                <Text style={s.daysSub}>
                                    {subscription.is_trial
                                        ? `Auto-counted from ${formatDate(subscription.start_date)}`
                                        : `Valid till ${formatDate(subscription.end_date)}`}
                                </Text>
                            </View>

                            <View style={s.progressTrack}>
                                <View
                                    style={[
                                        s.progressFill,
                                        {
                                            width: `${subscription.is_expired ? 100 : Math.max(6, 100 - progressPct)}%`,
                                            backgroundColor: subscription.is_expired
                                                ? colors.danger
                                                : subscription.is_trial
                                                ? colors.orange
                                                : colors.success,
                                        },
                                    ]}
                                />
                            </View>

                            <View style={s.dateRow}>
                                <Text style={s.dateText}>Start: {formatDate(subscription.start_date)}</Text>
                                <Text style={s.dateText}>End: {formatDate(subscription.end_date)}</Text>
                            </View>
                        </View>
                    ) : null}

                    {!!errorMsg && (
                        <View style={s.warnBox}>
                            <Ionicons name="alert-circle-outline" size={18} color={colors.orangeDark} />
                            <Text style={s.warnText}>{errorMsg}</Text>
                        </View>
                    )}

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
                            const busy = creatingOrderPlanId === p.id;

                            return (
                                <View
                                    key={p.id || p.slug}
                                    style={[
                                        s.planCard,
                                        p.is_featured && s.planCardFeatured,
                                        (isCurrentPaid || isCurrentTrial) && s.planCardActive,
                                    ]}
                                >
                                    {!!p.badge && (
                                        <View
                                            style={[
                                                s.ribbon,
                                                isFree && { backgroundColor: colors.navy },
                                            ]}
                                        >
                                            <Ionicons
                                                name={isFree ? 'gift-outline' : 'star'}
                                                size={12}
                                                color="#fff"
                                            />
                                            <Text style={s.ribbonText}>{p.badge}</Text>
                                        </View>
                                    )}

                                    <Text style={s.planName}>{p.name}</Text>
                                    {!!p.tagline && <Text style={s.planTagline}>{p.tagline}</Text>}

                                    <View style={s.priceRow}>
                                        <Text style={s.price}>{isFree ? 'FREE' : inr(p.price)}</Text>
                                        <Text style={s.cycle}>/ {p.duration_label || `${p.duration_days} Days`}</Text>
                                        {!isFree && p.original_price && Number(p.original_price) > Number(p.price) ? (
                                            <Text style={s.strike}>{inr(p.original_price)}</Text>
                                        ) : null}
                                    </View>

                                    <View style={s.features}>
                                        {(Array.isArray(p.features) ? p.features : []).map((f) => (
                                            <View key={f} style={s.featureRow}>
                                                <Ionicons name="checkmark-circle" size={18} color={colors.orange} />
                                                <Text style={s.featureText}>{f}</Text>
                                            </View>
                                        ))}
                                    </View>

                                    {isFree ? (
                                        <View style={s.freeFooter}>
                                            <Ionicons
                                                name={isCurrentTrial ? 'time-outline' : 'checkmark-done-outline'}
                                                size={18}
                                                color={isCurrentTrial ? colors.orangeDark : colors.muted}
                                            />
                                            <Text style={s.freeFooterText}>
                                                {isCurrentTrial
                                                    ? `Active · ${daysRemaining} of ${daysTotal} days left`
                                                    : subscription?.is_paid
                                                    ? 'Included free starter trial'
                                                    : '30-day free trial period ended'}
                                            </Text>
                                        </View>
                                    ) : (
                                        <Pressable
                                            accessibilityRole="button"
                                            disabled={Boolean(creatingOrderPlanId)}
                                            onPress={() => startPlanCheckout(p)}
                                            style={({ pressed }) => [
                                                s.cta,
                                                p.is_featured ? s.ctaPrimary : s.ctaOutline,
                                                pressed && { opacity: 0.9 },
                                                busy && { opacity: 0.7 },
                                            ]}
                                        >
                                            {busy ? (
                                                <ActivityIndicator
                                                    color={p.is_featured ? '#fff' : colors.navy}
                                                    size="small"
                                                />
                                            ) : (
                                                <Text
                                                    style={[
                                                        s.ctaText,
                                                        p.is_featured ? s.ctaTextPrimary : s.ctaTextOutline,
                                                    ]}
                                                >
                                                    {isCurrentPaid
                                                        ? `Extend ${p.name}`
                                                        : `Pay ${inr(p.price)} with Razorpay`}
                                                </Text>
                                            )}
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
                        <Ionicons name="chatbubbles-outline" size={20} color={colors.navy} />
                        <View style={{ flex: 1 }}>
                            <Text style={s.helpTitle}>Need help with billing?</Text>
                            <Text style={s.helpSub}>Talk to Vision Technolabs support on WhatsApp.</Text>
                        </View>
                        <Pressable
                            accessibilityRole="button"
                            onPress={() =>
                                openUrl(
                                    `https://wa.me/${COMPANY.whatsapp}?text=${encodeURIComponent(
                                        'Hi, I need help with my billbook24 subscription plan.'
                                    )}`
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
    shadowOpacity: 0.07,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 5 },
    elevation: 3,
};

const s = StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.bg },
    body: { paddingHorizontal: 16, marginTop: -8 },

    statusCard: {
        backgroundColor: '#fff',
        borderRadius: 20,
        padding: 18,
        marginBottom: 16,
        borderWidth: 1,
        borderColor: '#E8ECF2',
        ...shadow,
    },
    statusTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    statusCaption: { fontFamily: fonts.bold, fontSize: 11, color: colors.muted, letterSpacing: 0.8 },
    statusTitle: { fontFamily: fonts.extrabold, fontSize: 20, color: colors.navy, marginTop: 2 },
    statusBadge: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
    statusBadgeText: { fontFamily: fonts.bold, fontSize: 11 },

    daysRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginTop: 12,
        gap: 8,
        flexWrap: 'wrap',
    },
    daysCount: { fontFamily: fonts.bold, fontSize: 13.5, color: colors.navy },
    daysSub: { fontFamily: fonts.medium, fontSize: 12, color: colors.muted },

    progressTrack: {
        height: 7,
        backgroundColor: '#EEF1F6',
        borderRadius: 999,
        marginTop: 10,
        overflow: 'hidden',
    },
    progressFill: { height: '100%', borderRadius: 999 },
    dateRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 },
    dateText: { fontFamily: fonts.medium, fontSize: 11.5, color: colors.muted },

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

    planCard: {
        backgroundColor: colors.card,
        borderRadius: 20,
        padding: 18,
        marginBottom: 16,
        borderWidth: 1,
        borderColor: '#EEF1F6',
        ...shadow,
    },
    planCardFeatured: { borderColor: colors.orange, borderWidth: 1.5 },
    planCardActive: { borderColor: colors.success, borderWidth: 1.5 },

    ribbon: {
        position: 'absolute',
        top: -10,
        right: 14,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        backgroundColor: colors.orange,
        borderRadius: 999,
        paddingHorizontal: 10,
        paddingVertical: 4,
    },
    ribbonText: { fontFamily: fonts.bold, fontSize: 10, color: '#fff', letterSpacing: 0.4 },

    planName: { fontFamily: fonts.extrabold, fontSize: 18, color: colors.navy },
    planTagline: { fontFamily: fonts.medium, fontSize: 12.5, color: colors.muted, marginTop: 2 },

    priceRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 6, marginTop: 12 },
    price: { fontFamily: fonts.extrabold, fontSize: 28, color: colors.navy },
    cycle: { fontFamily: fonts.medium, fontSize: 13, color: colors.muted, marginBottom: 5 },
    strike: {
        fontFamily: fonts.medium,
        fontSize: 14,
        color: colors.muted,
        textDecorationLine: 'line-through',
        marginBottom: 4,
        marginLeft: 4,
    },

    features: { marginTop: 14, gap: 8 },
    featureRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
    featureText: { flex: 1, fontFamily: fonts.medium, fontSize: 13, color: colors.navy, lineHeight: 18 },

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
    freeFooterText: { fontFamily: fonts.bold, fontSize: 13, color: colors.navy },

    cta: { marginTop: 18, height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
    ctaPrimary: { backgroundColor: colors.orange },
    ctaOutline: { backgroundColor: 'transparent', borderWidth: 1.5, borderColor: colors.navy },
    ctaText: { fontFamily: fonts.bold, fontSize: 14.5 },
    ctaTextPrimary: { color: '#fff' },
    ctaTextOutline: { color: colors.navy },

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
    helpTitle: { fontFamily: fonts.bold, fontSize: 14, color: colors.navy },
    helpSub: { fontFamily: fonts.medium, fontSize: 12, color: colors.muted, marginTop: 2 },
    helpBtn: { backgroundColor: colors.navy, borderRadius: 10, paddingHorizontal: 14, paddingVertical: 8 },
    helpBtnText: { fontFamily: fonts.bold, fontSize: 12.5, color: '#fff' },
});
