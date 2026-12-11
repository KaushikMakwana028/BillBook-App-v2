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
    Share,
    StyleSheet,
    Text,
    TextInput,
    View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';

import { Header } from '../components/Header';
import { PaginationBar } from '../components/PaginationBar';
import { useAuth } from '../context/AuthContext';
import { salesService } from '../services/salesService';
import { useDebouncedValue } from '../utils/useDebouncedValue';
import { dispatchInvoiceWhatsApp } from '../utils/whatsappDispatch';
import { colors, fonts } from '../theme';

/* ----------------------------- helpers ----------------------------- */

const pad = (n, l = 2) => String(n).padStart(l, '0');
const isoDate = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const compactDate = (d) => isoDate(d).replace(/-/g, '');
const parseISO = (str) => {
    const [y, m, d] = str.split('-').map(Number);
    return new Date(y, m - 1, d);
};
const displayDate = (str) => {
    const [y, m, d] = str.split('-');
    return `${d}/${m}/${y}`;
};

const money = (n) => {
    const [i, d] = Number(n || 0).toFixed(2).split('.');
    const last3 = i.slice(-3);
    const rest = i.slice(0, -3);
    const grouped = rest ? `${rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',')},${last3}` : last3;
    return `Rs. ${grouped}.${d}`;
};

function statusStyle(status) {
    switch (status) {
        case 'Pending':
            return { bg: '#FFF4E5', fg: colors.orangeDark };
        case 'Cancelled':
            return { bg: '#FDECEC', fg: colors.danger };
        default:
            return { bg: '#E7F7EE', fg: colors.success };
    }
}

const normalizeSale = (sale) => {
    const rawStatus = String(sale.status || sale.payment_status || 'paid').toLowerCase();
    const statusLabel =
        rawStatus === 'pending' ? 'Pending' : rawStatus === 'cancelled' ? 'Cancelled' : 'Paid';
    const items = Array.isArray(sale.items)
        ? sale.items.map((it) => {
              const qty = Number(it.quantity ?? it.qty ?? 1) || 1;
              const rate = Number(it.unit_price ?? it.price ?? it.rate ?? 0) || 0;
              return {
                  product_id: it.product_id,
                  name: it.product_name || it.name || `Item #${it.product_id || ''}`,
                  qty,
                  rate,
                  discount: Number(it.discount_amount ?? it.discount ?? 0) || 0,
                  discount_amount: Number(it.discount_amount ?? it.discount ?? 0) || 0,
                  amount: Number(it.line_total ?? it.amount ?? rate * qty) || 0,
              };
          })
        : [];

    const amount = parseFloat(sale.grand_total ?? sale.total_amount ?? 0) || 0;
    const subtotal = parseFloat(sale.subtotal ?? 0) || 0;
    const discountVal = parseFloat(sale.discount_amount ?? sale.discount ?? 0) || 0;
    return {
        id: sale.id,
        no: String(sale.invoice_number || sale.no || sale.id),
        date: sale.sale_date || sale.date || '',
        customer: sale.customer_name || sale.party_name || sale.customer || 'Walk-in Customer',
        phone: String(sale.customer_phone || sale.phone || ''),
        customer_address: sale.customer_address || '',
        status: statusLabel,
        amount,
        grand_total: amount,
        subtotal,
        discount: discountVal,
        discount_amount: discountVal,
        items,
        itemCount: Number(sale.items_count ?? sale.item_count ?? items.length) || items.length,
        invoice_pdf_url: sale.invoice_pdf_url || sale.print_invoice_url || '',
        notes: sale.notes || '',
    };
};

/* ------------------------------ mock data (guest fallback) ------------------------------ */

const PRODUCTS = ['shirt', 'Punching', 'Jeans'];
const KOMAL = { customer: 'Komal Darji', phone: '8160348894' };
const ASDF = { customer: 'asdf', phone: '8123912391' };
const SAHIL = { customer: 'sahil maheriya', phone: '8128966157' };
const OTHERS = [
    KOMAL,
    SAHIL,
    { customer: 'Meera Shah', phone: '9825012345' },
    { customer: 'Walk-in Customer', phone: '9000000000' },
    ASDF,
];

