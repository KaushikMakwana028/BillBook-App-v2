import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    Animated,
    Easing,
    KeyboardAvoidingView,
    Linking,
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

import { Header } from '../components/Header';
import { PaginationBar } from '../components/PaginationBar';
import { useAuth } from '../context/AuthContext';
import { partyService } from '../services/partyService';
import { useDebouncedValue } from '../utils/useDebouncedValue';
import { colors, fonts } from '../theme';

const PAGE_SIZE = 10;

const money = (n) => {
    const num = Number(n) || 0;
    const [i, d] = Math.abs(num).toFixed(2).split('.');
    const last3 = i.slice(-3);
    const rest = i.slice(0, -3);
    const grouped = rest ? `${rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',')},${last3}` : last3;
    return `${num < 0 ? '-' : ''}Rs. ${grouped}.${d}`;
};
const phone10 = (p) => String(p || '').replace(/\D/g, '').slice(-10);

function statusStyle(status) {
    switch (status) {
        case 'Pending':
            return { bg: '#FFF4E5', fg: colors.orangeDark };
        case 'Overdue':
            return { bg: '#FDECEC', fg: colors.danger };
        default:
            return { bg: '#E7F7EE', fg: colors.success };
    }
}

const normalizeParty = (p, idx = 0) => {
    const rawOutstanding = parseFloat(p.outstanding_amount ?? p.balance ?? p.opening_balance ?? 0) || 0;
    const totalSales = parseFloat(p.total_business ?? p.total_sales ?? 0) || 0;
    const invoices = parseInt(p.invoice_count ?? p.invoices_count ?? p.total_invoices ?? 0, 10) || 0;
    const fullAddress = [p.address, p.city, p.state].filter(Boolean).join(', ');
    const lastDate =
        p.last_invoice_date ||
        p.last_sale_date ||
        (p.updated_at ? String(p.updated_at).slice(0, 10) : '—');
    const derivedStatus =
        rawOutstanding > 0
            ? 'Pending'
            : p.status && String(p.status).toLowerCase() === 'inactive'
            ? 'Inactive'
            : 'Active';

    return {
        id: String(p.id ?? idx),
        name: p.name || p.company || 'Customer',
        phone: String(p.phone || p.mobile || ''),
        email: p.email || '',
        company: p.company || '',
        address: fullAddress || p.address || '—',
        gstin: p.gstin || p.gst_number || '',
        type: p.type || 'customer',
        totalSales,
        invoices,
        lastInvoice: lastDate || '—',
        outstanding: Math.abs(rawOutstanding),
        rawBalance: rawOutstanding,
        notes: p.notes || '',
        status: derivedStatus,
        raw: p,
    };
};

const EMPTY_PARTY = {
    name: '',
    phone: '',
    email: '',
    company: '',
    gstin: '',
    address: '',
    city: '',
    state: '',
    type: 'customer',
    opening_balance: '',
    notes: '',
};

