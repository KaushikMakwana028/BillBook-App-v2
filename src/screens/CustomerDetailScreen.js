import React, { useEffect, useRef, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    Animated,
    Linking,
    Pressable,
    ScrollView,
    Share,
    StyleSheet,
    Text,
    View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Header } from '../components/Header';
import { PaginationBar } from '../components/PaginationBar';
import { useAuth } from '../context/AuthContext';
import { salesService } from '../services/salesService';
import { colors, fonts } from '../theme';

const INVOICES_PAGE_SIZE = 5;
const INVOICE_STATUS_FILTERS = [
    { key: 'all', label: 'All' },
    { key: 'paid', label: 'Paid' },
    { key: 'pending', label: 'Pending' },
];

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
    switch (String(status || '').toLowerCase()) {
        case 'pending':
            return { bg: '#FFF4E5', fg: colors.orangeDark };
        case 'overdue':
        case 'cancelled':
            return { bg: '#FDECEC', fg: colors.danger };
        default:
            return { bg: '#E7F7EE', fg: colors.success };
    }
}

export default function CustomerDetailScreen({ navigation, route }) {
    const { user } = useAuth();
    const c = route?.params?.customer ?? null;
    const insets = useSafeAreaInsets();

    const [recentInvoices, setRecentInvoices] = useState([]);
    const [invoicesPage, setInvoicesPage] = useState(1);
    const [invoicesTotalRows, setInvoicesTotalRows] = useState(0);
    const [invoicesTotalPages, setInvoicesTotalPages] = useState(1);
    const [invoiceStatus, setInvoiceStatus] = useState('all');
    const [loadingInvoices, setLoadingInvoices] = useState(Boolean(c && !user?.isGuest));

    const anims = useRef([0, 1, 2, 3].map(() => new Animated.Value(0))).current;
    useEffect(() => {
        Animated.stagger(80, anims.map((a) => Animated.timing(a, { toValue: 1, duration: 380, useNativeDriver: true }))).start();
    }, [anims]);
    const enter = (i) => ({
        opacity: anims[i],
        transform: [{ translateY: anims[i].interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) }],
    });

    useEffect(() => {
        if (!c || user?.isGuest) {
            return;
        }
        let mounted = true;
        Promise.resolve().then(() => {
            if (mounted) setLoadingInvoices(true);
        });
        const params = {
            page: invoicesPage,
            limit: INVOICES_PAGE_SIZE,
        };
        const numericId = Number(c.id);
        if (Number.isFinite(numericId) && numericId > 0) {
            params.customer_id = numericId;
        } else {
            params.search = phone10(c.phone) || c.name || '';
        }
        if (invoiceStatus !== 'all') {
            params.status = invoiceStatus;
        }

        salesService
            .getSales(params, { useCache: false })
            .then((res) => {
                if (!mounted) return;
                if (res?.status && res?.data) {
                    const list = Array.isArray(res.data) ? res.data : res.data.sales || [];
                    const mapped = list.map((sale, idx) => ({
                        id: sale.id ?? idx,
                        no: sale.invoice_number || `#${sale.id}`,
                        date: sale.sale_date || sale.date || '',
                        amount: parseFloat(sale.total_amount ?? sale.grand_total ?? 0) || 0,
                        status: String(sale.status || sale.payment_status || 'Paid').replace(/^\w/, (ch) => ch.toUpperCase()),
                        raw: sale,
                    }));
                    setRecentInvoices(mapped);
                    const total =
                        res.data.total_rows !== undefined ? Number(res.data.total_rows) : mapped.length;
                    const tPages =
                        res.data.total_pages !== undefined
                            ? Number(res.data.total_pages)
                            : Math.max(1, Math.ceil(total / INVOICES_PAGE_SIZE));
                    setInvoicesTotalRows(total);
                    setInvoicesTotalPages(Math.max(1, tPages));
                } else {
                    setRecentInvoices([]);
                    setInvoicesTotalRows(0);
                    setInvoicesTotalPages(1);
                }
            })
            .catch(() => {})
            .finally(() => {
                if (mounted) setLoadingInvoices(false);
            });

        return () => {
            mounted = false;
        };
    }, [c, user?.isGuest, invoicesPage, invoiceStatus]);

    if (!c) {
        return (
            <View style={s.screen}>
                <Header title="Customer" onBack={() => navigation.goBack()} />
                <Text style={s.missing}>Customer not found.</Text>
            </View>
        );
    }

    const st = statusStyle(c.status);
    const call = () => {
        const p = phone10(c.phone);
        if (!p) return Alert.alert('No phone', 'This customer does not have a phone number.');
        Linking.openURL(`tel:${p}`).catch(() => {});
    };
    const wa = () => {
        const p = phone10(c.phone);
        if (!p) return Alert.alert('No phone', 'This customer does not have a phone number.');
        const firm = user?.business_name || 'BillBook';
        const text = `Hello ${c.name}, this is ${firm}.`;
        Linking.openURL(`https://wa.me/91${p}?text=${encodeURIComponent(text)}`).catch(() =>
            Alert.alert('WhatsApp', 'Could not open WhatsApp on this device.')
        );
    };
    const share = () =>
        Share.share({ message: `${c.name}\n${c.phone || '—'}\n${c.email || ''}\nSales: ${money(c.totalSales)}` });

    const newInvoice = () => {
        navigation.navigate('CreateSale', { customer: c });
    };

    return (
        <View style={s.screen}>
            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 120 + insets.bottom }}>
                <Header
                    title={c.name}
                    subtitle="Customer profile"
                    bottomSpace={28}
                    onBack={() => navigation.goBack()}
                    actions={[{ icon: 'share-social-outline', onPress: share }]}
                />

                <View style={s.body}>
                    {/* Summary */}
                    <Animated.View style={[s.card, enter(0)]}>
                        <View style={s.topRow}>
                            <View style={s.avatarBig}>
                                <Text style={s.avatarBigText}>{c.name.slice(0, 1).toUpperCase()}</Text>
                            </View>
                            <View style={{ flex: 1 }}>
                                <Text style={s.name} numberOfLines={1}>{c.name}</Text>
                                <Text style={s.phone}>{c.phone || '—'}{c.email ? ` · ${c.email}` : ''}</Text>
                            </View>
                            <View style={[s.badge, { backgroundColor: st.bg }]}>
                                <View style={[s.badgeDot, { backgroundColor: st.fg }]} />
                                <Text style={[s.badgeText, { color: st.fg }]}>{c.status}</Text>
                            </View>
                        </View>

                        <View style={s.metaRow}>
                            <View style={s.metaCol}>
                                <Text style={s.metaLabel}>Total sales</Text>
                                <Text style={[s.metaValue, { color: colors.success }]}>{money(c.totalSales)}</Text>
                            </View>
                            <View style={s.metaCol}>
                                <Text style={s.metaLabel}>Invoices</Text>
                                <Text style={s.metaValue}>{c.invoices}</Text>
                            </View>
                            <View style={s.metaCol}>
                                <Text style={s.metaLabel}>Outstanding</Text>
                                <Text style={[s.metaValue, c.outstanding > 0 && { color: colors.danger }]}>
                                    {money(c.outstanding)}
                                </Text>
                            </View>
                        </View>
                    </Animated.View>

                    {/* Contact info */}
                    <Animated.View style={[s.card, enter(1)]}>
                        <Text style={s.sectionTitle}>Contact</Text>
                        <InfoRow label="Phone" value={c.phone || '—'} icon="call-outline" />
                        <InfoRow label="Email" value={c.email || '—'} icon="mail-outline" />
                        <InfoRow label="Address" value={c.address || '—'} icon="location-outline" />
                        <InfoRow label="GSTIN" value={c.gstin || '—'} icon="business-outline" />
                        <InfoRow label="Last invoice" value={c.lastInvoice || '—'} icon="calendar-outline" />
                    </Animated.View>

                    {/* Recent invoices */}
                    <Animated.View style={[s.card, enter(2)]}>
                        <View style={s.itemsHead}>
                            <Text style={s.sectionTitle}>Recent invoices</Text>
                            <Pressable hitSlop={8} onPress={() => navigation.navigate('Main', { screen: 'Invoices' })}>
                                <Text style={s.seeAll}>See all</Text>
                            </Pressable>
                        </View>

                        {!user?.isGuest ? (
                            <View style={s.statusChipsRow}>
                                {INVOICE_STATUS_FILTERS.map((sf) => {
                                    const active = invoiceStatus === sf.key;
                                    return (
                                        <Pressable
                                            key={sf.key}
                                            onPress={() => {
                                                setInvoiceStatus(sf.key);
                                                setInvoicesPage(1);
                                            }}
                                            style={[s.statusChip, active && s.statusChipActive]}
                                        >
                                            <Text style={[s.statusChipText, active && s.statusChipTextActive]}>
                                                {sf.label}
                                            </Text>
                                        </Pressable>
                                    );
                                })}
                            </View>
                        ) : null}

                        {loadingInvoices ? (
                            <ActivityIndicator size="small" color={colors.orange} style={{ marginVertical: 14 }} />
                        ) : recentInvoices.length === 0 ? (
                            <Text style={s.notes}>No invoices found for this customer yet.</Text>
                        ) : (
                            <>
                                {recentInvoices.map((inv, idx) => {
                                    const stI = statusStyle(inv.status);
                                    return (
                                        <Pressable
                                            key={`${inv.id}-${idx}`}
                                            style={[s.invRow, idx > 0 && s.invBorder]}
                                            onPress={() =>
                                                navigation.navigate('InvoiceDetail', {
                                                    invoice: {
                                                        id: inv.id,
                                                        no: inv.no,
                                                        date: inv.date,
                                                        customer: c.name,
                                                        phone: c.phone,
                                                        status: inv.status,
                                                        amount: inv.amount,
                                                        items: Array.isArray(inv.raw?.items)
                                                            ? inv.raw.items
                                                            : [{ name: 'Item', qty: 1, rate: inv.amount, amount: inv.amount }],
                                                        raw: inv.raw,
                                                    },
                                                })
                                            }
                                        >
                                            <View style={s.itemIcon}>
                                                <Ionicons name="document-text-outline" size={18} color={colors.blue} />
                                            </View>
                                            <View style={{ flex: 1 }}>
                                                <Text style={s.invNo}>{inv.no}</Text>
                                                <Text style={s.invDate}>{inv.date}</Text>
                                            </View>
                                            <View style={{ alignItems: 'flex-end' }}>
                                                <Text style={s.invAmt}>{money(inv.amount)}</Text>
                                                <View style={[s.badge, { backgroundColor: stI.bg, marginTop: 4 }]}>
                                                    <Text style={[s.badgeText, { color: stI.fg }]}>{inv.status}</Text>
                                                </View>
                                            </View>
                                        </Pressable>
                                    );
                                })}
                                <PaginationBar
                                    compact
                                    page={invoicesPage}
                                    totalPages={invoicesTotalPages}
                                    totalRows={invoicesTotalRows}
                                    pageSize={INVOICES_PAGE_SIZE}
                                    currentCount={recentInvoices.length}
                                    onPageChange={setInvoicesPage}
                                    loading={loadingInvoices}
                                />
                            </>
                        )}
                    </Animated.View>

                    {/* Notes */}
                    <Animated.View style={[s.card, enter(3)]}>
                        <Text style={s.sectionTitle}>Notes</Text>
                        <Text style={s.notes}>
                            {c.notes ? c.notes : 'No notes added for this customer.'}
                        </Text>
                    </Animated.View>
                </View>
            </ScrollView>

            {/* Bottom action bar */}
            <View style={[s.bar, { paddingBottom: Math.max(insets.bottom, 12) }]}>
                <Pressable style={s.iconBtn} onPress={call}>
                    <Ionicons name="call-outline" size={20} color={colors.blue} />
                </Pressable>
                <Pressable style={s.iconBtn} onPress={wa}>
                    <Ionicons name="logo-whatsapp" size={20} color={colors.success} />
                </Pressable>
                <Pressable style={{ flex: 1 }} onPress={newInvoice}>
                    {({ pressed }) => (
                        <LinearGradient
                            colors={colors.gradientOrange}
                            start={{ x: 0, y: 0 }}
                            end={{ x: 1, y: 1 }}
                            style={[s.primaryBtn, pressed && { opacity: 0.9, transform: [{ scale: 0.98 }] }]}
                        >
                            <Ionicons name="add" size={19} color="#fff" />
                            <Text style={s.primaryText}>New Sale</Text>
                        </LinearGradient>
                    )}
                </Pressable>
            </View>
        </View>
    );
}

