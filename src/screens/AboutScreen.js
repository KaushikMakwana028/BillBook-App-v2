import React from 'react';
import { Alert, Image, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import Constants from 'expo-constants';

import Header from '../components/Header';
import { colors, fonts } from '../theme';

// ─────────────────────────────────────────────────────────────
// Company details (empty = row hidden)
// ─────────────────────────────────────────────────────────────
const COMPANY = {
    name: 'Vision Technolabs',
    tagline: 'Websites, Apps & AI Solutions Engineered to Grow Your Business',
    about:
        'Vision Technolabs is a software development company based in Naroda, Ahmedabad, specializing in website development, mobile app development, cloud solutions, and digital marketing. We help businesses across Gujarat build scalable, high-quality digital products — from custom web platforms to feature-rich mobile apps. Our team focuses on clean code, timely delivery, and long-term technical partnership.',

    email: 'contact@visiontechnolabs.com',
    phone: '+918128966157',
    mobile: '',
    whatsapp: '918128966157',
    address: 'Naroda, Ahmedabad, Gujarat, India',
    website: 'https://visiontechnolabs.com',
    privacyUrl: '',
    termsUrl: '',
    social: [
        // { icon: 'logo-linkedin', label: 'LinkedIn', url: '' },
        // { icon: 'logo-instagram', label: 'Instagram', url: '' },
    ],
};

const open = async (url) => {
    try {
        await Linking.openURL(url);
    } catch {
        Alert.alert('Unable to open', 'No app is available to handle this action.');
    }
};

const STATS = [
    { value: '8+', label: 'Years in business' },
    { value: '150+', label: 'Projects delivered' },
    { value: '45+', label: 'Engineers & designers' },
    { value: '96%', label: 'Client retention' },
    { value: '4.9', label: 'Avg. rating' },
];

const FEATURES = [
    { icon: 'globe-outline', text: 'Website & ecommerce development' },
    { icon: 'phone-portrait', text: 'iOS & Android apps (React Native, Flutter)' },
    { icon: 'sparkles', text: 'AI agents, RAG & workflow automation' },
    { icon: 'cube', text: 'Custom software, CRM & ERP systems' },
    { icon: 'cloud-outline', text: 'Cloud & DevOps engineering' },
    { icon: 'trending-up', text: 'SEO, Google & Meta Ads' },
];

const CONTACTS = [
    COMPANY.whatsapp && {
        key: 'wa', icon: 'logo-whatsapp', color: '#16A34A',
        title: 'WhatsApp', sub: 'Chat with our team',
        onPress: () =>
            open(
                `https://wa.me/${COMPANY.whatsapp}?text=${encodeURIComponent(
                    'Hi, I would like to know more about Vision Technolabs.'
                )}`
            ),
    },
    COMPANY.phone && {
        key: 'phone', icon: 'call', color: colors.navy,
        title: 'Call us', sub: COMPANY.phone,
        onPress: () => open(`tel:${COMPANY.phone.replace(/\s/g, '')}`),
    },
    COMPANY.mobile && {
        key: 'mobile', icon: 'phone-portrait', color: colors.navy,
        title: 'Mobile', sub: COMPANY.mobile,
        onPress: () => open(`tel:${COMPANY.mobile.replace(/\s/g, '')}`),
    },
    COMPANY.email && {
        key: 'email', icon: 'mail', color: colors.blue,
        title: 'Email us', sub: COMPANY.email,
        onPress: () => open(`mailto:${COMPANY.email}`),
    },
    COMPANY.address && {
        key: 'addr', icon: 'location', color: colors.orange,
        title: 'Visit us', sub: COMPANY.address,
        onPress: () => {
            const q = encodeURIComponent(COMPANY.address);
            open(Platform.OS === 'ios' ? `http://maps.apple.com/?q=${q}` : `geo:0,0?q=${q}`);
        },
    },
    COMPANY.website && {
        key: 'web', icon: 'globe-outline', color: colors.blue,
        title: 'Website', sub: COMPANY.website.replace(/^https?:\/\//, ''),
        onPress: () => open(COMPANY.website),
    },
].filter(Boolean);

const LINKS = [
    { key: 'pp', icon: 'shield-checkmark-outline', label: 'Privacy Policy', sub: 'How we protect your business data', screen: 'PrivacyPolicy', url: COMPANY.privacyUrl },
    { key: 'tc', icon: 'document-text-outline', label: 'Terms & Conditions', sub: 'Rules, trial & subscription terms', screen: 'TermsConditions', url: COMPANY.termsUrl },
];

export default function AboutScreen({ navigation }) {
    const version = Constants.expoConfig?.version ?? '1.0.0';

    return (
        <View style={s.screen}>
            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 60 }}>
                <Header title="About" bottomSpace={18} />

                <View style={s.body}>
                    <LinearGradient
                        colors={[colors.navy, colors.blue]}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 1 }}
                        style={s.hero}
                    >
                        <View style={s.logo}>
                            <Image
                                source={require('../../assets/vision-logo.png')}
                                style={s.logoImg}
                                resizeMode="contain"
                            />
                        </View>
                        <Text style={s.appName}>{COMPANY.name}</Text>
                        <Text style={s.version}>billbook24 · Version {version}</Text>
                    </LinearGradient>

                    <View style={s.statsRow}>
                        {STATS.map((st) => (
                            <View key={st.label} style={s.statCell}>
                                <Text style={s.statValue}>{st.value}</Text>
                                <Text style={s.statLabel}>{st.label}</Text>
                            </View>
                        ))}
                    </View>

                    <Text style={s.sectionLabel}>About {COMPANY.name}</Text>
                    <View style={s.card}>
                        {COMPANY.tagline ? <Text style={s.tagline}>{COMPANY.tagline}</Text> : null}
                        {COMPANY.about ? <Text style={s.para}>{COMPANY.about}</Text> : null}
                    </View>

                    <Text style={s.sectionLabel}>Contact us</Text>
                    <View style={s.card}>
                        {CONTACTS.map((c, i) => (
                            <Pressable
                                key={c.key}
                                accessibilityRole="button"
                                accessibilityLabel={`${c.title}: ${c.sub}`}
                                onPress={c.onPress}
                                style={({ pressed }) => [s.linkRow, i > 0 && s.rowBorder, pressed && { opacity: 0.75 }]}
                            >
                                <View style={[s.contactIcon, { backgroundColor: c.color + '1F' }]}>
                                    <Ionicons name={c.icon} size={19} color={c.color} />
                                </View>
                                <View style={{ flex: 1 }}>
                                    <Text style={s.linkText}>{c.title}</Text>
                                    <Text style={s.linkSub} numberOfLines={2}>{c.sub}</Text>
                                </View>
                                <Ionicons name="chevron-forward" size={18} color={colors.muted} />
                            </Pressable>
                        ))}
                    </View>

                    <Text style={s.sectionLabel}>What you can do</Text>
                    <View style={s.card}>
                        {FEATURES.map((f, i) => (
                            <View key={f.text} style={[s.featureRow, i > 0 && s.rowBorder]}>
                                <View style={s.featureIcon}>
                                    <Ionicons name={f.icon} size={18} color={colors.orange} />
                                </View>
                                <Text style={s.featureText}>{f.text}</Text>
                            </View>
                        ))}
                    </View>

                    {LINKS.length > 0 && (
                        <>
                            <Text style={s.sectionLabel}>Legal</Text>
                            <View style={s.card}>
                                {LINKS.map((l, i) => (
                                    <Pressable
                                        key={l.key}
                                        accessibilityRole="button"
                                        accessibilityLabel={l.label}
                                        onPress={() => (l.screen ? navigation.navigate(l.screen) : open(l.url))}
                                        style={({ pressed }) => [s.linkRow, i > 0 && s.rowBorder, pressed && { opacity: 0.75 }]}
                                    >
                                        <View style={[s.contactIcon, { backgroundColor: colors.navy + '14' }]}>
                                            <Ionicons name={l.icon} size={19} color={colors.navy} />
                                        </View>
                                        <View style={{ flex: 1 }}>
                                            <Text style={s.linkText}>{l.label}</Text>
                                            {l.sub ? <Text style={s.linkSub}>{l.sub}</Text> : null}
                                        </View>
                                        <Ionicons name="chevron-forward" size={18} color={colors.muted} />
                                    </Pressable>
                                ))}
                            </View>
                        </>
                    )}

                    {COMPANY.social.length > 0 && (
                        <View style={s.socialRow}>
                            {COMPANY.social.map((x) => (
                                <Pressable
                                    key={x.label}
                                    accessibilityRole="link"
                                    accessibilityLabel={x.label}
                                    onPress={() => open(x.url)}
                                    style={({ pressed }) => [s.socialBtn, pressed && { opacity: 0.8 }]}
                                >
                                    <Ionicons name={x.icon} size={20} color={colors.navy} />
                                </Pressable>
                            ))}
                        </View>
                    )}

                    {/* Footer intentionally left blank */}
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
    body: { paddingHorizontal: 16, marginTop: -28 },

    hero: { borderRadius: 24, alignItems: 'center', paddingVertical: 28, marginBottom: 16, ...shadow },
    logo: {
        width: 72, height: 72, borderRadius: 22, backgroundColor: '#fff',
        alignItems: 'center', justifyContent: 'center', marginBottom: 12,
    },
    logoImg: { width: 52, height: 52 },
    appName: { fontFamily: fonts.extrabold, fontSize: 22, color: '#fff' },
    version: { fontFamily: fonts.medium, fontSize: 12.5, color: '#ffffffB3', marginTop: 4 },

    statsRow: {
        flexDirection: 'row', backgroundColor: '#fff', borderRadius: 20,
        paddingVertical: 16, marginBottom: 18, ...shadow,
    },
    statCell: { flex: 1, alignItems: 'center', gap: 2 },
    statValue: { fontFamily: fonts.extrabold, fontSize: 18, color: colors.navy },
    statLabel: { fontFamily: fonts.medium, fontSize: 10.5, color: colors.muted, textAlign: 'center', paddingHorizontal: 2 },

    card: { backgroundColor: colors.card, borderRadius: 20, padding: 16, marginBottom: 18, ...shadow },
    tagline: { fontFamily: fonts.bold, fontSize: 13, color: colors.orange, marginBottom: 6 },
    para: { fontFamily: fonts.medium, fontSize: 13.5, lineHeight: 20, color: colors.muted },

    sectionLabel: {
        fontFamily: fonts.bold, fontSize: 12, letterSpacing: 0.8, color: colors.muted,
        marginBottom: 8, marginLeft: 6, textTransform: 'uppercase',
    },

    linkRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
    rowBorder: { borderTopWidth: 1, borderTopColor: '#EEF1F6' },
    contactIcon: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
    linkText: { fontFamily: fonts.bold, fontSize: 14.5, color: colors.navy },
    linkSub: { fontFamily: fonts.medium, fontSize: 12, color: colors.muted, marginTop: 2 },

    featureRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
    featureIcon: {
        width: 36, height: 36, borderRadius: 12, backgroundColor: colors.orange + '22',
        alignItems: 'center', justifyContent: 'center',
    },
    featureText: { flex: 1, fontFamily: fonts.bold, fontSize: 14, color: colors.navy },

    socialRow: { flexDirection: 'row', justifyContent: 'center', gap: 12, marginBottom: 18 },
    socialBtn: {
        width: 46, height: 46, borderRadius: 23, backgroundColor: '#fff',
        alignItems: 'center', justifyContent: 'center', ...shadow,
    },
});