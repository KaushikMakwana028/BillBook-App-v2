import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    Animated,
    Easing,
    Modal,
    Platform,
    Pressable,
    RefreshControl,
    ScrollView,
    StyleSheet,
    Text,
    View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import Svg, { Defs, LinearGradient as SvgGradient, Path, Stop } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Header } from '../components/Header';
import { useAuth } from '../context/AuthContext';
import { useAppAlert } from '../context/AlertContext';
import { homeService } from '../services/homeService';
import { colors, fonts } from '../theme';

const PERIODS = ['Today', 'This Week', 'This Month', 'This Year'];

const PERIOD_TO_FILTER = {
    Today: 'day',
    'This Week': 'week',
    'This Month': 'month',
    'This Year': 'year',
};

/* ------------------------------------------------------------------ */
/*  HELPERS                                                            */
/* ------------------------------------------------------------------ */

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTH_NAMES = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December',
];

const pad = (n) => String(n).padStart(2, '0');
const isoDate = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parseISO = (str) => {
    const [y, m, d] = str.split('-').map(Number);
    return new Date(y, m - 1, d);
};
const displayDate = (str) => {
    if (!str) return 'dd/mm/yyyy';
    const [y, m, d] = str.split('-');
    return `${d}/${m}/${y}`;
};

// Indian digit grouping: 1,14,180
const formatINR = (n) => {
    const num = Number(n) || 0;
    const s = String(Math.abs(Math.round(num)));
    const last3 = s.slice(-3);
    const rest = s.slice(0, -3);
    return (rest ? rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',') + ',' : '') + last3;
};
const money = (n) => {
    const num = Number(n) || 0;
    const [i, dec] = Math.abs(num).toFixed(2).split('.');
    const last3 = i.slice(-3);
    const rest = i.slice(0, -3);
    const grouped = rest ? `${rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',')},${last3}` : last3;
    return `${num < 0 ? '-' : ''}Rs. ${grouped}.${dec}`;
};

// 1000 -> 1K, 150000 -> 1.5L
const compact = (n) => {
    if (n >= 100000) return `${+(n / 100000).toFixed(1)}L`;
    if (n >= 1000) return `${+(n / 1000).toFixed(1)}K`;
    return String(Math.round(n));
};

// round up to a "nice" chart maximum (21,500 -> 30,000)
const niceMax = (v) => {
    const safe = Math.max(100, Number(v) || 0);
    const p = Math.pow(10, Math.floor(Math.log10(safe)));
    return Math.ceil(safe / p) * p;
};

const todayLabel = () => {
    const d = new Date();
    return `${DAYS[d.getDay()]} ${d.getDate()} ${MONTH_NAMES[d.getMonth()]}, ${d.getFullYear()}`;
};

// sparkline geometry (null/single-point safe)
const sparkPoints = (rawData, w, h, padPx = 4) => {
    const arr = Array.isArray(rawData) && rawData.length > 0 ? rawData : [0, 0];
    const data = arr.length === 1 ? [arr[0], arr[0]] : arr;
    const max = Math.max(...data);
    const min = Math.min(...data);
    const range = max - min || 1;
    return data.map((v, i) => [
        (i / (data.length - 1)) * w,
        padPx + (1 - (v - min) / range) * (h - padPx * 2),
    ]);
};
const toLine = (pts) =>
    pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' ');

const CHART_H = 170;
const SPARK_H = 56;
const ITEM_COUNT = 10;
const IOS_PICKER_H = 190;

/* ------------------------------------------------------------------ */
/*  SCREEN                                                             */
/* ------------------------------------------------------------------ */