const HEAD = [
    ['INV-7-20261118-0002', '2026-11-18', KOMAL, 1, 1080],
    ['INV-7-20261118-0001', '2026-11-18', ASDF, 2, 2400],
    ['INV-7-20261105-0005', '2026-11-05', KOMAL, 1, 1200],
    ['INV-7-20261105-0004', '2026-11-05', KOMAL, 1, 1200],
    ['INV-7-20261105-0003', '2026-11-05', KOMAL, 1, 1200],
    ['INV-7-20261105-0002', '2026-11-05', KOMAL, 1, 1200],
    ['INV-7-20261105-0001', '2026-11-05', KOMAL, 1, 1200],
    ['INV-7-20261104-0015', '2026-11-04', SAHIL, 1, 1200],
    ['INV-7-20261104-0014', '2026-11-04', KOMAL, 1, 1200],
    ['INV-7-20261104-0013', '2026-11-04', KOMAL, 1, 1200],
];

function makeInvoice([no, date, who, count, amount]) {
    const part = Math.floor(amount / count);
    const items = Array.from({ length: count }, (_, i) => {
        const amt = i === count - 1 ? amount - part * (count - 1) : part;
        return { name: PRODUCTS[i % PRODUCTS.length], qty: 1, rate: amt, amount: amt };
    });
    return {
        id: no,
        no,
        date,
        customer: who.customer,
        phone: who.phone,
        status: 'Paid',
        items,
        itemCount: items.length,
        amount,
    };
}

function buildInvoices() {
    const TARGET_COUNT = 89;
    const TARGET_TOTAL = 114180;
    const CYCLE = [1200, 1200, 1080, 1200, 600, 1200, 2400, 1200, 900, 1200];
    const COUNTS = [1, 1, 2, 1, 3, 1, 2, 1, 1, 1];
    const DAY_SIZES = [12, 6, 4, 8, 3, 5];

    const rows = [...HEAD];
    const day = new Date(2026, 10, 4);
    let seq = 12;
    let dayIdx = 0;

    for (let i = 0; i < TARGET_COUNT - HEAD.length; i++) {
        rows.push([
            `INV-7-${compactDate(day)}-${pad(seq, 4)}`,
            isoDate(day),
            OTHERS[i % OTHERS.length],
            COUNTS[i % COUNTS.length],
            CYCLE[i % CYCLE.length],
        ]);
        seq -= 1;
        if (seq === 0) {
            day.setDate(day.getDate() - 1 - (dayIdx % 3));
            seq = DAY_SIZES[dayIdx % DAY_SIZES.length];
            dayIdx += 1;
        }
    }

    const sumWithoutLast = rows.slice(0, -1).reduce((sum, r) => sum + r[4], 0);
    rows[rows.length - 1][4] = TARGET_TOTAL - sumWithoutLast;
    return rows.map(makeInvoice);
}

const SEED = buildInvoices();
const PAGE_SIZE = 10;

/* ------------------------------- screen ------------------------------- */