function InfoRow({ label, value, icon }) {
    return (
        <View style={s.infoRow}>
            <View style={s.infoIcon}>
                <Ionicons name={icon} size={16} color={colors.blue} />
            </View>
            <View style={{ flex: 1 }}>
                <Text style={s.infoLabel}>{label}</Text>
                <Text style={s.infoValue}>{value}</Text>
            </View>
        </View>
    );
}

const shadow = {
    shadowColor: colors.navy, shadowOpacity: 0.07, shadowRadius: 14,
    shadowOffset: { width: 0, height: 5 }, elevation: 3,
};

const s = StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.bg },
    missing: { fontFamily: fonts.medium, fontSize: 15, color: colors.muted, textAlign: 'center', marginTop: 40 },
    body: { paddingHorizontal: 16, marginTop: -28 },

    card: { backgroundColor: colors.card, borderRadius: 20, padding: 16, marginBottom: 12, ...shadow },
    sectionTitle: { fontFamily: fonts.bold, fontSize: 15, color: colors.navy },

    topRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    avatarBig: { width: 56, height: 56, borderRadius: 28, backgroundColor: '#E8EEF7', alignItems: 'center', justifyContent: 'center' },
    avatarBigText: { fontFamily: fonts.extrabold, fontSize: 22, color: colors.blue },
    name: { fontFamily: fonts.bold, fontSize: 18, color: colors.navy },
    phone: { fontFamily: fonts.medium, fontSize: 12.5, color: colors.muted, marginTop: 2 },
    badge: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
    badgeDot: { width: 6, height: 6, borderRadius: 3 },
    badgeText: { fontFamily: fonts.bold, fontSize: 11 },

    metaRow: { flexDirection: 'row', marginTop: 14, paddingTop: 14, borderTopWidth: 1, borderTopColor: '#EEF1F6' },
    metaCol: { flex: 1 },
    metaLabel: { fontFamily: fonts.medium, fontSize: 11.5, color: colors.muted },
    metaValue: { fontFamily: fonts.bold, fontSize: 13.5, color: colors.navy, marginTop: 3 },

    infoRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 12 },
    infoIcon: { width: 32, height: 32, borderRadius: 10, backgroundColor: '#EEF3FA', alignItems: 'center', justifyContent: 'center' },
    infoLabel: { fontFamily: fonts.medium, fontSize: 11, color: colors.muted },
    infoValue: { fontFamily: fonts.semibold, fontSize: 13.5, color: colors.navy, marginTop: 1 },

    itemsHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
    seeAll: { color: colors.orange, fontFamily: fonts.bold, fontSize: 12.5 },
    statusChipsRow: { flexDirection: 'row', gap: 8, marginTop: 4, marginBottom: 8 },
    statusChip: { paddingHorizontal: 11, paddingVertical: 5, borderRadius: 999, borderWidth: 1, borderColor: colors.border, backgroundColor: '#F8FAFC' },
    statusChipActive: { backgroundColor: colors.navy, borderColor: colors.navy },
    statusChipText: { fontFamily: fonts.semibold, fontSize: 11.5, color: colors.navy },
    statusChipTextActive: { color: '#fff' },
    invRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12 },
    invBorder: { borderTopWidth: 1, borderTopColor: '#EEF1F6' },
    itemIcon: { width: 38, height: 38, borderRadius: 12, backgroundColor: '#EEF3FA', alignItems: 'center', justifyContent: 'center' },
    invNo: { fontFamily: fonts.bold, fontSize: 13.5, color: colors.navy },
    invDate: { fontFamily: fonts.medium, fontSize: 11.5, color: colors.muted, marginTop: 2 },
    invAmt: { fontFamily: fonts.extrabold, fontSize: 13.5, color: colors.navy },

    notes: { fontFamily: fonts.medium, fontSize: 13, color: colors.slate, lineHeight: 20, marginTop: 8 },

    bar: {
        position: 'absolute', left: 0, right: 0, bottom: 0,
        flexDirection: 'row', alignItems: 'center', gap: 10,
        paddingHorizontal: 16, paddingTop: 12,
        backgroundColor: 'rgba(255,255,255,0.98)',
        borderTopWidth: 1, borderTopColor: '#EEF1F6',
    },
    iconBtn: { width: 50, height: 50, borderRadius: 15, borderWidth: 1, borderColor: colors.border, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
    primaryBtn: { height: 50, borderRadius: 15, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
    primaryText: { fontFamily: fonts.bold, fontSize: 15, color: '#fff' },
});