export default function DashboardScreen({ navigation }) {
    const { user, signOut, isPlanExpired, updateUser } = useAuth();
    const { showAlert } = useAppAlert();
    const insets = useSafeAreaInsets();

    const [period, setPeriod] = useState('This Year');
    const [mode, setMode] = useState('weeks'); // 'weeks' | 'months'
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(!user?.isGuest);
    const [refreshing, setRefreshing] = useState(false);
    const [errorMsg, setErrorMsg] = useState('');
    const [sparkW, setSparkW] = useState(0);
    const chartScroll = useRef(null);

    // Custom date range state (draft + applied kept separate)
    const [customModal, setCustomModal] = useState(false);
    const [fromDate, setFromDate] = useState('');
    const [toDate, setToDate] = useState('');
    const [appliedCustom, setAppliedCustom] = useState(null);
    const [iosPicker, setIosPicker] = useState(null); // { which: 'from' | 'to', value: Date }

    const rawName = user?.name || user?.full_name || user?.business_name || 'there';
    const name = rawName ? rawName.charAt(0).toUpperCase() + rawName.slice(1) : 'there';
    const hour = new Date().getHours();
    const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';

    const soon = (title) => Alert.alert(title, 'Coming soon');

    /* ---------- entrance animation ---------- */
    const anims = useRef(Array.from({ length: ITEM_COUNT }, () => new Animated.Value(0))).current;
    useEffect(() => {
        Animated.stagger(
            80,
            anims.map((a) =>
                Animated.timing(a, { toValue: 1, duration: 450, easing: Easing.out(Easing.cubic), useNativeDriver: true })
            )
        ).start();
    }, []);
    const enter = (i) => ({
        opacity: anims[i],
        transform: [{ translateY: anims[i].interpolate({ inputRange: [0, 1], outputRange: [24, 0] }) }],
    });

    /* ---------- count-up numbers ---------- */
    const countAnim = useRef(new Animated.Value(0)).current;
    const [progress, setProgress] = useState(0);
    useEffect(() => {
        const id = countAnim.addListener(({ value }) => setProgress(value));
        return () => countAnim.removeListener(id);
    }, []);
    const runCount = useCallback(() => {
        countAnim.setValue(0);
        Animated.timing(countAnim, {
            toValue: 1,
            duration: 900,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: false,
        }).start();
    }, [countAnim]);

    /* ---------- bar growth animation ---------- */
    const grow = useRef(new Animated.Value(0)).current;
    const runGrow = useCallback(() => {
        grow.setValue(0);
        Animated.timing(grow, {
            toValue: 1,
            duration: 800,
            delay: 150,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: false,
        }).start();
    }, [grow]);

    /* ---------- API fetch ---------- */
    const fetchDashboard = useCallback(
        async (targetPeriod, bypassCache = false, customRange = null) => {
            if (user?.isGuest) {
                runCount();
                runGrow();
                return;
            }

            try {
                const params = {};
                if (targetPeriod === 'Custom' && (customRange?.from || customRange?.to)) {
                    params.filter = 'custom';
                    if (customRange.from) params.from_date = customRange.from;
                    if (customRange.to) params.to_date = customRange.to;
                } else {
                    params.filter = PERIOD_TO_FILTER[targetPeriod] || 'year';
                }

                const res = await homeService.getDashboardData(params, bypassCache);
                if (res?.status && res?.data) {
                    setErrorMsg('');
                    setData(res.data);
                    if (res.data.subscription) {
                        updateUser({ subscription: res.data.subscription });
                    }
                    runCount();
                    runGrow();
                } else {
                    setErrorMsg(res?.message || 'Could not load dashboard metrics.');
                }
            } catch (err) {
                setErrorMsg(
                    err.response?.data?.message || err.message || 'Failed to fetch dashboard data.'
                );
            } finally {
                setLoading(false);
                setRefreshing(false);
            }
        },
        [user?.isGuest, runCount, runGrow, updateUser]
    );

    useEffect(() => {
        if (period === 'Custom' && appliedCustom) {
            fetchDashboard('Custom', false, appliedCustom);
        } else if (period !== 'Custom') {
            fetchDashboard(period, false);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [period]);

    useEffect(() => {
        const unsub = navigation?.addListener?.('focus', () => {
            if (!user?.isGuest && data) {
                fetchDashboard(period, true, appliedCustom);
            }
        });
        return unsub;
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [navigation, user?.isGuest, period, appliedCustom, data]);

    useEffect(() => {
        runGrow();
        if (mode === 'weeks') setTimeout(() => chartScroll.current?.scrollToEnd({ animated: false }), 50);
    }, [mode, runGrow]);

    /* ---------- pull to refresh ---------- */
    const onRefresh = () => {
        if (!user?.isGuest) setRefreshing(true);
        fetchDashboard(period, true, appliedCustom);
    };

    /* ---------- custom modal open / close ---------- */
    const openCustomModal = () => {
        setFromDate(appliedCustom?.from || '');
        setToDate(appliedCustom?.to || '');
        setIosPicker(null);
        setCustomModal(true);
    };

    const closeCustomModal = () => {
        setCustomModal(false);
        setIosPicker(null);
    };

    /* ---------- custom date picker helpers ---------- */
    const openDatePicker = (which) => {
        const current = which === 'from' ? fromDate : toDate;
        const base = current ? parseISO(current) : new Date();

        if (Platform.OS === 'android') {
            // Android: native dialog already returns a finalised value on 'set'
            DateTimePickerAndroid.open({
                value: base,
                mode: 'date',
                onChange: (event, d) => {
                    if (event.type === 'set' && d) {
                        if (which === 'from') setFromDate(isoDate(d));
                        else setToDate(isoDate(d));
                    }
                },
            });
            return;
        }

        // iOS: show inline spinner inside the SAME modal (no second Modal)
        setIosPicker({ which, value: base });
    };

    const confirmIosPicker = () => {
        if (!iosPicker) return;
        const val = isoDate(iosPicker.value);
        if (iosPicker.which === 'from') setFromDate(val);
        else setToDate(val);
        setIosPicker(null);
    };

    const cancelIosPicker = () => setIosPicker(null);

    const applyCustomRange = () => {
        // If the iOS spinner is still open, commit its value first
        let from = fromDate;
        let to = toDate;
        if (Platform.OS === 'ios' && iosPicker) {
            const val = isoDate(iosPicker.value);
            if (iosPicker.which === 'from') from = val;
            else to = val;
        }

        if (!from && !to) {
            Alert.alert('Select range', 'Choose at least a From or To date.');
            return;
        }
        if (from && to && from > to) {
            Alert.alert('Invalid range', '"From" date must be earlier than "To" date.');
            return;
        }
        const range = { from, to };
        setFromDate(from);
        setToDate(to);
        setAppliedCustom(range);
        closeCustomModal();
        setPeriod('Custom');
        fetchDashboard('Custom', true, range);
    };

    /* ---------- derived API values ---------- */
    const targetSales = Number(data?.filtered_total_sales ?? data?.today_total_sales ?? 0) || 0;
    const targetProfit = Number(data?.filtered_total_profit ?? data?.today_total_profit ?? 0) || 0;
    const sales = Math.round(targetSales * progress);
    const profit = Math.round(targetProfit * progress);
    const margin = targetSales ? ((targetProfit / targetSales) * 100).toFixed(1) : '0.0';

    const productCount = Number(data?.product_count ?? 0) || 0;
    const lowStockList = useMemo(
        () => (Array.isArray(data?.low_stock_products) ? data.low_stock_products : []),
        [data]
    );
    const lowStockCount = Number(data?.low_stock_count ?? lowStockList.length) || 0;
    const customerCount = Number(data?.customer_count ?? 0) || 0;
    const purchasesCost = Number(data?.filtered_total_purchase ?? 0) || 0;

    const chart = data?.chart_data || {};
    const weeksSeries = useMemo(() => {
        const labels = Array.isArray(chart.labels) ? chart.labels : [];
        const salesVals = Array.isArray(chart.sales_values) ? chart.sales_values : [];
        const profitVals = Array.isArray(chart.profit_values) ? chart.profit_values : [];
        return labels.map((lbl, i) => {
            const parts = String(lbl).trim().split(' ');
            const month = parts.length > 1 ? parts[1] : String(lbl);
            return {
                label: String(lbl),
                month,
                sales: Number(salesVals[i]) || 0,
                profit: Number(profitVals[i]) || 0,
            };
        });
    }, [chart.labels, chart.sales_values, chart.profit_values]);

    const monthlySeries = useMemo(
        () =>
            Object.values(
                weeksSeries.reduce((acc, w) => {
                    acc[w.month] = acc[w.month] || { label: w.month, sales: 0, profit: 0 };
                    acc[w.month].sales += w.sales;
                    acc[w.month].profit += w.profit;
                    return acc;
                }, {})
            ),
        [weeksSeries]
    );

    const series = mode === 'weeks' ? weeksSeries : monthlySeries;
    const totalSales =
        series.reduce((s, x) => s + x.sales, 0) ||
        Number(chart.total_sales ?? targetSales) ||
        0;
    const totalProfit =
        series.reduce((s, x) => s + x.profit, 0) ||
        Number(chart.total_profit ?? targetProfit) ||
        0;
    const yMax = niceMax(
        series.length > 0 ? Math.max(...series.map((x) => Math.max(x.sales, x.profit))) : 100
    );
    const groupW = mode === 'weeks' ? 46 : 96;
    const barH = (v) => {
        const ratio = yMax > 0 ? v / yMax : 0;
        const targetH = v > 0 ? Math.max(4, ratio * CHART_H) : 2;
        return grow.interpolate({ inputRange: [0, 1], outputRange: [0, targetH] });
    };

    const salesSparkData = useMemo(() => {
        const vals = weeksSeries.map((w) => w.sales);
        return vals.length >= 2 ? vals : [0, targetSales];
    }, [weeksSeries, targetSales]);

    const profitSparkData = useMemo(() => {
        const vals = weeksSeries.map((w) => w.profit);
        return vals.length >= 2 ? vals : [0, targetProfit];
    }, [weeksSeries, targetProfit]);

    const recentInvoices = useMemo(() => {
        const list = Array.isArray(data?.recent_sales) ? data.recent_sales : [];
        return list.slice(0, 5).map((inv, idx) => {
            const rawStatus = String(inv.status || inv.payment_status || 'paid').toLowerCase();
            const statusLabel =
                rawStatus === 'pending' ? 'Pending' : rawStatus === 'cancelled' ? 'Cancelled' : 'Paid';
            return {
                id: String(inv.invoice_number || inv.id || idx),
                saleId: inv.id,
                invoiceNo: String(inv.invoice_number || inv.id || ''),
                name: inv.customer_name || inv.party_name || `Invoice #${inv.invoice_number || inv.id}`,
                customerPhone: String(inv.customer_phone || inv.phone || ''),
                statusLabel,
                amount: Number(inv.total_amount ?? inv.grand_total ?? 0) || 0,
                date: inv.sale_date || inv.date || inv.created_at || '',
                raw: inv,
            };
        });
    }, [data]);

    const lowStock = useMemo(
        () =>
            lowStockList.slice(0, 5).map((p, idx) => ({
                id: String(p.id || idx),
                rawId: p.id,
                name: p.name || p.product_name || 'Product',
                price: Number(p.price ?? p.sale_price ?? 0) || 0,
                qty: Number(p.quantity ?? p.stock ?? 0) || 0,
                raw: p,
            })),
        [lowStockList]
    );

    /* ---------- sparkline ---------- */
    const renderSpark = (sparkData, color, id) => {
        if (!sparkW) return null;
        const line = toLine(sparkPoints(sparkData, sparkW, SPARK_H));
        return (
            <Svg width={sparkW} height={SPARK_H}>
                <Defs>
                    <SvgGradient id={id} x1="0" y1="0" x2="0" y2="1">
                        <Stop offset="0" stopColor={color} stopOpacity="0.3" />
                        <Stop offset="1" stopColor={color} stopOpacity="0" />
                    </SvgGradient>
                </Defs>
                <Path d={`${line} L${sparkW} ${SPARK_H} L0 ${SPARK_H} Z`} fill={`url(#${id})`} />
                <Path d={line} stroke={color} strokeWidth={2.5} fill="none" strokeLinecap="round" strokeLinejoin="round" />
            </Svg>
        );
    };

    /* ---------- business summary ---------- */
    const profileUser = data?.user || user || {};
    const firmName = profileUser.business_name || profileUser.firm || 'BillBook Store';
    const ownerName = user?.isGuest
        ? 'Guest'
        : profileUser.name || profileUser.full_name || name;
    const mobileVal = profileUser.mobile || profileUser.phone || user?.mobile;
    const business = [
        ['Firm', firmName],
        ['Owner', ownerName],
        ['Mobile', mobileVal ? `+91 ${mobileVal}` : '—'],
    ];

    const promptBuyPlan = () => {
        showAlert({
            type: 'warning',
            icon: 'lock-closed',
            title: 'Plan Expired',
            message: 'Your plan has expired. Please buy a plan to unlock all features.',
            buttons: [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Buy Plan', style: 'primary', onPress: () => navigation.navigate('Subscriptions') },
            ],
        });
    };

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

    const guardedNavigate = (screen, params) => {
        if (isPlanExpired && screen !== 'Subscriptions') {
            promptBuyPlan();
            return;
        }
        navigation.navigate(screen, params);
    };

    const SHORTCUTS = [
        { label: 'New Sale', icon: 'receipt-outline', color: colors.blue, onPress: () => guardedNavigate('CreateSale') },
        { label: 'Add Product', icon: 'add-circle-outline', color: colors.success, onPress: () => guardedNavigate('Products') },
        { label: 'Add Party', icon: 'person-add-outline', color: colors.orange, onPress: () => guardedNavigate('Customers') },
        { label: 'Templates', icon: 'document-text-outline', color: colors.danger, onPress: () => guardedNavigate('InvoiceTemplates') },
    ];

    const periodLabelText =
        period === 'Custom' && appliedCustom
            ? `${appliedCustom.from || 'Start'} to ${appliedCustom.to || 'Today'}`
            : period;

    // which field is highlighted while the iOS spinner is open
    const activeField = Platform.OS === 'ios' ? iosPicker?.which : null;

    return (
        <View style={{ flex: 1, backgroundColor: colors.bg }}>
            <ScrollView
                showsVerticalScrollIndicator={false}
                contentContainerStyle={{ paddingBottom: 30 }}
                refreshControl={
                    <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.orange} colors={[colors.orange]} />
                }
            >
                <Header
                    avatar={name.charAt(0)}
                    subtitle={`${greeting},`}
                    title={name}
                    actions={
                        isPlanExpired
                            ? [{ icon: 'log-out-outline', onPress: confirmLogout }]
                            : undefined
                    }
                />

                {isPlanExpired ? (
                    <View style={styles.expiredWrap}>
                        <View style={styles.expiredBanner}>
                            <View style={styles.expiredIconBox}>
                                <Ionicons name="lock-closed" size={20} color="#fff" />
                            </View>
                            <View style={{ flex: 1 }}>
                                <Text style={styles.expiredTitle}>Plan Expired</Text>
                                <Text style={styles.expiredSub}>
                                    Buy a plan to unlock invoices, customers, products & billing.
                                </Text>
                            </View>
                            <Pressable
                                onPress={() => navigation.navigate('Subscriptions')}
                                style={({ pressed }) => [styles.expiredBtn, pressed && { opacity: 0.9 }]}
                            >
                                <Text style={styles.expiredBtnText}>Buy Plan</Text>
                            </Pressable>
                        </View>
                    </View>
                ) : null}

                {/* ---------- Date, summary line, period filter ---------- */}
                <Animated.View style={[styles.intro, enter(0)]}>
                    <View style={styles.dateRow}>
                        <Ionicons name="sunny-outline" size={14} color={colors.orange} />
                        <Text style={styles.date}>{todayLabel()}</Text>
                        {loading && !data ? <ActivityIndicator size="small" color={colors.orange} style={{ marginLeft: 6 }} /> : null}
                    </View>
                </Animated.View>

                <Animated.View style={enter(0)}>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
                        {PERIODS.map((p) => {
                            const active = p === period;
                            return (
                                <Pressable
                                    key={p}
                                    onPress={() => {
                                        setAppliedCustom(null);
                                        setPeriod(p);
                                    }}
                                    style={[styles.chip, active && styles.chipActive]}
                                >
                                    <Text style={[styles.chipText, active && styles.chipTextActive]}>{p}</Text>
                                </Pressable>
                            );
                        })}
                        <Pressable
                            onPress={openCustomModal}
                            style={[styles.chip, period === 'Custom' && styles.chipActive]}
                        >
                            <Ionicons
                                name="calendar-outline"
                                size={14}
                                color={period === 'Custom' ? '#fff' : colors.slate}
                            />
                            <Text style={[styles.chipText, { marginLeft: 6 }, period === 'Custom' && styles.chipTextActive]}>
                                Custom
                            </Text>
                        </Pressable>
                    </ScrollView>
                </Animated.View>

                {errorMsg ? (
                    <View style={styles.errorWrap}>
                        <View style={styles.errorBox}>
                            <Ionicons name="alert-circle-outline" size={16} color={colors.danger} />
                            <Text style={styles.errorText} numberOfLines={2}>{errorMsg}</Text>
                            <Pressable onPress={() => fetchDashboard(period, true, appliedCustom)} hitSlop={8}>
                                <Text style={styles.retryText}>Retry</Text>
                            </Pressable>
                        </View>
                    </View>
                ) : null}

                {/* ---------- Sales hero card ---------- */}
                <Animated.View style={[styles.cardWrap, enter(1)]}>
                    <LinearGradient
                        colors={colors.gradientNavy}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 1 }}
                        style={styles.hero}
                    >
                        <View style={styles.heroCircle} />
                        <View style={styles.cardTop}>
                            <View style={[styles.cardIcon, { backgroundColor: 'rgba(255,255,255,0.18)' }]}>
                                <Text style={styles.rupee}>₹</Text>
                            </View>
                            <Text style={styles.heroLabel}>{periodLabelText} Sales</Text>
                        </View>
                        <Text style={styles.heroValue}>{money(sales)}</Text>
                        <View style={styles.metaRow}>
                            <Ionicons name="trending-up" size={13} color="#fff" />
                            <Text style={styles.heroMetaBold}> Period</Text>
                            <Text style={styles.heroMeta}>  Filtered total revenue</Text>
                        </View>
                        <View style={{ marginTop: 14 }} onLayout={(e) => setSparkW(e.nativeEvent.layout.width)}>
                            {renderSpark(salesSparkData, '#FFFFFF', 'sparkSales')}
                        </View>
                    </LinearGradient>
                </Animated.View>

                {/* ---------- Profit card ---------- */}
                <Animated.View style={[styles.cardWrap, enter(2)]}>
                    <View style={styles.card}>
                        <View style={styles.cardTop}>
                            <View style={[styles.cardIcon, { backgroundColor: colors.success + '1A' }]}>
                                <Ionicons name="stats-chart" size={16} color={colors.success} />
                            </View>
                            <Text style={styles.cardLabel}>{periodLabelText} Net Profit</Text>
                        </View>
                        <Text style={[styles.bigValue, { color: colors.success }]}>{money(profit)}</Text>
                        <View style={styles.metaRow}>
                            <Ionicons name="checkmark-circle-outline" size={14} color={colors.success} />
                            <Text style={[styles.metaBold, { color: colors.success }]}> Margin {margin}%</Text>
                            <Text style={styles.meta}>  Filtered net margin</Text>
                        </View>
                        <View style={{ marginTop: 14 }}>{renderSpark(profitSparkData, colors.success, 'sparkProfit')}</View>
                    </View>
                </Animated.View>

                {/* ---------- Catalog + Customers ---------- */}
                <View style={styles.twoCol}>
                    <Animated.View style={[{ flex: 1 }, enter(3)]}>
                        <View style={styles.card}>
                            <View style={styles.cardTop}>
                                <View style={[styles.cardIcon, { backgroundColor: colors.blue + '1A' }]}>
                                    <Ionicons name="cube-outline" size={16} color={colors.blue} />
                                </View>
                                <Text style={[styles.cardLabel, { flex: 1 }]} numberOfLines={1}>
                                    Catalog Products
                                </Text>
                            </View>
                            <Text style={styles.bigValue}>{formatINR(productCount)}</Text>
                            <Text style={styles.meta}>
                                <Text style={[styles.metaBold, { color: colors.blue }]}>Active</Text> Sellable inventory
                            </Text>
                            <View style={styles.divider} />
                            <Text style={styles.meta}>Low stock</Text>
                            <Text style={[styles.smallValue, { color: colors.danger }]}>{lowStockCount} items</Text>
                        </View>
                    </Animated.View>

                    <Animated.View style={[{ flex: 1 }, enter(4)]}>
                        <View style={styles.card}>
                            <View style={styles.cardTop}>
                                <View style={[styles.cardIcon, { backgroundColor: colors.blue + '1A' }]}>
                                    <Ionicons name="people-outline" size={16} color={colors.blue} />
                                </View>
                                <Text style={[styles.cardLabel, { flex: 1 }]} numberOfLines={1}>
                                    Total Customers
                                </Text>
                            </View>
                            <Text style={styles.bigValue}>{formatINR(customerCount)}</Text>
                            <Text style={styles.meta}>
                                <Text style={[styles.metaBold, { color: colors.orange }]}>Parties</Text> Registered clients
                            </Text>
                            <View style={styles.divider} />
                            <Text style={styles.meta}>Purchases cost</Text>
                            <Text style={styles.smallValue}>{money(purchasesCost)}</Text>
                        </View>
                    </Animated.View>
                </View>

                {/* ---------- Sales & Profit Trend ---------- */}
                <Animated.View style={[styles.cardWrap, enter(5)]}>
                    <View style={styles.card}>
                        <View style={styles.trendHead}>
                            <View style={{ flex: 1 }}>
                                <Text style={styles.sectionTitle}>Sales & Profit Trend</Text>
                                <Text style={styles.meta}>
                                    Total Sales: {money(totalSales)}
                                </Text>
                                <Text style={styles.meta}>Total Profit: {money(totalProfit)}</Text>
                            </View>
                            <View style={styles.toggle}>
                                {['weeks', 'months'].map((k) => (
                                    <Pressable
                                        key={k}
                                        onPress={() => setMode(k)}
                                        style={[styles.toggleBtn, mode === k && styles.toggleActive]}
                                    >
                                        <Text style={[styles.toggleText, mode === k && styles.toggleTextActive]}>
                                            {k === 'weeks' ? 'Weeks' : 'Months'}
                                        </Text>
                                    </Pressable>
                                ))}
                            </View>
                        </View>

                        <View style={styles.legend}>
                            <View style={[styles.legendDot, { backgroundColor: colors.blue }]} />
                            <Text style={styles.legendText}>Sales</Text>
                            <View style={[styles.legendDot, { backgroundColor: colors.success, marginLeft: 14 }]} />
                            <Text style={styles.legendText}>Profit</Text>
                        </View>

                        {series.length > 0 ? (
                            <View style={{ flexDirection: 'row', marginTop: 8 }}>
                                {/* Y axis labels */}
                                <View style={{ width: 38, height: CHART_H }}>
                                    {[yMax, yMax / 2, 0].map((v, i) => (
                                        <Text key={i} style={[styles.yLabel, { top: (i * CHART_H) / 2 - 7 }]}>
                                            {compact(v)}
                                        </Text>
                                    ))}
                                </View>

                                <View style={{ flex: 1 }}>
                                    {/* grid lines */}
                                    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { height: CHART_H }]}>
                                        {[0, 1, 2].map((i) => (
                                            <View key={i} style={[styles.gridLine, { top: (i * CHART_H) / 2 }]} />
                                        ))}
                                    </View>

                                    {/* bars */}
                                    <ScrollView ref={chartScroll} horizontal showsHorizontalScrollIndicator={false}>
                                        {series.map((s, idx) => (
                                            <View key={`${s.label}-${idx}`} style={{ width: groupW }}>
                                                <View style={styles.barGroup}>
                                                    <Animated.View style={[styles.bar, { backgroundColor: colors.blue, height: barH(s.sales) }]} />
                                                    <Animated.View style={[styles.bar, { backgroundColor: colors.success, height: barH(s.profit) }]} />
                                                </View>
                                                <Text style={styles.xLabel} numberOfLines={1}>{s.label}</Text>
                                            </View>
                                        ))}
                                    </ScrollView>
                                </View>
                            </View>
                        ) : (
                            <View style={styles.emptyChart}>
                                <Ionicons name="bar-chart-outline" size={24} color={colors.muted} />
                                <Text style={[styles.meta, { marginTop: 6 }]}>No chart data for this period</Text>
                            </View>
                        )}

                        <View style={styles.trendFoot}>
                            <Text style={styles.footText}>Real-time data synced from database</Text>
                            <Text style={styles.footTextDark}>Auto-calculated</Text>
                        </View>
                    </View>
                </Animated.View>

                {/* ---------- Recent Invoices ---------- */}
                <Animated.View style={[styles.cardWrap, enter(6)]}>
                    <View style={styles.card}>
                        <View style={styles.headRow}>
                            <View style={{ flex: 1 }}>
                                <Text style={styles.sectionTitle}>Recent Invoices</Text>
                                <Text style={styles.meta}>Latest 5 store transactions</Text>
                            </View>
                            <Pressable style={styles.iconBtn} onPress={() => guardedNavigate('Invoices')}>
                                <Ionicons name="arrow-up-outline" size={16} color={colors.slate} style={{ transform: [{ rotate: '45deg' }] }} />
                            </Pressable>
                        </View>

                        {recentInvoices.length === 0 ? (
                            <Text style={[styles.meta, { paddingVertical: 14, textAlign: 'center' }]}>
                                No recent invoices found.
                            </Text>
                        ) : (
                            recentInvoices.map((inv, i) => (
                                <Pressable
                                    key={inv.id}
                                    onPress={() =>
                                        guardedNavigate('InvoiceDetail', {
                                            invoice: {
                                                id: inv.saleId || inv.id,
                                                no: inv.invoiceNo,
                                                date: inv.date,
                                                customer: inv.name,
                                                phone: inv.customerPhone,
                                                status: inv.statusLabel,
                                                amount: inv.amount,
                                                items: [],
                                                raw: inv.raw,
                                            },
                                        })
                                    }
                                    style={({ pressed }) => [
                                        styles.invRow,
                                        i > 0 && styles.invRowBorder,
                                        pressed && { opacity: 0.7 },
                                    ]}
                                >
                                    <View style={{ flex: 1, paddingRight: 8 }}>
                                        <Text style={styles.invName} numberOfLines={1}>{inv.name}</Text>
                                        <Text style={styles.invId} numberOfLines={1}>{inv.id}</Text>
                                    </View>
                                    <View style={{ alignItems: 'flex-end' }}>
                                        <View style={styles.amountPill}>
                                            <Text style={styles.amountText}>{money(inv.amount)}</Text>
                                        </View>
                                        <Text style={styles.invDate}>{inv.date}</Text>
                                    </View>
                                </Pressable>
                            ))
                        )}

                        <Pressable
                            onPress={() => guardedNavigate('Invoices')}
                            style={({ pressed }) => [styles.darkBtn, pressed && styles.pressed]}
                        >
                            <Text style={styles.darkBtnText}>View All Invoices & Records</Text>
                        </Pressable>
                    </View>
                </Animated.View>

                {/* ---------- Quick Shortcuts ---------- */}
                <Animated.View style={[styles.cardWrap, enter(7)]}>
                    <View style={styles.card}>
                        <View style={styles.headRow}>
                            <View style={{ flex: 1 }}>
                                <Text style={styles.sectionTitle}>Quick Shortcuts</Text>
                                <Text style={styles.meta}>Common operations</Text>
                            </View>
                            <Ionicons name="flash-outline" size={20} color={colors.orange} />
                        </View>

                        <View style={styles.grid}>
                            {SHORTCUTS.map((s) => (
                                <Pressable
                                    key={s.label}
                                    onPress={s.onPress}
                                    style={({ pressed }) => [styles.shortcut, pressed && styles.pressed]}
                                >
                                    <Ionicons name={s.icon} size={24} color={s.color} />
                                    <Text style={styles.shortcutText}>{s.label}</Text>
                                </Pressable>
                            ))}
                        </View>
                    </View>
                </Animated.View>

                {/* ---------- Low Stock Watchlist ---------- */}
                <Animated.View style={[styles.cardWrap, enter(8)]}>
                    <View style={styles.card}>
                        <View style={styles.headRow}>
                            <View style={{ flex: 1 }}>
                                <Text style={styles.sectionTitle}>Low Stock Watchlist</Text>
                                <Text style={styles.meta}>Products with 5 or fewer items</Text>
                            </View>
                            <View style={styles.criticalPill}>
                                <Text style={styles.criticalText}>{lowStockCount} Critical</Text>
                            </View>
                        </View>

                        {lowStock.length === 0 ? (
                            <Text style={[styles.meta, { paddingVertical: 12, textAlign: 'center' }]}>
                                All products are well stocked.
                            </Text>
                        ) : (
                            lowStock.map((p, i) => (
                                <Pressable
                                    key={p.id}
                                    onPress={() =>
                                        guardedNavigate('Products', {
                                            editProductId: p.rawId || p.id,
                                            initialProduct: p.raw,
                                        })
                                    }
                                    style={({ pressed }) => [
                                        styles.invRow,
                                        i > 0 && styles.invRowBorder,
                                        pressed && { opacity: 0.7 },
                                    ]}
                                >
                                    <View style={{ flex: 1 }}>
                                        <Text style={styles.invName}>{p.name}</Text>
                                        <Text style={styles.invId}>{money(p.price)}</Text>
                                    </View>
                                    <View style={styles.qtyPill}>
                                        <Text style={styles.qtyText}>Qty: {p.qty}</Text>
                                    </View>
                                </Pressable>
                            ))
                        )}
                    </View>
                </Animated.View>

                {/* ---------- Business Summary ---------- */}
                <Animated.View style={[styles.cardWrap, enter(9)]}>
                    <View style={styles.card}>
                        <View style={styles.headRow}>
                            <View style={{ flex: 1 }}>
                                <Text style={styles.sectionTitle}>Business Summary</Text>
                                <Text style={styles.meta}>Connected profile</Text>
                            </View>
                            <Pressable style={styles.iconBtn} onPress={() => guardedNavigate('More')}>
                                <Ionicons name="create-outline" size={16} color={colors.slate} />
                            </Pressable>
                        </View>

                        <View style={styles.summaryBox}>
                            {business.map(([k, v]) => (
                                <View key={k} style={styles.summaryRow}>
                                    <Text style={styles.summaryKey}>{k}:</Text>
                                    <Text style={styles.summaryVal} numberOfLines={1}>{v}</Text>
                                </View>
                            ))}
                        </View>

                        <Pressable
                            onPress={() => guardedNavigate('More')}
                            style={({ pressed }) => [styles.darkBtn, pressed && styles.pressed]}
                        >
                            <Text style={styles.darkBtnText}>Manage Store Settings</Text>
                        </Pressable>
                    </View>
                </Animated.View>

                <Text style={styles.copyright}>
                    © {new Date().getFullYear()} <Text style={{ fontFamily: fonts.bold }}>BillBook</Text>. All rights reserved.
                    {'\n'}Powered by {firmName}.
                </Text>
            </ScrollView>

            {/* ---------- Custom Date Range Modal (single modal, iOS picker is inline) ---------- */}
            <Modal
                visible={customModal}
                transparent
                animationType="slide"
                onRequestClose={closeCustomModal}
            >
                <View style={styles.modalRoot}>
                    <Pressable
                        style={StyleSheet.absoluteFill}
                        onPress={closeCustomModal}
                    />
                    <View
                        style={[styles.modalSheet, { paddingBottom: Math.max(insets.bottom, 18) }]}
                    >
                        <View style={styles.modalHead}>
                            <Text style={styles.modalTitle}>Custom Date Range</Text>
                            <Pressable onPress={closeCustomModal} hitSlop={12}>
                                <Ionicons name="close" size={22} color={colors.navy} />
                            </Pressable>
                        </View>

                        <View style={styles.modalDateRow}>
                            <Pressable
                                style={[
                                    styles.modalDateField,
                                    activeField === 'from' && styles.modalDateFieldActive,
                                ]}
                                onPress={() => openDatePicker('from')}
                                android_ripple={{ color: '#E6ECF4' }}
                            >
                                <View style={{ flex: 1 }} pointerEvents="none">
                                    <Text style={styles.modalDateLabel}>FROM</Text>
                                    <Text style={[styles.modalDateVal, !fromDate && { color: colors.muted }]}>
                                        {displayDate(fromDate)}
                                    </Text>
                                </View>
                                <Ionicons
                                    name="calendar-outline"
                                    size={18}
                                    color={activeField === 'from' ? colors.orange : colors.slate}
                                />
                            </Pressable>

                            <Pressable
                                style={[
                                    styles.modalDateField,
                                    activeField === 'to' && styles.modalDateFieldActive,
                                ]}
                                onPress={() => openDatePicker('to')}
                                android_ripple={{ color: '#E6ECF4' }}
                            >
                                <View style={{ flex: 1 }} pointerEvents="none">
                                    <Text style={styles.modalDateLabel}>TO</Text>
                                    <Text style={[styles.modalDateVal, !toDate && { color: colors.muted }]}>
                                        {displayDate(toDate)}
                                    </Text>
                                </View>
                                <Ionicons
                                    name="calendar-outline"
                                    size={18}
                                    color={activeField === 'to' ? colors.orange : colors.slate}
                                />
                            </Pressable>
                        </View>

                        {/* iOS inline spinner: normal layout flow, fixed height, no overlap */}
                        {Platform.OS === 'ios' && iosPicker?.value ? (
                            <View style={styles.inlinePicker}>
                                <View style={styles.pickerHead}>
                                    <Pressable onPress={cancelIosPicker} hitSlop={12}>
                                        <Text style={styles.pickerCancel}>Cancel</Text>
                                    </Pressable>
                                    <Text style={styles.pickerTitle}>
                                        {iosPicker.which === 'from' ? 'From date' : 'To date'}
                                    </Text>
                                    <Pressable onPress={confirmIosPicker} hitSlop={12}>
                                        <Text style={styles.pickerDone}>Done</Text>
                                    </Pressable>
                                </View>
                                <View style={styles.pickerBody}>
                                    <DateTimePicker
                                        value={iosPicker.value}
                                        mode="date"
                                        display="spinner"
                                        themeVariant="light"
                                        textColor={colors.navy}
                                        onChange={(event, d) => {
                                            if (d) setIosPicker((p) => (p ? { ...p, value: d } : p));
                                        }}
                                        style={styles.iosPickerView}
                                    />
                                </View>
                            </View>
                        ) : null}

                        <Pressable onPress={applyCustomRange} style={{ marginTop: 16 }}>
                            <LinearGradient
                                colors={colors.gradientOrange}
                                start={{ x: 0, y: 0 }}
                                end={{ x: 1, y: 1 }}
                                style={styles.modalApplyBtn}
                            >
                                <Text style={styles.modalApplyText}>Apply Range</Text>
                            </LinearGradient>
                        </Pressable>
                    </View>
                </View>
            </Modal>
        </View>
    );
}