export default function InvoicesScreen({ navigation, route }) {
    const { user } = useAuth();
    const isGuest = Boolean(user?.isGuest);

    const [invoices, setInvoices] = useState(isGuest ? SEED : []);
    const [loading, setLoading] = useState(!isGuest);
    const [totalRowsApi, setTotalRowsApi] = useState(0);
    const [totalPagesApi, setTotalPagesApi] = useState(1);

    const [query, setQuery] = useState('');
    const debouncedQuery = useDebouncedValue(query, 300);
    const [from, setFrom] = useState(null);
    const [to, setTo] = useState(null);
    const [applied, setApplied] = useState({ from: null, to: null });
    const [filterTick, setFilterTick] = useState(0);
    const [page, setPage] = useState(1);
    const [refreshing, setRefreshing] = useState(false);
    const [iosPicker, setIosPicker] = useState(null);
    const [sendingWaId, setSendingWaId] = useState(null);

    const scrollRef = useRef(null);
    const bodyY = useRef(0);
    const listY = useRef(0);
    const hasMountedRef = useRef(false);
    const [spin] = useState(() => new Animated.Value(0));
    const [listFade] = useState(() => new Animated.Value(1));
    const [intro] = useState(() => new Animated.Value(0));

    useEffect(() => {
        Animated.timing(intro, {
            toValue: 1,
            duration: 500,
            delay: 120,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
        }).start();
    }, [intro]);

    const fetchApiSales = useCallback(
        async (targetPage = page, isRefresh = false) => {
            if (isGuest) return;
            if (isRefresh) setRefreshing(true);

            try {
                const params = {
                    search: debouncedQuery.trim(),
                    page: targetPage,
                    limit: PAGE_SIZE,
                };
                if (applied.from) {
                    params.from_date = applied.from;
                    params.date_from = applied.from;
                }
                if (applied.to) {
                    params.to_date = applied.to;
                    params.date_to = applied.to;
                }

                const res = await salesService.getSales(params, { useCache: false });
                if (res?.status && res?.data) {
                    const list = Array.isArray(res.data) ? res.data : res.data.sales || [];
                    const normalized = list.map(normalizeSale);
                    setInvoices(normalized);
                    const tRows =
                        res.data.total_rows !== undefined ? Number(res.data.total_rows) : normalized.length;
                    const tPages =
                        res.data.total_pages !== undefined
                            ? Number(res.data.total_pages)
                            : Math.max(1, Math.ceil(tRows / PAGE_SIZE));
                    setTotalRowsApi(tRows);
                    setTotalPagesApi(Math.max(1, tPages));
                } else {
                    setInvoices([]);
                    setTotalRowsApi(0);
                    setTotalPagesApi(1);
                }
            } catch (err) {
                Alert.alert('Invoices', err?.message || 'Failed to load invoices.');
            } finally {
                setLoading(false);
                setRefreshing(false);
            }
        },
        [isGuest, debouncedQuery, page, applied]
    );

    useEffect(() => {
        if (isGuest) return;
        let cancelled = false;
        Promise.resolve().then(() => {
            if (!cancelled) setLoading(true);
        });
        const params = {
            search: debouncedQuery.trim(),
            page,
            limit: PAGE_SIZE,
        };
        if (applied.from) {
            params.from_date = applied.from;
            params.date_from = applied.from;
        }
        if (applied.to) {
            params.to_date = applied.to;
            params.date_to = applied.to;
        }

        salesService
            .getSales(params, { useCache: false })
            .then((res) => {
                if (cancelled) return;
                if (res?.status && res?.data) {
                    const list = Array.isArray(res.data) ? res.data : res.data.sales || [];
                    const normalized = list.map(normalizeSale);
                    setInvoices(normalized);
                    const tRows =
                        res.data.total_rows !== undefined ? Number(res.data.total_rows) : normalized.length;
                    const tPages =
                        res.data.total_pages !== undefined
                            ? Number(res.data.total_pages)
                            : Math.max(1, Math.ceil(tRows / PAGE_SIZE));
                    setTotalRowsApi(tRows);
                    setTotalPagesApi(Math.max(1, tPages));
                } else {
                    setInvoices([]);
                    setTotalRowsApi(0);
                    setTotalPagesApi(1);
                }
            })
            .catch((err) => {
                if (!cancelled) Alert.alert('Invoices', err?.message || 'Failed to load invoices.');
            })
            .finally(() => {
                if (!cancelled) {
                    hasMountedRef.current = true;
                    setLoading(false);
                }
            });

        return () => {
            cancelled = true;
        };
    }, [isGuest, debouncedQuery, page, applied, filterTick]);

    // Refresh when returning to Invoices tab (e.g. after creating or deleting a sale)
    useEffect(() => {
        if (isGuest) return;
        const unsub = navigation.addListener('focus', () => {
            if (hasMountedRef.current) {
                fetchApiSales(page, false);
            }
        });
        return unsub;
    }, [navigation, isGuest, fetchApiSales, page]);

    // Deleted from detail screen
    const deletedId = route?.params?.deletedId;
    useEffect(() => {
        if (!deletedId) return;
        Promise.resolve().then(() => {
            setInvoices((prev) => prev.filter((i) => String(i.id) !== String(deletedId)));
            try {
                navigation.setParams({ deletedId: undefined });
            } catch {
                // ignore
            }
        });
    }, [deletedId, navigation]);

    const filteredGuest = useMemo(() => {
        if (!isGuest) return invoices;
        const q = query.trim().toLowerCase();
        return invoices.filter((inv) => {
            if (
                q &&
                !(
                    inv.no.toLowerCase().includes(q) ||
                    inv.customer.toLowerCase().includes(q) ||
                    inv.phone.includes(q)
                )
            ) {
                return false;
            }
            const invDay = String(inv.date || '').slice(0, 10);
            if (applied.from && invDay < applied.from) return false;
            if (applied.to && invDay > applied.to) return false;
            return true;
        });
    }, [invoices, isGuest, query, applied]);

    const totalCount = isGuest ? filteredGuest.length : totalRowsApi;
    const totalPages = isGuest ? Math.max(1, Math.ceil(filteredGuest.length / PAGE_SIZE)) : totalPagesApi;
    const safePage = Math.min(page, totalPages);
    const pageRows = isGuest
        ? filteredGuest.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE)
        : invoices;

    const revenue = (isGuest ? filteredGuest : invoices).reduce((sum, i) => sum + (i.amount || 0), 0);

    /* ---------- actions ---------- */

    const goNewSale = () => navigation.navigate('CreateSale');

    const goPage = (p) => {
        if (p < 1 || p > totalPages || p === safePage) return;
        setPage(p);
        listFade.setValue(0);
        Animated.timing(listFade, { toValue: 1, duration: 300, useNativeDriver: true }).start();
        scrollRef.current?.scrollTo({
            y: Math.max(0, bodyY.current + listY.current - 12),
            animated: true,
        });
    };

    const applyFilter = () => {
        if (from && to && from > to) {
            Alert.alert('Invalid range', '"From" date must be earlier than "To" date.');
            return;
        }
        setApplied({ from, to });
        setPage(1);
        setFilterTick((n) => n + 1);
    };

    const resetAll = () => {
        Animated.timing(spin, {
            toValue: 1,
            duration: 500,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
        }).start(() => spin.setValue(0));
        setQuery('');
        setFrom(null);
        setTo(null);
        setApplied({ from: null, to: null });
        setPage(1);
        setFilterTick((n) => n + 1);
    };

    const onRefresh = () => {
        if (isGuest) {
            setRefreshing(true);
            setTimeout(() => setRefreshing(false), 600);
            return;
        }
        fetchApiSales(page, true);
    };

    const openInvoice = (invoice, openPreview = false) => {
        if (!invoice) return;
        navigation.navigate('InvoiceDetail', { invoice, openPreview });
    };

    const sendWhatsApp = (inv) => {
        if (!inv) return;
        dispatchInvoiceWhatsApp({
            saleId: inv.id,
            invoiceNo: inv.no,
            customerName: inv.customer,
            customerPhone: inv.phone,
            amountText: money(inv.amount),
            pdfUrl: inv.invoice_pdf_url,
            isGuest,
            onStart: () => setSendingWaId(inv.id),
            onDone: () => setSendingWaId(null),
        });
    };

    const shareInvoice = (inv) => {
        if (!inv) return;
        const bizFirm = user?.business_name || user?.businessName || 'Vision Technolabs';
        Share.share({
            message:
                `Invoice ${inv.no}\nDate: ${inv.date}\nCustomer: ${inv.customer} (${inv.phone})\n` +
                `Items: ${inv.itemCount}\nTotal: ${money(inv.amount)}\n` +
                `Status: ${inv.status}\n\n${bizFirm}`,
        });
    };

    const confirmDelete = (inv) => {
        if (!inv) return;
        Alert.alert('Delete invoice?', `${inv.no} will be removed permanently.`, [
            { text: 'Cancel', style: 'cancel' },
            {
                text: 'Delete',
                style: 'destructive',
                onPress: async () => {
                    if (isGuest) {
                        setInvoices((prev) => prev.filter((i) => i.id !== inv.id));
                        return;
                    }
                    try {
                        const res = await salesService.deleteSale(inv.id);
                        if (res?.status) {
                            fetchApiSales(page, false);
                        } else {
                            Alert.alert('Delete Failed', res?.message || 'Could not delete invoice.');
                        }
                    } catch (err) {
                        Alert.alert('Error', err?.message || 'Failed to delete invoice.');
                    }
                },
            },
        ]);
    };

    /* ---------- date pickers ---------- */

    const openPicker = (which) => {
        const current = which === 'from' ? from : to;
        const base = current ? parseISO(current) : new Date();
        const commit = (d) => {
            const val = isoDate(d);
            const nextFrom = which === 'from' ? val : from;
            const nextTo = which === 'to' ? val : to;
            if (which === 'from') setFrom(val);
            else setTo(val);
            if (!(nextFrom && nextTo && nextFrom > nextTo)) {
                setApplied({ from: nextFrom, to: nextTo });
                setPage(1);
            }
        };

        if (Platform.OS === 'android') {
            DateTimePickerAndroid.open({
                value: base,
                mode: 'date',
                onChange: (event, d) => {
                    if (event.type === 'set' && d) commit(d);
                },
            });
        } else {
            setIosPicker({ which, value: base });
        }
    };

    const confirmIosPicker = () => {
        if (iosPicker && iosPicker.value) {
            const val = isoDate(iosPicker.value);
            const nextFrom = iosPicker.which === 'from' ? val : from;
            const nextTo = iosPicker.which === 'to' ? val : to;
            if (iosPicker.which === 'from') setFrom(val);
            else setTo(val);
            if (!(nextFrom && nextTo && nextFrom > nextTo)) {
                setApplied({ from: nextFrom, to: nextTo });
                setPage(1);
            }
        }
        setIosPicker(null);
    };

    const renderDateField = (which) => {
        const value = which === 'from' ? from : to;
        const setValue = which === 'from' ? setFrom : setTo;
        return (
            <Pressable style={s.dateField} onPress={() => openPicker(which)}>
                <View style={{ flex: 1 }}>
                    <Text style={s.dateLabel}>{which === 'from' ? 'FROM' : 'TO'}</Text>
                    <Text style={[s.dateValue, !value && s.datePlaceholder]}>
                        {value ? displayDate(value) : 'dd/mm/yyyy'}
                    </Text>
                </View>
                {value ? (
                    <Pressable
                        hitSlop={10}
                        onPress={(e) => {
                            e?.stopPropagation?.();
                            setValue(null);
                            setApplied((prev) => ({ ...prev, [which]: null }));
                            setPage(1);
                        }}
                    >
                        <Ionicons name="close-circle" size={18} color={colors.muted} />
                    </Pressable>
                ) : (
                    <Ionicons name="calendar-outline" size={18} color={colors.slate} />
                )}
            </Pressable>
        );
    };

    const spinDeg = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
    const introStyle = {
        opacity: intro,
        transform: [{ translateY: intro.interpolate({ inputRange: [0, 1], outputRange: [18, 0] }) }],
    };

    /* ------------------------------ render ------------------------------ */

    return (
        <View style={s.screen}>
            <ScrollView
                ref={scrollRef}
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={{ paddingBottom: 140 }}
                refreshControl={
                    <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.orange} />
                }
            >
                <Header
                    title="Invoices"
                    // subtitle={`${totalCount} sales records`}
                    bottomSpace={18}
                    // actions={[{ icon: 'add', onPress: goNewSale }]}
                />

                <Animated.View
                    style={[s.body, introStyle]}
                    onLayout={(e) => {
                        bodyY.current = e.nativeEvent.layout.y;
                    }}
                >
                    {/* Search + date filter */}
                    <View style={s.card}>
                        <View style={s.searchBox}>
                            <Ionicons name="search-outline" size={18} color={colors.muted} />
                            <TextInput
                                value={query}
                                onChangeText={(t) => {
                                    setQuery(t);
                                    setPage(1);
                                }}
                                placeholder="Search invoice number, customer, phone..."
                                placeholderTextColor={colors.muted}
                                style={s.searchInput}
                                returnKeyType="search"
                            />
                            {query ? (
                                <Pressable
                                    hitSlop={10}
                                    onPress={() => {
                                        setQuery('');
                                        setPage(1);
                                    }}
                                >
                                    <Ionicons name="close-circle" size={18} color={colors.muted} />
                                </Pressable>
                            ) : null}
                        </View>

                        <View style={s.dateRow}>
                            {renderDateField('from')}
                            {renderDateField('to')}
                        </View>

                        <View style={s.filterRow}>
                            <Pressable style={{ flex: 1 }} onPress={applyFilter}>
                                {({ pressed }) => (
                                    <LinearGradient
                                        colors={colors.gradientNavy}
                                        start={{ x: 0, y: 0 }}
                                        end={{ x: 1, y: 1 }}
                                        style={[s.filterBtn, pressed && { opacity: 0.85, transform: [{ scale: 0.98 }] }]}
                                    >
                                        <Ionicons name="filter-outline" size={17} color="#fff" />
                                        <Text style={s.filterBtnText}>Filter</Text>
                                    </LinearGradient>
                                )}
                            </Pressable>
                            <Pressable style={s.refreshBtn} onPress={resetAll}>
                                <Animated.View style={{ transform: [{ rotate: spinDeg }] }}>
                                    <Ionicons name="refresh" size={19} color={colors.navy} />
                                </Animated.View>
                            </Pressable>
                        </View>
                    </View>

                    {/* Stats */}
                    {/* <View style={s.statRow}>
                        <View style={[s.card, s.statCard]}>
                            <Text style={s.statLabel}>Total Invoices</Text>
                            <Text style={s.statValue}>{totalCount} Invoices</Text>
                        </View>
                        <View style={[s.card, s.statCard]}>
                            <Text style={s.statLabel}>{isGuest ? 'Total Sales' : 'Page Sales'}</Text>
                            <Text style={[s.statValue, { color: colors.success }]} numberOfLines={1} adjustsFontSizeToFit>
                                {money(revenue)}
                            </Text>
                        </View>
                    </View> */}

                    {/* <View style={[s.card, s.posCard]}>
                        <View style={{ flex: 1 }}>
                            <Text style={s.statLabel}>Fast POS Billing</Text>
                            <Text style={s.posSub}>Scan barcodes & create bill</Text>
                        </View>
                        <Pressable onPress={goNewSale}>
                            {({ pressed }) => (
                                <LinearGradient
                                    colors={colors.gradientOrange}
                                    start={{ x: 0, y: 0 }}
                                    end={{ x: 1, y: 1 }}
                                    style={[s.newSaleBtn, pressed && { opacity: 0.85, transform: [{ scale: 0.97 }] }]}
                                >
                                    <Ionicons name="add" size={18} color="#fff" />
                                    <Text style={s.newSaleText}>New Sale</Text>
                                </LinearGradient>
                            )}
                        </Pressable>
                    </View> */}

                    {/* Invoice list */}
                    <Animated.View
                        style={{ opacity: listFade }}
                        onLayout={(e) => {
                            listY.current = e.nativeEvent.layout.y;
                        }}
                    >
                        {loading ? (
                            <View style={[s.card, s.empty]}>
                                <ActivityIndicator size="small" color={colors.orange} />
                                <Text style={s.emptySub}>Loading invoices...</Text>
                            </View>
                        ) : pageRows.length === 0 ? (
                            <View style={[s.card, s.empty]}>
                                <View style={s.emptyIcon}>
                                    <Ionicons name="document-text-outline" size={30} color={colors.slate} />
                                </View>
                                <Text style={s.emptyTitle}>No invoices found</Text>
                                <Text style={s.emptySub}>Try a different search or date range.</Text>
                                <Pressable onPress={resetAll} style={s.emptyBtn}>
                                    <Text style={s.emptyBtnText}>Clear filters</Text>
                                </Pressable>
                            </View>
                        ) : (
                            pageRows.map((inv) => {
                                const st = statusStyle(inv.status);
                                const itemCount = inv.itemCount || (Array.isArray(inv.items) ? inv.items.length : 0);
                                const isSendingWa = sendingWaId === inv.id;
                                return (
                                    <Pressable
                                        key={String(inv.id)}
                                        onPress={() => openInvoice(inv)}
                                        style={({ pressed }) => [s.card, s.row, pressed && { transform: [{ scale: 0.99 }] }]}
                                    >
                                        <View style={s.rowTop}>
                                            <View style={{ flex: 1 }}>
                                                <Text style={s.invNo} numberOfLines={1}>
                                                    {inv.no}
                                                </Text>
                                                <Text style={s.date}>{inv.date}</Text>
                                            </View>
                                            <View style={[s.badge, { backgroundColor: st.bg }]}>
                                                <View style={[s.badgeDot, { backgroundColor: st.fg }]} />
                                                <Text style={[s.badgeText, { color: st.fg }]}>{inv.status}</Text>
                                            </View>
                                        </View>

                                        <View style={s.rowMid}>
                                            <View style={s.avatar}>
                                                <Text style={s.avatarText}>
                                                    {String(inv.customer ?? '?').slice(0, 1).toUpperCase()}
                                                </Text>
                                            </View>
                                            <View style={{ flex: 1 }}>
                                                <Text style={s.cust} numberOfLines={1}>
                                                    {inv.customer}
                                                </Text>
                                                <Text style={s.phone}>{inv.phone || '—'}</Text>
                                            </View>
                                            <Text style={s.amount}>{money(inv.amount)}</Text>
                                        </View>

                                        {/* <View style={s.rowBottom}>
                                            <View style={s.itemsChip}>
                                                <Ionicons name="cube-outline" size={14} color={colors.slate} />
                                                <Text style={s.itemsText}>
                                                    {itemCount} {itemCount === 1 ? 'item' : 'items'}
                                                </Text>
                                            </View>

                                            <View style={s.actions}>
                                                <Pressable style={s.actBtn} onPress={() => openInvoice(inv, false)} hitSlop={4}>
                                                    <Ionicons name="eye-outline" size={17} color={colors.navy} />
                                                </Pressable>
                                                <Pressable
                                                    style={[s.actBtn, { backgroundColor: '#FDECEC' }]}
                                                    onPress={() => openInvoice(inv, true)}
                                                    hitSlop={4}
                                                >
                                                    <Ionicons name="document-text-outline" size={17} color={colors.danger} />
                                                </Pressable>
                                                <Pressable
                                                    style={[s.actBtn, { backgroundColor: '#E7F7EE' }]}
                                                    onPress={() => shareInvoice(inv)}
                                                    hitSlop={4}
                                                >
                                                    <Ionicons name="share-social-outline" size={17} color={colors.success} />
                                                </Pressable>
                                                <Pressable
                                                    style={[s.actBtn, { backgroundColor: '#E7F7EE' }]}
                                                    onPress={() => sendWhatsApp(inv)}
                                                    disabled={isSendingWa}
                                                    hitSlop={4}
                                                >
                                                    {isSendingWa ? (
                                                        <ActivityIndicator size="small" color={colors.success} />
                                                    ) : (
                                                        <Ionicons name="logo-whatsapp" size={17} color={colors.success} />
                                                    )}
                                                </Pressable>
                                                <Pressable style={s.actBtn} onPress={() => confirmDelete(inv)} hitSlop={4}>
                                                    <Ionicons name="trash-outline" size={17} color={colors.slate} />
                                                </Pressable>
                                            </View>
                                        </View> */}
                                    </Pressable>
                                );
                            })
                        )}
                    </Animated.View>

                    {/* Pagination */}
                    <PaginationBar
                        page={safePage}
                        totalPages={totalPages}
                        totalRows={totalCount}
                        pageSize={PAGE_SIZE}
                        currentCount={pageRows.length}
                        onPageChange={goPage}
                        loading={loading}
                    />
                </Animated.View>
            </ScrollView>

            {/* iOS date picker sheet */}
            {Platform.OS === 'ios' && (
                <Modal
                    visible={!!iosPicker}
                    transparent
                    animationType="slide"
                    onRequestClose={() => setIosPicker(null)}
                >
                    <Pressable style={s.backdrop} onPress={() => setIosPicker(null)}>
                        <Pressable style={s.sheet} onPress={() => {}}>
                            <View style={s.sheetHead}>
                                <Text style={s.sheetTitle}>
                                    {iosPicker?.which === 'from' ? 'From date' : 'To date'}
                                </Text>
                                <Pressable onPress={confirmIosPicker} hitSlop={10}>
                                    <Text style={s.sheetDone}>Done</Text>
                                </Pressable>
                            </View>
                            {iosPicker && iosPicker.value && (
                                <DateTimePicker
                                    value={iosPicker.value}
                                    mode="date"
                                    display="spinner"
                                    themeVariant="light"
                                    onChange={(_, d) => d && setIosPicker((p) => (p ? { ...p, value: d } : p))}
                                    style={{ height: 200 }}
                                />
                            )}
                        </Pressable>
                    </Pressable>
                </Modal>
            )}
        </View>
    );
}

