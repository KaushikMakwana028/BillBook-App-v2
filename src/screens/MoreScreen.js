import React, { useEffect, useState } from 'react';
import {
    Animated,
    Easing,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { Header } from '../components/Header';
import { useAuth } from '../context/AuthContext';
import { useAppAlert } from '../context/AlertContext';
import { subscriptionService } from '../services/subscriptionService';
import { colors, fonts } from '../theme';

const ITEMS = [
    {
        key: 'BusinessProfile',
        title: 'Business Profile',
        sub: 'Logo, GSTIN, bank & invoice terms',
        icon: 'business',
        color: colors.navy,
        screen: 'BusinessProfile',
        top: true,
    },
    {
        key: 'Subscriptions',
        title: 'Plans & Subscription',
        sub: 'Manage your billbook24 plan',
        icon: 'pricetags',
        color: colors.orange,
        screen: 'Subscriptions',
    },
    {
        key: 'Products',
        title: 'Products',
        sub: 'Inventory & stock levels',
        icon: 'cube',
        color: colors.blue,
        screen: 'Products',
    },
    {
        key: 'Categories',
        title: 'Categories',
        sub: 'Group products by category',
        icon: 'pricetags',
        color: '#0E9F8E',
        screen: 'Categories',
    },
    {
        key: 'InvoiceTemplates',
        title: 'Invoice Templates',
        sub: 'Choose how invoices look',
        icon: 'document-text',
        color: colors.orange,
        screen: 'InvoiceTemplates',
    },
    {
        key: 'WhatsApp',
        title: 'WhatsApp Connect',
        sub: 'Send invoices & reminders',
        icon: 'logo-whatsapp',
        color: '#16A34A',
        screen: 'WhatsAppConnect',
    },
    {
        key: 'Support',
        title: 'Help & Support',
        sub: 'Contact us',
        icon: 'headset',
        color: colors.blue,
        screen: 'Support',
    },
    {
        key: 'About',
        title: 'About',
        sub: 'Company details & app info',
        icon: 'information-circle',
        color: colors.navy,
        screen: 'About',
    },
    {
        key: 'PrivacyPolicy',
        title: 'Privacy Policy',
        sub: 'How we handle & protect data',
        icon: 'shield-checkmark',
        color: colors.blue,
        screen: 'PrivacyPolicy',
    },
    {
        key: 'TermsConditions',
        title: 'Terms & Conditions',
        sub: 'Usage rules, trial & billing terms',
        icon: 'reader',
        color: colors.orangeDark,
        screen: 'TermsConditions',
    },
];

export default function MoreScreen({ navigation }) {
    const { user, signOut } = useAuth();
    const { showAlert } = useAppAlert();
    const isGuest = Boolean(user?.isGuest);
    const [fetchedSubscription, setFetchedSubscription] = useState(null);
    const [intro] = useState(() => new Animated.Value(0));

    useEffect(() => {
        if (isGuest) return undefined;
        let cancelled = false;
        const loadSub = () => {
            subscriptionService
                .getMySubscription({ useCache: false })
                .then((res) => {
                    if (!cancelled && res?.status && res?.data?.subscription) {
                        setFetchedSubscription(res.data.subscription);
                    }
                })
                .catch(() => {});
        };
        loadSub();
        const unsub = navigation?.addListener?.('focus', loadSub);
        return () => {
            cancelled = true;
            if (typeof unsub === 'function') unsub();
        };
    }, [isGuest, navigation]);

    const subscription = fetchedSubscription || user?.subscription || null;

    const subscriptionSub = (() => {
        if (isGuest) return 'Free 30-day trial · Sign in to upgrade';
        if (!subscription) return 'Free 30-day trial & paid plans';
        if (subscription.status === 'trial') {
            return `${subscription.plan_name || 'Free Trial'} · ${subscription.days_remaining} days left`;
        }
        if (subscription.status === 'active') {
            return `${subscription.plan_name} · ${subscription.days_remaining} days left`;
        }
        return 'Plan expired · Tap to upgrade';
    })();

    useEffect(() => {
        Animated.timing(intro, {
            toValue: 1,
            duration: 500,
            delay: 100,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
        }).start();
    }, [intro]);

    const introStyle = {
        opacity: intro,
        transform: [{ translateY: intro.interpolate({ inputRange: [0, 1], outputRange: [18, 0] }) }],
    };

    const top = ITEMS.filter((i) => i.top);
    const rest = ITEMS.filter((i) => !i.top);

    const onLogout = () =>
        showAlert({
            type: 'confirm',
            icon: 'log-out-outline',
            title: 'Log out?',
            message: 'You will need to sign in again to access your data.',
            buttons: [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Log out', style: 'destructive', onPress: () => signOut() },
            ],
        });

    const onDeleteAccount = () => navigation.navigate('DeleteAccount');

    return (
        <View style={s.screen}>
            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 140 }}>
                <Header title="More tools" bottomSpace={18} />

                <Animated.View style={[s.body, introStyle]}>
                    {top.map((item) => (
                        <Pressable
                            key={item.key}
                            onPress={() => navigation.navigate(item.screen)}
                            style={({ pressed }) => [s.featured, pressed && { opacity: 0.92, transform: [{ scale: 0.995 }] }]}
                        >
                            <View style={[s.featuredIcon, { backgroundColor: colors.orange + '22' }]}>
                                <Ionicons name={item.icon} size={26} color={colors.orange} />
                            </View>
                            <View style={{ flex: 1 }}>
                                <Text style={s.featuredTitle}>{item.title}</Text>
                                <Text style={s.featuredSub}>{item.sub}</Text>
                            </View>
                            <Ionicons name="chevron-forward" size={20} color={colors.navy} />
                        </Pressable>
                    ))}

                    <View style={s.card}>
                        {rest.map((item, idx) => (
                            <Pressable
                                key={item.key}
                                onPress={() => navigation.navigate(item.screen)}
                                style={({ pressed }) => [s.row, idx > 0 && s.rowBorder, pressed && { opacity: 0.75 }]}
                            >
                                <View style={[s.iconBox, { backgroundColor: item.color + '1F' }]}>
                                    <Ionicons name={item.icon} size={22} color={item.color} />
                                </View>
                                <View style={{ flex: 1 }}>
                                    <Text style={s.title}>{item.title}</Text>
                                    <Text style={s.sub}>
                                        {item.key === 'Subscriptions' ? subscriptionSub : item.sub}
                                    </Text>
                                </View>
                                <Ionicons name="chevron-forward" size={18} color={colors.muted} />
                            </Pressable>
                        ))}
                    </View>

                    <Text style={s.sectionLabel}>Account</Text>

                    <Pressable
                        onPress={onLogout}
                        style={({ pressed }) => [s.accountBtn, pressed && { opacity: 0.85 }]}
                    >
                        <View style={[s.accountIcon, { backgroundColor: colors.blue + '1F' }]}>
                            <Ionicons name="log-out-outline" size={20} color={colors.blue} />
                        </View>
                        <Text style={s.accountText}>Log out</Text>
                        <Ionicons name="chevron-forward" size={18} color={colors.muted} />
                    </Pressable>

                    <Pressable
                        onPress={onDeleteAccount}
                        style={({ pressed }) => [s.dangerBtn, pressed && { opacity: 0.85 }]}
                    >
                        <View style={[s.accountIcon, { backgroundColor: '#FDECEC' }]}>
                            <Ionicons name="trash-outline" size={20} color={colors.danger} />
                        </View>
                        <Text style={[s.accountText, { color: colors.danger }]}>Delete account</Text>
                        <Ionicons name="chevron-forward" size={18} color={colors.danger} />
                    </Pressable>

                    <Text style={s.version}>billbook24 · v1.0.0</Text>
                </Animated.View>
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
    body: { paddingHorizontal: 16, marginTop: -28 },

    featured: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        backgroundColor: '#fff',
        borderRadius: 20,
        padding: 16,
        marginBottom: 14,
        borderWidth: 1.5,
        borderColor: colors.orange + '33',
        ...shadow,
        shadowOpacity: 0.09,
    },
    featuredIcon: { width: 52, height: 52, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
    featuredTitle: { fontFamily: fonts.extrabold, fontSize: 16, color: colors.navy },
    featuredSub: { fontFamily: fonts.medium, fontSize: 12.5, color: colors.muted, marginTop: 2 },

    card: { backgroundColor: colors.card, borderRadius: 20, padding: 6, ...shadow, marginBottom: 18 },
    row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14, paddingHorizontal: 10 },
    rowBorder: { borderTopWidth: 1, borderTopColor: '#EEF1F6' },
    iconBox: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
    title: { fontFamily: fonts.bold, fontSize: 15, color: colors.navy },
    sub: { fontFamily: fonts.medium, fontSize: 12.5, color: colors.muted, marginTop: 2 },

    sectionLabel: {
        fontFamily: fonts.bold,
        fontSize: 12,
        letterSpacing: 0.8,
        color: colors.muted,
        marginBottom: 8,
        marginLeft: 6,
        textTransform: 'uppercase',
    },

    accountBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        backgroundColor: '#fff',
        borderRadius: 16,
        paddingVertical: 14,
        paddingHorizontal: 12,
        marginBottom: 10,
        ...shadow,
    },
    dangerBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        backgroundColor: '#fff',
        borderRadius: 16,
        paddingVertical: 14,
        paddingHorizontal: 12,
        marginBottom: 20,
        borderWidth: 1,
        borderColor: '#F6C9CB',
        ...shadow,
    },
    accountIcon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
    accountText: { flex: 1, fontFamily: fonts.bold, fontSize: 15, color: colors.navy },

    version: { textAlign: 'center', fontFamily: fonts.medium, fontSize: 12, color: colors.muted },
});