import React, { useEffect, useState } from 'react';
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
import { InvoicePreviewModal } from '../components/InvoicePreviewModal';
import { useAuth } from '../context/AuthContext';
import { salesService } from '../services/salesService';
import { dispatchInvoiceWhatsApp } from '../utils/whatsappDispatch';
import {
    DEFAULT_INVOICE_PREFS,
    getLocalInvoicePrefs,
    loadMergedInvoicePrefs,
} from '../utils/invoicePreferences';
import { colors, fonts } from '../theme';

const FALLBACK_BUSINESS = { firm: 'Vision Technolabs', owner: 'Ravi', mobile: '+91 8160348894' };

const money = (n) => {
    const [i, d] = Number(n || 0).toFixed(2).split('.');
    const last3 = i.slice(-3);
    const rest = i.slice(0, -3);
    const grouped = rest ? `${rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',')},${last3}` : last3;
    return `Rs. ${grouped}.${d}`;
};

const phone10 = (p) => String(p || '').replace(/\D/g, '').slice(-10);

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

export default function InvoiceDetailScreen({ navigation, route }) {
    const initialInv = route?.params?.invoice ?? null;
    const insets = useSafeAreaInsets();
    const { user } = useAuth();
    const isGuest = Boolean(user?.isGuest);

    const [inv, setInv] = useState(initialInv);
    const [sendingWa, setSendingWa] = useState(false);
    const [prefs, setPrefs] = useState(DEFAULT_INVOICE_PREFS);
    const [previewVisible, setPreviewVisible] = useState(Boolean(route?.params?.openPreview));

    const [anims] = useState(() => [0, 1, 2, 3, 4].map(() => new Animated.Value(0)));
    useEffect(() => {
        Animated.stagger(
            80,
            anims.map((a) => Animated.timing(a, { toValue: 1, duration: 380, useNativeDriver: true }))
        ).start();
    }, [anims]);

    useEffect(() => {
        let mounted = true;
        const loader = isGuest ? getLocalInvoicePrefs() : loadMergedInvoicePrefs({ bypassCache: false });
        loader.then((loaded) => {
            if (mounted && loaded) setPrefs(loaded);
        });
        return () => {
            mounted = false;
        };
    }, [isGuest]);

    // Fetch full sale detail from backend (items, address, pdf url, signature)
    const saleIdForDetail = initialInv?.id;
    useEffect(() => {
        if (isGuest || !saleIdForDetail) return;
        let mounted = true;
        salesService
            .getSaleDetail(saleIdForDetail, { useCache: false })
            .then((res) => {
                if (!mounted || !res?.status || !res?.data) return;
                const sData = res.data;
                const rawStatus = String(sData.status || sData.payment_status || 'paid').toLowerCase();
                const statusLabel =
                    rawStatus === 'pending' ? 'Pending' : rawStatus === 'cancelled' ? 'Cancelled' : 'Paid';
                const normalizedItems = Array.isArray(sData.items)
                    ? sData.items.map((it) => {
                          const qty = Number(it.quantity ?? it.qty ?? 1) || 1;
                          const rate = Number(it.unit_price ?? it.price ?? it.rate ?? 0) || 0;
                          return {
                              product_id: it.product_id,
                              product_name: it.product_name || it.name,
                              name: it.product_name || it.name || `Item #${it.product_id || ''}`,
                              qty,
                              quantity: qty,
                              rate,
                              unit_price: rate,
                              discount: Number(it.discount_amount ?? it.discount ?? 0) || 0,
                              discount_amount: Number(it.discount_amount ?? it.discount ?? 0) || 0,
                              amount: Number(it.line_total ?? it.amount ?? rate * qty) || 0,
                              line_total: Number(it.line_total ?? it.amount ?? rate * qty) || 0,
                          };
                      })
                    : initialInv?.items || [];

                    setInv({
                        ...initialInv,
                        ...sData,
                        id: sData.id || initialInv.id,
                        no: String(sData.invoice_number || initialInv.no || sData.id),
                        date: sData.sale_date || initialInv.date || '',
                        customer: sData.customer_name || initialInv.customer || 'Walk-in Customer',
                        phone: sData.customer_phone || initialInv.phone || '',
                        status: statusLabel,
                        items: normalizedItems,
                        amount: parseFloat(sData.grand_total ?? sData.total_amount ?? initialInv.amount ?? 0) || 0,
                    });

                    if (sData.invoice_settings || sData.signature_url !== undefined) {
                        const srv = sData.invoice_settings || {};
                        const tid = Number(srv.template_id);
                        setPrefs((prev) => ({
                            ...prev,
                            ...(Number.isFinite(tid) && tid >= 1 && tid <= 6 ? { templateId: tid } : {}),
                            ...(srv.primary_color ? { primaryColor: srv.primary_color } : {}),
                            ...(srv.accent_color ? { accentColor: srv.accent_color } : {}),
                            ...(sData.signature_url ? { signatureUrl: sData.signature_url } : {}),
                        }));
                    }
            })
            .catch(() => {});
        return () => {
            mounted = false;
        };
    }, [isGuest, saleIdForDetail, initialInv]);

    const enter = (i) => ({
        opacity: anims[i],
        transform: [{ translateY: anims[i].interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) }],
    });

    if (!inv) {
        return (
            <View style={s.screen}>
                <Header title="Invoice" onBack={() => navigation.goBack()} />
                <Text style={s.missing}>Invoice not found.</Text>
            </View>
        );
    }

    const items = Array.isArray(inv.items) ? inv.items : [];
    const status = inv.status || 'Paid';
    const bizFirm = user?.business_name || user?.businessName || FALLBACK_BUSINESS.firm;
    const bizOwner = user?.owner_name || user?.name || FALLBACK_BUSINESS.owner;
    const bizMobile = user?.mobile || user?.phone || FALLBACK_BUSINESS.mobile;

    const st = statusStyle(status);
    const lineGrossTotal = items.reduce(
        (sum, it) => sum + (Number(it?.rate ?? it?.unit_price ?? 0) || 0) * (Number(it?.qty ?? it?.quantity ?? 1) || 1),
        0
    );
    const lineNetTotal = items.reduce(
        (sum, it) => sum + (Number(it?.amount ?? it?.line_total ?? 0) || 0),
        0
    );
    const lineDiscountTotal = items.reduce(
        (sum, it) => sum + (Number(it?.discount_amount ?? it?.discount ?? 0) || 0),
        0
    );
    const serverSubtotal = Number(inv.subtotal ?? 0) || 0;
    const serverDiscount = Number(inv.discount_amount ?? inv.discount ?? 0) || 0;
    const serverGrand = Number(inv.grand_total ?? inv.amount ?? 0) || 0;

    const discount = serverDiscount > 0 ? serverDiscount : lineDiscountTotal;
    const subtotal =
        serverSubtotal > 0
            ? serverSubtotal
            : lineGrossTotal > 0
            ? lineGrossTotal
            : lineNetTotal + discount;
    const grand = serverGrand > 0 ? serverGrand : Math.max(0, subtotal - discount);
    const paid = status === 'Paid' ? grand : 0;
    const balance = grand - paid;

    const previewSale = {
        id: inv.id,
        invoice_number: inv.invoice_number || inv.no || String(inv.id || '001'),
        sale_date: inv.sale_date || inv.date || 'Today',
        payment_mode: inv.payment_mode || inv.payment || 'Cash / UPI',
        status,
        customer_name: inv.customer_name || inv.customer || 'Walk-in Customer',
        customer_phone: inv.customer_phone || inv.phone || '',
        customer_address: inv.customer_address || '',
        subtotal,
        discount_amount: discount,
        grand_total: grand,
        notes: inv.notes || '',
        items: items.map((it, idx) => ({
            product_id: it.product_id || idx + 1,
            product_name: it.product_name || it.name || `Item ${idx + 1}`,
            quantity: it.quantity ?? it.qty ?? 1,
            unit_price: it.unit_price ?? it.rate ?? it.price ?? 0,
            discount: it.discount_amount ?? it.discount ?? 0,
            line_total: it.line_total ?? it.amount ?? 0,
        })),
    };

    const sendWhatsApp = () => {
        dispatchInvoiceWhatsApp({
            saleId: inv.id,
            invoiceNo: inv.invoice_number || inv.no,
            customerName: inv.customer_name || inv.customer,
            customerPhone: inv.customer_phone || inv.phone,
            amountText: money(grand),
            pdfUrl: inv.invoice_pdf_url || inv.print_invoice_url,
            isGuest,
            onStart: () => setSendingWa(true),
            onDone: () => setSendingWa(false),
        });
    };

    const callCustomer = () => Linking.openURL(`tel:${phone10(inv.phone)}`).catch(() => {});

    const shareInvoice = () => {
        const lines = items
            .map((it, i) => `${i + 1}. ${it?.name}  ${it?.qty} x ${money(it?.rate ?? 0)} = ${money(it?.amount ?? 0)}`)
            .join('\n');
        Share.share({
            message:
                `Invoice ${inv.no}\nDate: ${inv.date}\nCustomer: ${inv.customer} (${inv.phone})\n\n` +
                `${lines}\n\nGrand Total: ${money(grand)}\nStatus: ${status}\n\n${bizFirm}`,
        });
    };

    const confirmDelete = () =>
        Alert.alert('Delete invoice?', `${inv.no} will be removed permanently.`, [
            { text: 'Cancel', style: 'cancel' },
            {
                text: 'Delete',
                style: 'destructive',
                onPress: async () => {
                    if (!isGuest && inv.id) {
                        try {
                            const res = await salesService.deleteSale(inv.id);
                            if (!res?.status) {
                                Alert.alert('Delete Failed', res?.message || 'Could not delete invoice.');
                                return;
                            }
                        } catch (err) {
                            Alert.alert('Error', err?.message || 'Failed to delete invoice.');
                            return;
                        }
                    }
                    try {
                        navigation.navigate('Main', { screen: 'Invoices', params: { deletedId: inv.id } });
                    } catch {
                        navigation.goBack();
                    }
                },
            },
        ]);

    return (
        <View style={s.screen}>
            <ScrollView
                showsVerticalScrollIndicator={false}
                contentContainerStyle={{ paddingBottom: 120 + insets.bottom }}
            >
                <Header
                    title={String(inv.no ?? 'Invoice')}
                    subtitle={`Sale invoice · ${inv.date ?? ''}`}
                    bottomSpace={28}
                    onBack={() => navigation.goBack()}
                    actions={[
                        { icon: 'eye-outline', onPress: () => setPreviewVisible(true) },
                        { icon: 'share-social-outline', onPress: shareInvoice },
                    ]}
                />

                <View style={s.body}>
                    {/* Quick Generated Output Preview Banner */}
                    <Pressable style={s.previewBanner} onPress={() => setPreviewVisible(true)}>
                        <View style={s.previewBannerIcon}>
                            <Ionicons name="document-text-outline" size={18} color={colors.orangeDark} />
                        </View>
                        <View style={{ flex: 1 }}>
                            <Text style={s.previewBannerTitle}>Preview Generated Invoice</Text>
                            <Text style={s.previewBannerSub}>View formatted invoice output</Text>
                        </View>
                        <Ionicons name="chevron-forward" size={18} color={colors.navy} />
                    </Pressable>

                    {/* Summary */}
                    <Animated.View style={[s.card, enter(0)]}>
                        <View style={s.topRow}>
                            <View style={{ flex: 1 }}>
                                <Text style={s.label}>GRAND TOTAL</Text>
                                <Text style={s.grand} numberOfLines={1} adjustsFontSizeToFit>
                                    {money(grand)}
                                </Text>
                            </View>
                            <View style={[s.badge, { backgroundColor: st.bg }]}>
                                <View style={[s.badgeDot, { backgroundColor: st.fg }]} />
                                <Text style={[s.badgeText, { color: st.fg }]}>{status}</Text>
                            </View>
                        </View>

                        <View style={s.metaRow}>
                            <View style={s.metaCol}>
                                <Text style={s.metaLabel}>Invoice date</Text>
                                <Text style={s.metaValue}>{inv.date ?? '—'}</Text>
                            </View>
                            <View style={s.metaCol}>
                                <Text style={s.metaLabel}>Items sold</Text>
                                <Text style={s.metaValue}>{items.length}</Text>
                            </View>
                            {/* <View style={s.metaCol}>
                                <Text style={s.metaLabel}>Balance due</Text>
                                <Text style={[s.metaValue, balance > 0 && { color: colors.danger }]}>
                                    {money(balance)}
                                </Text>
                            </View> */}
                        </View>
                    </Animated.View>

                    {/* Customer */}
                    <Animated.View style={[s.card, enter(1)]}>
                        <Text style={s.sectionTitle}>Customer</Text>
                        <View style={s.custRow}>
                            <View style={s.avatar}>
                                <Text style={s.avatarText}>
                                    {String(inv.customer ?? '?').slice(0, 1).toUpperCase()}
                                </Text>
                            </View>
                            <View style={{ flex: 1 }}>
                                <Text style={s.custName} numberOfLines={1}>
                                    {inv.customer ?? '—'}
                                </Text>
                                <Text style={s.custPhone}>{inv.phone ?? '—'}</Text>
                            </View>
                            <Pressable style={[s.roundBtn, { backgroundColor: '#E8EEF7' }]} onPress={callCustomer}>
                                <Ionicons name="call-outline" size={18} color={colors.blue} />
                            </Pressable>
                            <Pressable style={[s.roundBtn, { backgroundColor: '#E7F7EE' }]} onPress={sendWhatsApp}>
                                <Ionicons name="logo-whatsapp" size={19} color={colors.success} />
                            </Pressable>
                        </View>
                    </Animated.View>

                    {/* Items */}
                    <Animated.View style={[s.card, enter(2)]}>
                        <View style={s.itemsHead}>
                            <Text style={s.sectionTitle}>Items sold</Text>
                            <Text style={s.countPill}>{items.length}</Text>
                        </View>

                        {items.map((it, idx) => (
                            <View key={`${it?.name ?? 'item'}-${idx}`} style={[s.itemRow, idx > 0 && s.itemRowBorder]}>
                                <View style={s.itemIcon}>
                                    <Ionicons name="cube-outline" size={18} color={colors.blue} />
                                </View>
                                <View style={{ flex: 1 }}>
                                    <Text style={s.itemName}>{it?.name ?? 'Item'}</Text>
                                    <Text style={s.itemSub}>
                                        {it?.qty ?? 0} × {money(it?.rate ?? 0)}
                                        {Number(it?.discount_amount ?? it?.discount ?? 0) > 0
                                            ? `  ·  Disc: -${money(it.discount_amount ?? it.discount)}`
                                            : ''}
                                    </Text>
                                </View>
                                <Text style={s.itemAmount}>{money(it?.amount ?? 0)}</Text>
                            </View>
                        ))}
                    </Animated.View>

                    {/* Payment summary */}
                    <Animated.View style={[s.card, enter(3)]}>
                        <Text style={s.sectionTitle}>Payment summary</Text>
                        <View style={s.sumRow}>
                            <Text style={s.sumLabel}>Subtotal</Text>
                            <Text style={s.sumValue}>{money(subtotal)}</Text>
                        </View>
                        <View style={s.sumRow}>
                            <Text style={s.sumLabel}>Discount</Text>
                            <Text style={s.sumValue}>- {money(discount)}</Text>
                        </View>
                        <View style={[s.sumRow, s.sumTotal]}>
                            <Text style={s.grandLabel}>Grand Total</Text>
                            <Text style={s.grandValue}>{money(grand)}</Text>
                        </View>
                        <View style={s.sumRow}>
                            <Text style={s.sumLabel}>Amount paid</Text>
                            <Text style={[s.sumValue, { color: colors.success }]}>{money(paid)}</Text>
                        </View>
                        {/* <View style={s.sumRow}>
                            <Text style={s.sumLabel}>Balance due</Text>
                            <Text style={[s.sumValue, balance > 0 && { color: colors.danger }]}>{money(balance)}</Text>
                        </View> */}
                    </Animated.View>

                    {/* Billed by */}
                    <Animated.View style={[s.card, enter(4)]}>
                        <Text style={s.sectionTitle}>Billed by</Text>
                        <View style={s.sumRow}>
                            <Text style={s.sumLabel}>Firm</Text>
                            <Text style={s.sumValue}>{bizFirm}</Text>
                        </View>
                        <View style={s.sumRow}>
                            <Text style={s.sumLabel}>Owner</Text>
                            <Text style={s.sumValue}>{bizOwner}</Text>
                        </View>
                        <View style={s.sumRow}>
                            <Text style={s.sumLabel}>Mobile</Text>
                            <Text style={s.sumValue}>{bizMobile}</Text>
                        </View>
                    </Animated.View>
                </View>
            </ScrollView>

            {/* Bottom action bar */}
            <View style={[s.bar, { paddingBottom: Math.max(insets.bottom, 12) }]}>
                <Pressable style={s.deleteBtn} onPress={confirmDelete}>
                    <Ionicons name="trash-outline" size={20} color={colors.danger} />
                </Pressable>

                <Pressable style={s.pdfBtn} onPress={() => setPreviewVisible(true)}>
                    <Ionicons name="eye-outline" size={18} color={colors.navy} />
                    <Text style={s.pdfText}>Preview</Text>
                </Pressable>

                <Pressable style={{ flex: 1.4 }} onPress={sendWhatsApp} disabled={sendingWa}>
                    {({ pressed }) => (
                        <LinearGradient
                            colors={['#22C55E', '#16A34A']}
                            start={{ x: 0, y: 0 }}
                            end={{ x: 1, y: 1 }}
                            style={[s.waBtn, (pressed || sendingWa) && { opacity: 0.88, transform: [{ scale: 0.98 }] }]}
                        >
                            {sendingWa ? (
                                <ActivityIndicator color="#fff" size="small" />
                            ) : (
                                <>
                                    <Ionicons name="logo-whatsapp" size={19} color="#fff" />
                                    <Text style={s.waText}>WhatsApp</Text>
                                </>
                            )}
                        </LinearGradient>
                    )}
                </Pressable>
            </View>

            <InvoicePreviewModal
                visible={previewVisible}
                onClose={() => setPreviewVisible(false)}
                sale={previewSale}
                initialPrefs={prefs}
                businessInfo={user}
                isGuest={isGuest}
                startCustomizing={false}
                allowCustomize={false}
                pdfUrl={inv.invoice_pdf_url || inv.print_invoice_url || ''}
                onSaved={(updated) => setPrefs(updated)}
            />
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
    missing: { fontFamily: fonts.medium, fontSize: 15, color: colors.muted, textAlign: 'center', marginTop: 40 },
    body: { paddingHorizontal: 16, marginTop: -28 },
    previewBanner: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        backgroundColor: '#FFF7ED',
        borderWidth: 1,
        borderColor: '#FED7AA',
        borderRadius: 18,
        padding: 12,
        marginBottom: 12,
        ...shadow,
    },
    previewBannerIcon: {
        width: 36,
        height: 36,
        borderRadius: 11,
        backgroundColor: '#FFEDD5',
        alignItems: 'center',
        justifyContent: 'center',
    },
    previewBannerTitle: { fontFamily: fonts.bold, fontSize: 13.5, color: colors.navy },
    previewBannerSub: { fontFamily: fonts.medium, fontSize: 11.5, color: colors.muted, marginTop: 1 },

    card: { backgroundColor: colors.card, borderRadius: 20, padding: 16, marginBottom: 12, ...shadow },
    topRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 },
    label: { fontFamily: fonts.bold, fontSize: 11, color: colors.muted, letterSpacing: 1 },
    grand: { fontFamily: fonts.extrabold, fontSize: 28, color: colors.navy, marginTop: 4 },
    badge: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999 },
    badgeDot: { width: 7, height: 7, borderRadius: 4 },
    badgeText: { fontFamily: fonts.bold, fontSize: 12 },

    metaRow: { flexDirection: 'row', marginTop: 16, paddingTop: 14, borderTopWidth: 1, borderTopColor: '#EEF1F6', gap: 8 },
    metaCol: { flex: 1 },
    metaLabel: { fontFamily: fonts.medium, fontSize: 11, color: colors.muted },
    metaValue: { fontFamily: fonts.bold, fontSize: 13.5, color: colors.navy, marginTop: 3 },

    sectionTitle: { fontFamily: fonts.bold, fontSize: 15, color: colors.navy, marginBottom: 10 },
    custRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    avatar: { width: 42, height: 42, borderRadius: 14, backgroundColor: '#E8EEF7', alignItems: 'center', justifyContent: 'center' },
    avatarText: { fontFamily: fonts.extrabold, fontSize: 17, color: colors.navy },
    custName: { fontFamily: fonts.bold, fontSize: 15, color: colors.navy },
    custPhone: { fontFamily: fonts.medium, fontSize: 12.5, color: colors.muted, marginTop: 2 },
    roundBtn: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },

    itemsHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 },
    countPill: { fontFamily: fonts.bold, fontSize: 12, color: colors.navy, backgroundColor: '#EEF1F6', paddingHorizontal: 10, paddingVertical: 3, borderRadius: 999 },
    itemRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10 },
    itemRowBorder: { borderTopWidth: 1, borderTopColor: '#EEF1F6' },
    itemIcon: { width: 36, height: 36, borderRadius: 11, backgroundColor: '#EEF3FA', alignItems: 'center', justifyContent: 'center' },
    itemName: { fontFamily: fonts.bold, fontSize: 14, color: colors.navy },
    itemSub: { fontFamily: fonts.medium, fontSize: 12, color: colors.muted, marginTop: 2 },
    itemAmount: { fontFamily: fonts.extrabold, fontSize: 14.5, color: colors.navy },

    sumRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6 },
    sumLabel: { fontFamily: fonts.medium, fontSize: 13.5, color: colors.muted },
    sumValue: { fontFamily: fonts.bold, fontSize: 13.5, color: colors.navy },
    sumTotal: { marginTop: 6, paddingTop: 10, borderTopWidth: 1, borderTopColor: '#EEF1F6' },
    grandLabel: { fontFamily: fonts.bold, fontSize: 15, color: colors.navy },
    grandValue: { fontFamily: fonts.extrabold, fontSize: 16.5, color: colors.navy },

    bar: { position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingTop: 10, backgroundColor: 'rgba(255,255,255,0.98)', borderTopWidth: 1, borderTopColor: '#EEF1F6' },
    deleteBtn: { width: 48, height: 48, borderRadius: 14, backgroundColor: '#FDECEC', alignItems: 'center', justifyContent: 'center' },
    pdfBtn: { flex: 0.9, height: 48, borderRadius: 14, backgroundColor: '#EEF3FA', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
    pdfText: { fontFamily: fonts.bold, fontSize: 14, color: colors.navy },
    waBtn: { height: 48, borderRadius: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
    waText: { fontFamily: fonts.bold, fontSize: 14.5, color: '#fff' },
});