export default function CustomersScreen({ navigation }) {
    const { user } = useAuth();
    const isGuest = Boolean(user?.isGuest);

    const [customers, setCustomers] = useState([]);
    const [totalCount, setTotalCount] = useState(0);
    const [totalPagesApi, setTotalPagesApi] = useState(1);
    const [page, setPage] = useState(1);

    const [query, setQuery] = useState('');
    const debouncedQuery = useDebouncedValue(query, 300);

    const [loading, setLoading] = useState(!isGuest);
    const [refreshing, setRefreshing] = useState(false);
    const [errorMsg, setErrorMsg] = useState('');

    // Add customer modal state
    const [addVisible, setAddVisible] = useState(false);
    const [form, setForm] = useState(EMPTY_PARTY);
    const [saving, setSaving] = useState(false);

    const scrollRef = useRef(null);
    const bodyY = useRef(0);
    const listY = useRef(0);
    const hasMountedRef = useRef(false);
    const intro = useRef(new Animated.Value(0)).current;

    useEffect(() => {
        Animated.timing(intro, {
            toValue: 1,
            duration: 500,
            delay: 120,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
        }).start();
    }, [intro]);

    const fetchCustomers = useCallback(
        async (targetPage = page, searchTerm = debouncedQuery, bypassCache = false) => {
            if (isGuest) {
                setLoading(false);
                setRefreshing(false);
                return;
            }

            try {
                const params = {
                    search: searchTerm.trim(),
                    type: 'all',
                    page: targetPage,
                    limit: PAGE_SIZE,
                };

                const res = await partyService.getParties(params, { useCache: !bypassCache });

                if (res?.status && res?.data) {
                    const rawList = Array.isArray(res.data) ? res.data : res.data.parties || [];
                    const normalized = rawList.map(normalizeParty);
                    setCustomers(normalized);
                    const total =
                        res.data.total_rows !== undefined ? Number(res.data.total_rows) : normalized.length;
                    const tPages =
                        res.data.total_pages !== undefined
                            ? Number(res.data.total_pages)
                            : Math.max(1, Math.ceil(total / PAGE_SIZE));
                    setTotalCount(total);
                    setTotalPagesApi(Math.max(1, tPages));
                    setErrorMsg('');
                } else {
                    setCustomers([]);
                    setTotalCount(0);
                    setTotalPagesApi(1);
                    if (res?.message) setErrorMsg(res.message);
                }
            } catch (err) {
                setErrorMsg(
                    err.response?.data?.message || err.message || 'Error loading customers.'
                );
            } finally {
                hasMountedRef.current = true;
                setLoading(false);
                setRefreshing(false);
            }
        },
        [isGuest, page, debouncedQuery]
    );

    useEffect(() => {
        if (isGuest) return;
        let cancelled = false;
        Promise.resolve().then(() => {
            if (!cancelled) {
                setLoading(true);
                fetchCustomers(page, debouncedQuery, true);
            }
        });
        return () => {
            cancelled = true;
        };
    }, [isGuest, page, debouncedQuery, fetchCustomers]);

    useEffect(() => {
        const unsub = navigation?.addListener?.('focus', () => {
            if (!isGuest && hasMountedRef.current) {
                fetchCustomers(page, debouncedQuery, true);
            }
        });
        return unsub;
    }, [navigation, isGuest, page, debouncedQuery, fetchCustomers]);

    const filteredGuest = useMemo(() => {
        if (!isGuest) return customers;
        const q = query.trim().toLowerCase();
        return customers.filter((c) => {
            if (!q) return true;
            return (
                c.name.toLowerCase().includes(q) ||
                c.phone.includes(q) ||
                (c.email || '').toLowerCase().includes(q) ||
                (c.company || '').toLowerCase().includes(q)
            );
        });
    }, [customers, isGuest, query]);

    const effectiveTotal = isGuest ? filteredGuest.length : totalCount;
    const totalPages = isGuest ? Math.max(1, Math.ceil(filteredGuest.length / PAGE_SIZE)) : totalPagesApi;
    const safePage = Math.min(page, totalPages);
    const pageRows = isGuest
        ? filteredGuest.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE)
        : customers;

    const totalOutstanding = pageRows.reduce((s, c) => s + (c.outstanding || 0), 0);
    const totalSales = pageRows.reduce((s, c) => s + (c.totalSales || 0), 0);

    const goPage = (nextPage) => {
        if (nextPage < 1 || nextPage > totalPages || nextPage === safePage) return;
        setPage(nextPage);
        scrollRef.current?.scrollTo({
            y: Math.max(0, bodyY.current + listY.current - 12),
            animated: true,
        });
    };

    const resetFilters = () => {
        setQuery('');
        setPage(1);
    };

    const onRefresh = () => {
        if (!isGuest) setRefreshing(true);
        fetchCustomers(page, debouncedQuery, true);
    };

    const openAddModal = () => {
        setForm(EMPTY_PARTY);
        setAddVisible(true);
    };

    const handleSaveCustomer = async () => {
        if (!form.name.trim()) {
            Alert.alert('Name required', 'Please enter a customer or party name.');
            return;
        }
        const cleanPhone = form.phone.replace(/\D/g, '');
        if (cleanPhone && cleanPhone.length !== 10) {
            Alert.alert('Invalid mobile', 'Enter a valid 10-digit mobile number.');
            return;
        }
        if (form.email.trim() && !/^\S+@\S+\.\S+$/.test(form.email.trim())) {
            Alert.alert('Invalid email', 'Please enter a valid email address.');
            return;
        }

        const payload = {
            name: form.name.trim(),
            phone: cleanPhone,
            email: form.email.trim(),
            company: form.company.trim(),
            gstin: form.gstin.trim().toUpperCase(),
            address: form.address.trim(),
            city: form.city.trim(),
            state: form.state.trim(),
            type: form.type,
            opening_balance: form.opening_balance.trim() || '0',
            notes: form.notes.trim(),
        };

        if (user?.isGuest) {
            const localParty = normalizeParty({ ...payload, id: `local_${Date.now()}` });
            setCustomers((prev) => [localParty, ...prev]);
            setTotalCount((c) => c + 1);
            setAddVisible(false);
            Alert.alert('Customer added', `${localParty.name} added locally for this guest session.`);
            return;
        }

        setSaving(true);
        try {
            const res = await partyService.addParty(payload);
            if (res?.status) {
                setAddVisible(false);
                setPage(1);
                await fetchCustomers(1, debouncedQuery, true);
                Alert.alert('Customer added', `${payload.name} has been added.`);
            } else {
                Alert.alert('Failed', res?.message || 'Could not add customer.');
            }
        } catch (err) {
            Alert.alert(
                'Error',
                err.response?.data?.message || err.message || 'Network error while adding customer.'
            );
        } finally {
            setSaving(false);
        }
    };

    const openCustomer = (c) => navigation.navigate('CustomerDetail', { customer: c });

    const call = (c) => {
        const p = phone10(c.phone);
        if (!p) return Alert.alert('No phone', 'This customer does not have a phone number.');
        Linking.openURL(`tel:${p}`).catch(() => {});
    };
    const wa = (c) => {
        const p = phone10(c.phone);
        if (!p) return Alert.alert('No phone', 'This customer does not have a phone number.');
        const firm = user?.business_name || 'BillBook';
        const text = `Hello ${c.name}, this is ${firm}.`;
        Linking.openURL(`https://wa.me/91${p}?text=${encodeURIComponent(text)}`).catch(() =>
            Alert.alert('WhatsApp', 'Could not open WhatsApp on this device.')
        );
    };
    const share = (c) =>
        Share.share({ message: `${c.name}\n${c.phone}\n${c.email || ''}\nSales: ${money(c.totalSales)}` });

    const exportList = () => {
        if (pageRows.length === 0) {
            Alert.alert('Nothing to export', 'No customers match your current filter.');
            return;
        }
        const summary = pageRows
            .slice(0, 30)
            .map((c, idx) => `${idx + 1}. ${c.name} (${c.phone || '—'}) - Sales: ${money(c.totalSales)}`)
            .join('\n');
        Share.share({
            message: `Customers (${effectiveTotal})\nPage Sales: ${money(totalSales)}\nPage Outstanding: ${money(totalOutstanding)}\n\n${summary}`,
        });
    };

    const introStyle = {
        opacity: intro,
        transform: [{ translateY: intro.interpolate({ inputRange: [0, 1], outputRange: [18, 0] }) }],
    };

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
                    title="Customers"
                    // subtitle={`${totalCount || customers.length} parties`}
                    bottomSpace={18}
                    // actions={[{ icon: 'person-add-outline', onPress: openAddModal }]}
                />

                <Animated.View
                    style={[s.body, introStyle]}
                    onLayout={(e) => {
                        bodyY.current = e.nativeEvent.layout.y;
                    }}
                >
                    {/* Search & Filters */}
                    <View style={s.card}>
                        <View style={s.searchBox}>
                            <Ionicons name="search-outline" size={18} color={colors.muted} />
                            <TextInput
                                value={query}
                                onChangeText={(t) => {
                                    setQuery(t);
                                    setPage(1);
                                }}
                                placeholder="Search customer name, phone, email..."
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
                    </View>

                    {errorMsg ? (
                        <View style={s.errorBox}>
                            <Ionicons name="alert-circle-outline" size={16} color={colors.danger} />
                            <Text style={s.errorText} numberOfLines={2}>{errorMsg}</Text>
                            <Pressable onPress={() => fetchCustomers(page, debouncedQuery, true)} hitSlop={8}>
                                <Text style={s.retryText}>Retry</Text>
                            </Pressable>
                        </View>
                    ) : null}

                    {/* Stats */}
                    <View style={s.statRow}>
                        <View style={[s.card, s.statCard]}>
                            <Text style={s.statLabel}>Total Customers</Text>
                            <Text style={s.statValue}>{effectiveTotal}</Text>
                        </View>
                        {/* <View style={[s.card, s.statCard]}>
                            <Text style={s.statLabel}>Outstanding</Text>
                            <Text style={[s.statValue, { color: totalOutstanding > 0 ? colors.danger : colors.success }]} numberOfLines={1} adjustsFontSizeToFit>
                                {money(totalOutstanding)}
                            </Text>
                        </View> */}
                    </View>

                    {/* <View style={[s.card, s.posCard]}>
                        <View style={{ flex: 1 }}>
                            <Text style={s.statLabel}>Total Sales</Text>
                            <Text style={[s.statValue, { color: colors.success }]} numberOfLines={1} adjustsFontSizeToFit>
                                {money(totalSales)}
                            </Text>
                        </View>
                        <Pressable onPress={exportList}>
                            {({ pressed }) => (
                                <LinearGradient
                                    colors={colors.gradientNavy}
                                    start={{ x: 0, y: 0 }}
                                    end={{ x: 1, y: 1 }}
                                    style={[s.newSaleBtn, pressed && { opacity: 0.85, transform: [{ scale: 0.97 }] }]}
                                >
                                    <Ionicons name="download-outline" size={17} color="#fff" />
                                    <Text style={s.newSaleText}>Export</Text>
                                </LinearGradient>
                            )}
                        </Pressable>
                    </View> */}

                    <View
                        onLayout={(e) => {
                            listY.current = e.nativeEvent.layout.y;
                        }}
                    >
                        {loading && pageRows.length === 0 ? (
                            <View style={[s.card, s.empty]}>
                                <ActivityIndicator size="large" color={colors.orange} />
                                <Text style={[s.emptySub, { marginTop: 12 }]}>Loading customers...</Text>
                            </View>
                        ) : pageRows.length === 0 ? (
                            <View style={[s.card, s.empty]}>
                                <View style={s.emptyIcon}>
                                    <Ionicons name="people-outline" size={30} color={colors.slate} />
                                </View>
                                <Text style={s.emptyTitle}>No customers found</Text>
                                <Text style={s.emptySub}>
                                    {query
                                        ? 'Try clearing your search.'
                                        : 'Tap + above to add your first customer.'}
                                </Text>
                                {query ? (
                                    <Pressable onPress={resetFilters} style={s.resetFilterBtn}>
                                        <Text style={s.resetFilterText}>Clear filters</Text>
                                    </Pressable>
                                ) : null}
                            </View>
                        ) : (
                            pageRows.map((c) => {
                                const st = statusStyle(c.status);
                                return (
                                    <Pressable
                                        key={c.id}
                                        onPress={() => openCustomer(c)}
                                        style={({ pressed }) => [s.card, s.row, pressed && { transform: [{ scale: 0.99 }] }]}
                                    >
                                        <View style={s.rowTop}>
                                            <View style={s.avatar}>
                                                <Text style={s.avatarText}>{c.name.slice(0, 1).toUpperCase()}</Text>
                                            </View>
                                            <View style={{ flex: 1 }}>
                                                <Text style={s.cust} numberOfLines={1}>{c.name}</Text>
                                                <Text style={s.phone} numberOfLines={1}>
                                                    {c.phone || '—'}{c.email ? ` · ${c.email}` : ''}
                                                </Text>
                                            </View>
                                            {/* <View style={[s.badge, { backgroundColor: st.bg }]}>
                                                <View style={[s.badgeDot, { backgroundColor: st.fg }]} />
                                                <Text style={[s.badgeText, { color: st.fg }]}>{c.status}</Text>
                                            </View> */}
                                        </View>

                                        <View style={s.rowMid}>
                                            <View style={{ flex: 1 }}>
                                                <Text style={s.metaLabel}>Total sales</Text>
                                                <Text style={s.amount}>{money(c.totalSales)}</Text>
                                            </View>
                                            <View style={{ flex: 1 }}>
                                                <Text style={s.metaLabel}>Invoices</Text>
                                                <Text style={s.metaValue}>{c.invoices}</Text>
                                            </View>
                                            {/* <View style={{ flex: 1 }}>
                                                <Text style={s.metaLabel}>Outstanding</Text>
                                                <Text style={[s.metaValue, c.outstanding > 0 && { color: colors.danger }]}>
                                                    {money(c.outstanding)}
                                                </Text>
                                            </View> */}
                                        </View>

                                        {/* <View style={s.rowBottom}>
                                            <View style={s.itemsChip}>
                                                <Ionicons name="calendar-outline" size={14} color={colors.slate} />
                                                <Text style={s.itemsText}>Last: {c.lastInvoice}</Text>
                                            </View>
                                            <View style={s.actions}>
                                                <Pressable style={s.actBtn} onPress={() => openCustomer(c)} hitSlop={4}>
                                                    <Ionicons name="eye-outline" size={17} color={colors.navy} />
                                                </Pressable>
                                                <Pressable style={[s.actBtn, { backgroundColor: '#E8EEF7' }]} onPress={() => call(c)} hitSlop={4}>
                                                    <Ionicons name="call-outline" size={17} color={colors.blue} />
                                                </Pressable>
                                                <Pressable style={[s.actBtn, { backgroundColor: '#E7F7EE' }]} onPress={() => wa(c)} hitSlop={4}>
                                                    <Ionicons name="logo-whatsapp" size={17} color={colors.success} />
                                                </Pressable>
                                                <Pressable style={[s.actBtn, { backgroundColor: '#E7F7EE' }]} onPress={() => share(c)} hitSlop={4}>
                                                    <Ionicons name="share-social-outline" size={17} color={colors.success} />
                                                </Pressable>
                                            </View>
                                        </View> */}
                                    </Pressable>
                                );
                            })
                        )}
                    </View>

                    <PaginationBar
                        page={safePage}
                        totalPages={totalPages}
                        totalRows={effectiveTotal}
                        pageSize={PAGE_SIZE}
                        currentCount={pageRows.length}
                        onPageChange={goPage}
                        loading={loading}
                    />
                </Animated.View>
            </ScrollView>

            {/* Add Customer Modal Sheet */}
            <Modal
                visible={addVisible}
                transparent
                animationType="slide"
                onRequestClose={() => setAddVisible(false)}
            >
                <KeyboardAvoidingView
                    style={s.backdrop}
                    behavior={Platform.OS === 'ios' ? 'padding' : undefined}
                >
                    <Pressable style={StyleSheet.absoluteFill} onPress={() => setAddVisible(false)} />
                    <View style={s.sheet}>
                        <View style={s.sheetHead}>
                            <Text style={s.sheetTitle}>Add Customer</Text>
                            <Pressable hitSlop={10} onPress={() => setAddVisible(false)}>
                                <Ionicons name="close" size={22} color={colors.navy} />
                            </Pressable>
                        </View>

                        <ScrollView style={{ maxHeight: 440 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
                            <Text style={s.fieldLabel}>Party type</Text>
                            <View style={s.typeRow}>
                                {[
                                    { id: 'customer', label: 'Customer' },
                                    { id: 'supplier', label: 'Supplier' },
                                ].map((t) => {
                                    const active = form.type === t.id;
                                    return (
                                        <Pressable
                                            key={t.id}
                                            onPress={() => setForm((f) => ({ ...f, type: t.id }))}
                                            style={[s.typeChip, active && s.typeChipActive]}
                                        >
                                            <Text style={[s.typeText, active && s.typeTextActive]}>{t.label}</Text>
                                        </Pressable>
                                    );
                                })}
                            </View>

                            <SheetField
                                label="Name *"
                                value={form.name}
                                onChangeText={(t) => setForm((f) => ({ ...f, name: t }))}
                                placeholder="e.g. Komal Darji"
                            />
                            <SheetField
                                label="Mobile number"
                                value={form.phone}
                                onChangeText={(t) => setForm((f) => ({ ...f, phone: t.replace(/\D/g, '').slice(0, 10) }))}
                                placeholder="9876543210"
                                keyboardType="phone-pad"
                                maxLength={10}
                            />
                            <SheetField
                                label="Company / Business name"
                                value={form.company}
                                onChangeText={(t) => setForm((f) => ({ ...f, company: t }))}
                                placeholder="e.g. Sharma Enterprise"
                            />
                            <SheetField
                                label="Email"
                                value={form.email}
                                onChangeText={(t) => setForm((f) => ({ ...f, email: t }))}
                                placeholder="you@business.com"
                                keyboardType="email-address"
                                autoCapitalize="none"
                            />
                            <SheetField
                                label="GSTIN"
                                value={form.gstin}
                                onChangeText={(t) => setForm((f) => ({ ...f, gstin: t.toUpperCase() }))}
                                placeholder="24ABCDE1234F1Z5"
                                autoCapitalize="characters"
                            />
                            <SheetField
                                label="Address"
                                value={form.address}
                                onChangeText={(t) => setForm((f) => ({ ...f, address: t }))}
                                placeholder="Shop #, street, area"
                            />
                            <View style={{ flexDirection: 'row', gap: 10 }}>
                                <View style={{ flex: 1 }}>
                                    <SheetField
                                        label="City"
                                        value={form.city}
                                        onChangeText={(t) => setForm((f) => ({ ...f, city: t }))}
                                        placeholder="Surat"
                                    />
                                </View>
                                <View style={{ flex: 1 }}>
                                    <SheetField
                                        label="State"
                                        value={form.state}
                                        onChangeText={(t) => setForm((f) => ({ ...f, state: t }))}
                                        placeholder="Gujarat"
                                    />
                                </View>
                            </View>
                            <SheetField
                                label="Opening balance (Rs.)"
                                value={form.opening_balance}
                                onChangeText={(t) => setForm((f) => ({ ...f, opening_balance: t.replace(/[^\d.-]/g, '') }))}
                                placeholder="0.00"
                                keyboardType="decimal-pad"
                            />
                        </ScrollView>

                        <Pressable onPress={handleSaveCustomer} disabled={saving} style={{ marginTop: 14 }}>
                            {({ pressed }) => (
                                <LinearGradient
                                    colors={colors.gradientOrange}
                                    start={{ x: 0, y: 0 }}
                                    end={{ x: 1, y: 1 }}
                                    style={[s.primaryBtn, (pressed || saving) && { opacity: 0.9 }]}
                                >
                                    {saving ? (
                                        <ActivityIndicator color="#fff" />
                                    ) : (
                                        <Text style={s.primaryText}>Save Customer</Text>
                                    )}
                                </LinearGradient>
                            )}
                        </Pressable>
                    </View>
                </KeyboardAvoidingView>
            </Modal>
        </View>
    );
}

