import React, { useState } from 'react';
import {
    Alert,
    Linking,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import Header from '../components/Header';
import { useAuth } from '../context/AuthContext';
import { colors, fonts } from '../theme';

// ─────────────────────────────────────────────────────────────
// Plans — edit prices & features here
// Prices are in INR (₹). Yearly = per-month price billed annually.
// ─────────────────────────────────────────────────────────────
const COMPANY = {
    phone: '+918128966157',
    whatsapp: '918128966157',
    email: 'contact@visiontechnolabs.com',
    contactUrl: 'https://visiontechnolabs.com/contact',
};

const PLANS = [
    {
        key: 'starter',
        name: 'Starter',
        tagline: 'For new shops & solo owners',
        monthly: 199,
        yearly: 1990,
        features: [
            '1 business / shop',
            'Unlimited GST invoices',
            'Up to 100 customers',
            'WhatsApp invoice sharing',
            'Basic reports',
        ],
    },
    {
        key: 'growth',
        name: 'Growth',
        tagline: 'For growing retail & wholesale',
        monthly: 499,
        yearly: 4990,
        featured: true,
        features: [
            'Up to 3 branches',
            'Unlimited customers & items',
            'Multi-tenant inventory sync',
            'GST & stock reports',
            'Priority WhatsApp support',
        ],
    },
    {
        key: 'business',
        name: 'Business',
        tagline: 'For multi-branch businesses',
        monthly: 999,
        yearly: 9990,
        features: [
            'Unlimited branches',
            'Advanced inventory & POS',
            'Staff accounts & roles',
            'Custom invoice branding',
            'Dedicated account manager',
        ],
    },
];

const open = async (url) => {
    try {
        await Linking.openURL(url);
    } catch {
        Alert.alert('Unable to open', 'No app is available to handle this action.');
    }
};

const inr = (n) => `₹${n.toLocaleString('en-IN')}`;

export default function SubscriptionsScreen() {
    const { user } = useAuth();
    const [billing, setBilling] = useState('monthly'); // 'monthly' | 'yearly'

    const choosePlan = (plan) => {
        const price = billing === 'monthly' ? plan.monthly : plan.yearly;
        const cycle = billing === 'monthly' ? 'per month' : 'per year';
        const msg =
            `Hi, I'd like to subscribe to the billbook24 ${plan.name} plan ` +
            `(${inr(price)} ${cycle}).` +
            (user?.email ? `\nAccount: ${user.email}` : '');

        Alert.alert(
            `Subscribe to ${plan.name}`,
            `${inr(price)} ${cycle} (excl. GST).\n\nWe'll confirm your subscription on WhatsApp.`,
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Continue on WhatsApp',
                    onPress: () => open(`https://wa.me/${COMPANY.whatsapp}?text=${encodeURIComponent(msg)}`),
                },
            ]
        );
    };

    return (
        <View style={s.screen}>
            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 60 }}>
                <Header title="Plans" bottomSpace={18} />

                <View style={s.body}>
                    <Text style={s.heroTitle}>Choose your plan</Text>
                    <Text style={s.heroSub}>
                        Simple pricing for every business. Upgrade or cancel anytime.
                    </Text>

                    {/* Billing toggle */}
                    <View style={s.toggle}>
                        {['monthly', 'yearly'].map((k) => {
                            const active = billing === k;
                            return (
                                <Pressable
                                    key={k}
                                    accessibilityRole="button"
                                    accessibilityState={{ selected: active }}
                                    onPress={() => setBilling(k)}
                                    style={[s.toggleBtn, active && s.toggleBtnActive]}
                                >
                                    <Text style={[s.toggleText, active && s.toggleTextActive]}>
                                        {k === 'monthly' ? 'Monthly' : 'Yearly'}
                                    </Text>
                                    {k === 'yearly' && <View style={s.saveBadge}><Text style={s.saveText}>Save ~17%</Text></View>}
                                </Pressable>
                            );
                        })}
                    </View>

                    {PLANS.map((p) => {
                        const price = billing === 'monthly' ? p.monthly : p.yearly;
                        const cycle = billing === 'monthly' ? '/ month' : '/ year';
                        return (
                            <View key={p.key} style={[s.planCard, p.featured && s.planCardFeatured]}>
                                {p.featured && (
                                    <View style={s.ribbon}>
                                        <Ionicons name="star" size={12} color="#fff" />
                                        <Text style={s.ribbonText}>MOST POPULAR</Text>
                                    </View>
                                )}

                                <Text style={s.planName}>{p.name}</Text>
                                <Text style={s.planTagline}>{p.tagline}</Text>

                                <View style={s.priceRow}>
                                    <Text style={s.price}>{inr(price)}</Text>
                                    <Text style={s.cycle}>{cycle}</Text>
                                </View>
                                <Text style={s.gstNote}>+ GST as applicable</Text>

                                <View style={s.features}>
                                    {p.features.map((f) => (
                                        <View key={f} style={s.featureRow}>
                                            <Ionicons name="checkmark-circle" size={18} color={colors.orange} />
                                            <Text style={s.featureText}>{f}</Text>
                                        </View>
                                    ))}
                                </View>

                                <Pressable
                                    accessibilityRole="button"
                                    onPress={() => choosePlan(p)}
                                    style={({ pressed }) => [
                                        s.cta,
                                        p.featured ? s.ctaPrimary : s.ctaOutline,
                                        pressed && { opacity: 0.9 },
                                    ]}
                                >
                                    <Text style={[s.ctaText, p.featured ? s.ctaTextPrimary : s.ctaTextOutline]}>
                                        Choose {p.name}
                                    </Text>
                                </Pressable>
                            </View>
                        );
                    })}

                    <View style={s.helpCard}>
                        <Ionicons name="chatbubbles-outline" size={20} color={colors.navy} />
                        <View style={{ flex: 1 }}>
                            <Text style={s.helpTitle}>Need a custom plan?</Text>
                            <Text style={s.helpSub}>Talk to us for multi-branch or enterprise pricing.</Text>
                        </View>
                        <Pressable
                            accessibilityRole="button"
                            onPress={() => open(COMPANY.contactUrl)}
                            style={({ pressed }) => [s.helpBtn, pressed && { opacity: 0.85 }]}
                        >
                            <Text style={s.helpBtnText}>Contact</Text>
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
    body: { paddingHorizontal: 16, marginTop: 18 },

    heroTitle: { fontFamily: fonts.extrabold, fontSize: 22, color: colors.navy, marginBottom: 4 },
    heroSub: { fontFamily: fonts.medium, fontSize: 13, color: colors.muted, marginBottom: 16, lineHeight: 19 },

    toggle: {
        flexDirection: 'row', backgroundColor: '#fff', borderRadius: 14, padding: 4,
        marginBottom: 18, ...shadow,
    },
    toggleBtn: {
        flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
        paddingVertical: 10, borderRadius: 10,
    },
    toggleBtnActive: { backgroundColor: colors.navy },
    toggleText: { fontFamily: fonts.bold, fontSize: 13.5, color: colors.navy },
    toggleTextActive: { color: '#fff' },
    saveBadge: { backgroundColor: colors.orange, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
    saveText: { fontFamily: fonts.bold, fontSize: 10, color: '#fff' },

    planCard: {
        backgroundColor: colors.card, borderRadius: 20, padding: 18, marginBottom: 14,
        borderWidth: 1, borderColor: '#EEF1F6', ...shadow,
    },
    planCardFeatured: { borderColor: colors.orange, borderWidth: 1.5 },

    ribbon: {
        position: 'absolute', top: -10, right: 14, flexDirection: 'row', alignItems: 'center', gap: 4,
        backgroundColor: colors.orange, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4,
    },
    ribbonText: { fontFamily: fonts.bold, fontSize: 10, color: '#fff', letterSpacing: 0.4 },

    planName: { fontFamily: fonts.extrabold, fontSize: 17, color: colors.navy },
    planTagline: { fontFamily: fonts.medium, fontSize: 12.5, color: colors.muted, marginTop: 2 },

    priceRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 6, marginTop: 12 },
    price: { fontFamily: fonts.extrabold, fontSize: 28, color: colors.navy },
    cycle: { fontFamily: fonts.medium, fontSize: 13, color: colors.muted, marginBottom: 5 },
    gstNote: { fontFamily: fonts.medium, fontSize: 11, color: colors.muted, marginTop: 2 },

    features: { marginTop: 14, gap: 8 },
    featureRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
    featureText: { flex: 1, fontFamily: fonts.medium, fontSize: 13, color: colors.navy, lineHeight: 18 },

    cta: { marginTop: 18, height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
    ctaPrimary: { backgroundColor: colors.orange },
    ctaOutline: { backgroundColor: 'transparent', borderWidth: 1.5, borderColor: colors.navy },
    ctaText: { fontFamily: fonts.bold, fontSize: 14.5 },
    ctaTextPrimary: { color: '#fff' },
    ctaTextOutline: { color: colors.navy },

    helpCard: {
        flexDirection: 'row', alignItems: 'center', gap: 12,
        backgroundColor: '#fff', borderRadius: 18, padding: 14, marginTop: 4, ...shadow,
    },
    helpTitle: { fontFamily: fonts.bold, fontSize: 14, color: colors.navy },
    helpSub: { fontFamily: fonts.medium, fontSize: 12, color: colors.muted, marginTop: 2 },
    helpBtn: { backgroundColor: colors.navy, borderRadius: 10, paddingHorizontal: 14, paddingVertical: 8 },
    helpBtnText: { fontFamily: fonts.bold, fontSize: 12.5, color: '#fff' },
});