/* ------------------------------- styles ------------------------------- */

const shadow = {
    shadowColor: colors.navy,
    shadowOpacity: 0.07,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 5 },
    elevation: 3,
};

const s = StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.bg },
    body: { paddingHorizontal: 16, marginTop: -28 },

    card: {
        backgroundColor: colors.card,
        borderRadius: 20,
        padding: 14,
        marginBottom: 12,
        ...shadow,
    },

    searchBox: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        backgroundColor: '#F3F5F9',
        borderRadius: 14,
        paddingHorizontal: 12,
        height: 48,
    },
    searchInput: { flex: 1, fontFamily: fonts.medium, fontSize: 14, color: colors.text, paddingVertical: 0 },
    dateRow: { flexDirection: 'row', gap: 10, marginTop: 10 },
    dateField: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#F3F5F9',
        borderRadius: 14,
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderWidth: 1,
        borderColor: 'transparent',
    },
    dateLabel: { fontFamily: fonts.bold, fontSize: 10, letterSpacing: 0.8, color: colors.muted },
    dateValue: { fontFamily: fonts.semibold, fontSize: 14, color: colors.text, marginTop: 1 },
    datePlaceholder: { color: colors.muted, fontFamily: fonts.medium },
    statusChipsRow: { gap: 8, marginTop: 10 },
    statusChip: {
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: '#fff',
    },
    statusChipActive: { backgroundColor: colors.navy, borderColor: colors.navy },
    statusChipText: { fontFamily: fonts.semibold, fontSize: 12, color: colors.navy },
    statusChipTextActive: { color: '#fff' },
    filterRow: { flexDirection: 'row', gap: 10, marginTop: 10 },
    filterBtn: {
        height: 46,
        borderRadius: 14,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
    },
    filterBtnText: { fontFamily: fonts.bold, fontSize: 15, color: '#fff' },
    refreshBtn: {
        width: 46,
        height: 46,
        borderRadius: 14,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: '#fff',
        alignItems: 'center',
        justifyContent: 'center',
    },

    statRow: { flexDirection: 'row', gap: 12 },
    statCard: { flex: 1, paddingVertical: 14 },
    statLabel: { fontFamily: fonts.medium, fontSize: 12, color: colors.muted },
    statValue: { fontFamily: fonts.extrabold, fontSize: 18, color: colors.navy, marginTop: 4 },
    posCard: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    posSub: { fontFamily: fonts.semibold, fontSize: 13, color: colors.blue, marginTop: 3 },
    newSaleBtn: {
        height: 42,
        paddingHorizontal: 16,
        borderRadius: 13,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    newSaleText: { fontFamily: fonts.bold, fontSize: 14, color: '#fff' },

    row: { padding: 14 },
    rowTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    invNo: { fontFamily: fonts.extrabold, fontSize: 14, color: colors.navy },
    date: { fontFamily: fonts.medium, fontSize: 12, color: colors.muted, marginTop: 2 },
    badge: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 999,
    },
    badgeDot: { width: 6, height: 6, borderRadius: 3 },
    badgeText: { fontFamily: fonts.semibold, fontSize: 11 },
    rowMid: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        marginTop: 12,
        paddingTop: 12,
        borderTopWidth: 1,
        borderTopColor: '#EEF1F6',
    },
    avatar: {
        width: 38,
        height: 38,
        borderRadius: 19,
        backgroundColor: '#E8EEF7',
        alignItems: 'center',
        justifyContent: 'center',
    },
    avatarText: { fontFamily: fonts.bold, fontSize: 15, color: colors.blue },
    cust: { fontFamily: fonts.bold, fontSize: 14, color: colors.text },
    phone: { fontFamily: fonts.medium, fontSize: 12, color: colors.muted, marginTop: 1 },
    amount: { fontFamily: fonts.extrabold, fontSize: 15, color: colors.success },
    rowBottom: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginTop: 12,
    },
    itemsChip: { flexDirection: 'row', alignItems: 'center', gap: 5 },
    itemsText: { fontFamily: fonts.medium, fontSize: 12, color: colors.slate },
    actions: { flexDirection: 'row', gap: 7 },
    actBtn: {
        width: 34,
        height: 34,
        borderRadius: 11,
        backgroundColor: '#F1F4F9',
        alignItems: 'center',
        justifyContent: 'center',
    },

    empty: { alignItems: 'center', paddingVertical: 32 },
    emptyIcon: {
        width: 64,
        height: 64,
        borderRadius: 32,
        backgroundColor: '#EEF2F8',
        alignItems: 'center',
        justifyContent: 'center',
    },
    emptyTitle: { fontFamily: fonts.bold, fontSize: 16, color: colors.navy, marginTop: 12 },
    emptySub: { fontFamily: fonts.medium, fontSize: 13, color: colors.muted, marginTop: 4 },
    emptyBtn: {
        marginTop: 14,
        paddingHorizontal: 18,
        paddingVertical: 10,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: colors.border,
    },
    emptyBtnText: { fontFamily: fonts.semibold, fontSize: 13, color: colors.navy },

    pagerWrap: { alignItems: 'center', marginTop: 6 },
    showing: { fontFamily: fonts.regular, fontSize: 12.5, color: colors.muted },
    showingBold: { fontFamily: fonts.bold, color: colors.navy },
    pager: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'center',
        alignItems: 'center',
        gap: 6,
        marginTop: 12,
    },
    pageBtn: {
        minWidth: 34,
        height: 34,
        borderRadius: 10,
        backgroundColor: '#fff',
        alignItems: 'center',
        justifyContent: 'center',
        ...shadow,
        shadowOpacity: 0.05,
        shadowRadius: 6,
        elevation: 1,
    },
    pageBtnActive: { backgroundColor: colors.blue },
    pageBtnDisabled: { opacity: 0.4 },
    pageText: { fontFamily: fonts.semibold, fontSize: 13, color: colors.navy },
    pageTextActive: { color: '#fff' },
    pageGap: { fontFamily: fonts.medium, fontSize: 14, color: colors.muted, paddingHorizontal: 2 },

    backdrop: { flex: 1, backgroundColor: 'rgba(11,46,89,0.35)', justifyContent: 'flex-end' },
    sheet: {
        backgroundColor: '#fff',
        borderTopLeftRadius: 24,
        borderTopRightRadius: 24,
        paddingBottom: 30,
        paddingHorizontal: 16,
    },
    sheetHead: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingVertical: 16,
    },
    sheetTitle: { fontFamily: fonts.bold, fontSize: 16, color: colors.navy },
    sheetDone: { fontFamily: fonts.bold, fontSize: 15, color: colors.orange },
});