function SheetField({ label, ...props }) {
    return (
        <View style={{ marginTop: 10 }}>
            <Text style={s.fieldLabel}>{label}</Text>
            <TextInput {...props} placeholderTextColor={colors.muted} style={s.fieldInput} />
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
    body: { paddingHorizontal: 16, marginTop: -28 },

    card: { backgroundColor: colors.card, borderRadius: 20, padding: 14, marginBottom: 12, ...shadow },

    searchBox: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#F3F5F9', borderRadius: 14, paddingHorizontal: 12, height: 48 },
    searchInput: { flex: 1, fontFamily: fonts.medium, fontSize: 14, color: colors.text, paddingVertical: 0 },

    errorBox: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        backgroundColor: '#FDECEC',
        borderRadius: 14,
        paddingHorizontal: 12,
        paddingVertical: 10,
        marginBottom: 12,
        borderWidth: 1,
        borderColor: '#F6C9CB',
    },
    errorText: { flex: 1, fontFamily: fonts.medium, fontSize: 12.5, color: colors.danger },
    retryText: { fontFamily: fonts.bold, fontSize: 12.5, color: colors.navy },

    statRow: { flexDirection: 'row', gap: 12 },
    statCard: { flex: 1, paddingVertical: 14 },
    statLabel: { fontFamily: fonts.medium, fontSize: 12, color: colors.muted },
    statValue: { fontFamily: fonts.extrabold, fontSize: 18, color: colors.navy, marginTop: 4 },
    posCard: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    newSaleBtn: { height: 42, paddingHorizontal: 16, borderRadius: 13, flexDirection: 'row', alignItems: 'center', gap: 6 },
    newSaleText: { fontFamily: fonts.bold, fontSize: 14, color: '#fff' },

    row: { padding: 14 },
    rowTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    avatar: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#E8EEF7', alignItems: 'center', justifyContent: 'center' },
    avatarText: { fontFamily: fonts.bold, fontSize: 15, color: colors.blue },
    cust: { fontFamily: fonts.bold, fontSize: 14.5, color: colors.text },
    phone: { fontFamily: fonts.medium, fontSize: 12, color: colors.muted, marginTop: 2 },
    badge: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
    badgeDot: { width: 6, height: 6, borderRadius: 3 },
    badgeText: { fontFamily: fonts.semibold, fontSize: 11 },

    rowMid: { flexDirection: 'row', marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: '#EEF1F6', gap: 8 },
    metaLabel: { fontFamily: fonts.medium, fontSize: 11, color: colors.muted },
    metaValue: { fontFamily: fonts.bold, fontSize: 13, color: colors.navy, marginTop: 3 },
    amount: { fontFamily: fonts.extrabold, fontSize: 14, color: colors.success, marginTop: 2 },

    rowBottom: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 12 },
    itemsChip: { flexDirection: 'row', alignItems: 'center', gap: 5 },
    itemsText: { fontFamily: fonts.medium, fontSize: 12, color: colors.slate },
    actions: { flexDirection: 'row', gap: 7 },
    actBtn: { width: 34, height: 34, borderRadius: 11, backgroundColor: '#F1F4F9', alignItems: 'center', justifyContent: 'center' },

    empty: { alignItems: 'center', paddingVertical: 32 },
    emptyIcon: { width: 64, height: 64, borderRadius: 32, backgroundColor: '#EEF2F8', alignItems: 'center', justifyContent: 'center' },
    emptyTitle: { fontFamily: fonts.bold, fontSize: 16, color: colors.navy, marginTop: 12 },
    emptySub: { fontFamily: fonts.medium, fontSize: 13, color: colors.muted, marginTop: 4 },
    resetFilterBtn: { marginTop: 14, paddingHorizontal: 18, paddingVertical: 10, borderRadius: 12, borderWidth: 1, borderColor: colors.border },
    resetFilterText: { fontFamily: fonts.semibold, fontSize: 13, color: colors.navy },

    filterChipsRow: { gap: 8, marginTop: 10 },
    filterChip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, borderWidth: 1, borderColor: colors.border, backgroundColor: '#fff' },
    filterChipActive: { backgroundColor: colors.navy, borderColor: colors.navy },
    filterChipOrangeActive: { backgroundColor: colors.orange, borderColor: colors.orange },
    filterChipText: { fontFamily: fonts.semibold, fontSize: 12, color: colors.navy },
    filterChipTextActive: { color: '#fff' },

    backdrop: { flex: 1, backgroundColor: 'rgba(11,46,89,0.35)', justifyContent: 'flex-end' },
    sheet: { backgroundColor: '#fff', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 16, paddingBottom: 30 },
    sheetHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
    sheetTitle: { fontFamily: fonts.bold, fontSize: 16, color: colors.navy },
    typeRow: { flexDirection: 'row', gap: 8, marginTop: 2 },
    typeChip: { flex: 1, height: 40, borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: '#F9FAFC', alignItems: 'center', justifyContent: 'center' },
    typeChipActive: { backgroundColor: colors.navy, borderColor: colors.navy },
    typeText: { fontFamily: fonts.semibold, fontSize: 13, color: colors.slate },
    typeTextActive: { color: '#fff', fontFamily: fonts.bold },
    fieldLabel: { fontFamily: fonts.semibold, fontSize: 12, color: colors.slate, marginBottom: 6 },
    fieldInput: { height: 44, borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: '#F9FAFC', paddingHorizontal: 12, fontFamily: fonts.semibold, fontSize: 14, color: colors.navy },
    primaryBtn: { height: 50, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
    primaryText: { fontFamily: fonts.bold, fontSize: 15, color: '#fff' },
});