/* ------------------------------------------------------------------ */
/*  STYLES                                                             */
/* ------------------------------------------------------------------ */

const shadow = {
    shadowColor: colors.navy,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.07,
    shadowRadius: 12,
    elevation: 3,
};

const styles = StyleSheet.create({
    pressed: { opacity: 0.9, transform: [{ scale: 0.98 }] },

    /* intro + chips */
    intro: { paddingHorizontal: 20, marginTop: 18 },
    dateRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    date: { fontSize: 13, fontFamily: fonts.semibold, color: colors.muted },
    metricsFor: { fontSize: 13, fontFamily: fonts.medium, color: colors.muted, marginTop: 6, lineHeight: 19 },
    chips: { paddingHorizontal: 20, paddingVertical: 14, gap: 8 },
    chip: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 14,
        height: 36,
        borderRadius: 18,
        backgroundColor: '#fff',
        borderWidth: 1,
        borderColor: colors.border,
    },
    chipActive: { backgroundColor: colors.navy, borderColor: colors.navy },
    chipText: { fontSize: 13, fontFamily: fonts.semibold, color: colors.slate },
    chipTextActive: { color: '#fff', fontFamily: fonts.bold },

    errorWrap: { paddingHorizontal: 20, marginBottom: 12 },
    errorBox: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        backgroundColor: '#FDECEC',
        borderRadius: 14,
        paddingHorizontal: 12,
        paddingVertical: 10,
        borderWidth: 1,
        borderColor: '#F6C9CB',
    },
    errorText: { flex: 1, fontSize: 12.5, fontFamily: fonts.medium, color: colors.danger },
    retryText: { fontSize: 12.5, fontFamily: fonts.bold, color: colors.navy },

    /* cards */
    cardWrap: { paddingHorizontal: 20, marginBottom: 14 },
    twoCol: { flexDirection: 'row', paddingHorizontal: 20, gap: 12, marginBottom: 14 },
    card: { backgroundColor: '#fff', borderRadius: 22, padding: 16, borderWidth: 1, borderColor: '#EEF1F6', ...shadow },
    cardTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    cardIcon: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
    cardLabel: { fontSize: 13, fontFamily: fonts.semibold, color: colors.slate },
    bigValue: { fontSize: 26, fontFamily: fonts.extrabold, color: colors.navy, marginTop: 10, marginBottom: 4 },
    smallValue: { fontSize: 14, fontFamily: fonts.extrabold, color: colors.navy, marginTop: 2 },
    metaRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap' },
    meta: { fontSize: 12, fontFamily: fonts.medium, color: colors.muted },
    metaBold: { fontSize: 12, fontFamily: fonts.bold },
    divider: { height: 1, backgroundColor: colors.border, marginVertical: 10 },

    /* hero */
    hero: { borderRadius: 24, padding: 18, overflow: 'hidden', ...shadow, shadowColor: colors.blue, shadowOpacity: 0.3 },
    heroCircle: {
        position: 'absolute',
        top: -60,
        right: -40,
        width: 190,
        height: 190,
        borderRadius: 95,
        backgroundColor: colors.orange,
        opacity: 0.2,
    },
    rupee: { color: '#fff', fontSize: 16, fontFamily: fonts.extrabold },
    heroLabel: { color: 'rgba(255,255,255,0.9)', fontSize: 13, fontFamily: fonts.semibold },
    heroValue: { color: '#fff', fontSize: 32, fontFamily: fonts.extrabold, marginTop: 10, marginBottom: 6 },
    heroMeta: { color: 'rgba(255,255,255,0.8)', fontSize: 12, fontFamily: fonts.medium },
    heroMetaBold: { color: '#fff', fontSize: 12, fontFamily: fonts.bold },

    /* section header inside cards */
    headRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 6 },
    sectionTitle: { fontSize: 17, fontFamily: fonts.extrabold, color: colors.navy, marginBottom: 2 },
    iconBtn: {
        width: 34,
        height: 34,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: colors.border,
        alignItems: 'center',
        justifyContent: 'center',
    },

    /* trend chart */
    trendHead: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
    toggle: { flexDirection: 'row', backgroundColor: '#F1F3F8', borderRadius: 12, padding: 3 },
    toggleBtn: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 9 },
    toggleActive: { backgroundColor: '#fff', ...shadow, elevation: 1, shadowOpacity: 0.1 },
    toggleText: { fontSize: 12, fontFamily: fonts.semibold, color: colors.muted },
    toggleTextActive: { color: colors.navy, fontFamily: fonts.bold },
    legend: { flexDirection: 'row', alignItems: 'center', marginTop: 12 },
    legendDot: { width: 9, height: 9, borderRadius: 5, marginRight: 6 },
    legendText: { fontSize: 12, fontFamily: fonts.semibold, color: colors.slate },
    yLabel: { position: 'absolute', left: 0, fontSize: 10, fontFamily: fonts.medium, color: colors.muted },
    gridLine: { position: 'absolute', left: 0, right: 0, height: 1, backgroundColor: '#E8ECF2' },
    barGroup: {
        height: CHART_H,
        flexDirection: 'row',
        alignItems: 'flex-end',
        justifyContent: 'center',
        gap: 3,
    },
    bar: { width: 11, borderTopLeftRadius: 4, borderTopRightRadius: 4 },
    xLabel: { fontSize: 10, fontFamily: fonts.medium, color: colors.muted, textAlign: 'center', marginTop: 8 },
    emptyChart: { height: 120, alignItems: 'center', justifyContent: 'center' },
    trendFoot: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        borderTopWidth: 1,
        borderTopColor: colors.border,
        marginTop: 14,
        paddingTop: 12,
    },
    footText: { fontSize: 11, fontFamily: fonts.medium, color: colors.muted },
    footTextDark: { fontSize: 11, fontFamily: fonts.bold, color: colors.navy },

    /* lists */
    invRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12 },
    invRowBorder: { borderTopWidth: 1, borderTopColor: '#EEF1F6' },
    invName: { fontSize: 15, fontFamily: fonts.bold, color: colors.navy },
    invId: { fontSize: 12, fontFamily: fonts.medium, color: colors.muted, marginTop: 2 },
    invDate: { fontSize: 11, fontFamily: fonts.medium, color: colors.muted, marginTop: 4 },
    amountPill: { backgroundColor: colors.success + '1A', paddingHorizontal: 9, paddingVertical: 3, borderRadius: 8 },
    amountText: { fontSize: 12, fontFamily: fonts.bold, color: colors.success },

    darkBtn: {
        height: 46,
        borderRadius: 14,
        backgroundColor: colors.navy,
        alignItems: 'center',
        justifyContent: 'center',
        marginTop: 8,
    },
    darkBtnText: { color: '#fff', fontSize: 14, fontFamily: fonts.bold },

    /* shortcuts */
    grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 8 },
    shortcut: {
        width: '48.2%',
        height: 76,
        borderRadius: 16,
        borderWidth: 1,
        borderColor: '#E8ECF2',
        backgroundColor: '#FAFBFD',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
    },
    shortcutText: { fontSize: 13, fontFamily: fonts.semibold, color: colors.navy },

    /* low stock */
    criticalPill: { backgroundColor: colors.danger + '1A', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8 },
    criticalText: { fontSize: 11, fontFamily: fonts.bold, color: colors.danger },
    qtyPill: { backgroundColor: colors.danger + '1A', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8 },
    qtyText: { fontSize: 12, fontFamily: fonts.bold, color: colors.danger },

    /* business summary */
    summaryBox: {
        backgroundColor: '#FAFBFD',
        borderWidth: 1,
        borderColor: '#E8ECF2',
        borderRadius: 14,
        padding: 14,
        gap: 8,
        marginBottom: 6,
    },
    summaryRow: { flexDirection: 'row', justifyContent: 'space-between' },
    summaryKey: { fontSize: 13, fontFamily: fonts.medium, color: colors.muted },
    summaryVal: { fontSize: 13, fontFamily: fonts.bold, color: colors.navy, maxWidth: '70%' },

    copyright: {
        textAlign: 'center',
        fontSize: 12,
        fontFamily: fonts.medium,
        color: colors.muted,
        lineHeight: 18,
        marginTop: 6,
        paddingHorizontal: 20,
    },

    /* custom date range modal */
    modalRoot: {
        position: 'absolute',
        top: 0,
        bottom: 0,
        left: 0,
        right: 0,
        justifyContent: 'flex-end',
        backgroundColor: 'rgba(11,46,89,0.35)',
    },
    modalSheet: {
        backgroundColor: '#fff',
        borderTopLeftRadius: 24,
        borderTopRightRadius: 24,
        paddingHorizontal: 18,
        paddingTop: 18,
    },
    modalHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 },
    modalTitle: { fontSize: 16, fontFamily: fonts.bold, color: colors.navy },
    modalDateRow: { flexDirection: 'row', gap: 10 },
    modalDateField: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#F3F5F9',
        borderRadius: 14,
        paddingHorizontal: 12,
        paddingVertical: 10,
        borderWidth: 1.5,
        borderColor: 'transparent',
    },
    modalDateFieldActive: {
        borderColor: colors.orange,
        backgroundColor: '#FFF7F0',
    },
    modalDateLabel: { fontFamily: fonts.bold, fontSize: 10, letterSpacing: 0.8, color: colors.muted },
    modalDateVal: { fontFamily: fonts.semibold, fontSize: 14, color: colors.text, marginTop: 2 },
    modalApplyBtn: { height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
    modalApplyText: { fontFamily: fonts.bold, fontSize: 15, color: '#fff' },

    /* iOS inline picker (inside the same modal) */
    inlinePicker: {
        marginTop: 14,
        backgroundColor: '#F8F9FC',
        borderRadius: 16,
        borderWidth: 1,
        borderColor: '#E8ECF2',
        overflow: 'hidden',
    },
    pickerHead: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 16,
        paddingVertical: 12,
        borderBottomWidth: 1,
        borderBottomColor: '#EEF1F6',
        backgroundColor: '#fff',
    },
    pickerTitle: { fontFamily: fonts.bold, fontSize: 15, color: colors.navy },
    pickerCancel: { fontFamily: fonts.semibold, fontSize: 15, color: colors.muted },
    pickerDone: { fontFamily: fonts.bold, fontSize: 15, color: colors.orange },
    pickerBody: {
        height: IOS_PICKER_H,
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
    },
    iosPickerView: {
        width: '100%',
        height: IOS_PICKER_H,
    },
    expiredWrap: { paddingHorizontal: 16, marginTop: 14 },
    expiredBanner: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        backgroundColor: '#FEF2F2',
        borderWidth: 1,
        borderColor: '#FECACA',
        borderRadius: 18,
        padding: 14,
    },
    expiredIconBox: {
        width: 38,
        height: 38,
        borderRadius: 12,
        backgroundColor: colors.danger,
        alignItems: 'center',
        justifyContent: 'center',
    },
    expiredTitle: { fontFamily: fonts.extrabold, fontSize: 14.5, color: colors.danger },
    expiredSub: { fontFamily: fonts.medium, fontSize: 12, color: colors.navy, marginTop: 2, lineHeight: 16 },
    expiredBtn: {
        backgroundColor: colors.orange,
        paddingHorizontal: 14,
        paddingVertical: 9,
        borderRadius: 10,
    },
    expiredBtnText: { fontFamily: fonts.bold, fontSize: 12.5, color: '#fff' },
});