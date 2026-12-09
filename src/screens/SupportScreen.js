import React, { useMemo } from 'react';
import {
    Alert,
    Linking,
    Platform,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import Header from '../components/Header';
import { colors, fonts } from '../theme';

// ─────────────────────────────────────────────────────────────
// Company details (empty = row hidden)
// ─────────────────────────────────────────────────────────────
const COMPANY = {
    email: 'contact@visiontechnolabs.com',
    phone: '+918128966157',
    whatsapp: '918128966157', // digits only, country code
    website: 'https://visiontechnolabs.com',
    contactUrl: 'https://visiontechnolabs.com/contact',
    address: 'Naroda, Ahmedabad, Gujarat, India',
};

const open = async (url) => {
    try {
        await Linking.openURL(url);
    } catch {
        Alert.alert('Unable to open', 'No app is available to handle this action.');
    }
};

export default function SupportScreen() {
    const mail = (sub = 'billbook24 support', body = '') =>
        open(`mailto:${COMPANY.email}?subject=${encodeURIComponent(sub)}&body=${encodeURIComponent(body)}`);

    const supportChannels = useMemo(
        () =>
            [
                COMPANY.whatsapp && {
                    key: 'wa', icon: 'logo-whatsapp', color: '#16A34A',
                    title: 'WhatsApp support', sub: 'Fastest response · chat with our team',
                    onPress: () =>
                        open(
                            `https://wa.me/${COMPANY.whatsapp}?text=${encodeURIComponent(
                                'Hi, I need help with billbook24.'
                            )}`
                        ),
                },
                COMPANY.phone && {
                    key: 'phone', icon: 'call', color: colors.navy,
                    title: 'Call support', sub: COMPANY.phone,
                    onPress: () => open(`tel:${COMPANY.phone.replace(/\s/g, '')}`),
                },
                COMPANY.email && {
                    key: 'email', icon: 'mail', color: colors.blue,
                    title: 'Email support', sub: COMPANY.email,
                    onPress: () => mail(),
                },
                COMPANY.contactUrl && {
                    key: 'contact', icon: 'chatbubbles-outline', color: colors.orange,
                    title: 'Contact form', sub: 'visiontechnolabs.com/contact · 24h SLA',
                    onPress: () => open(COMPANY.contactUrl),
                },
                COMPANY.website && {
                    key: 'web', icon: 'globe-outline', color: colors.blue,
                    title: 'Website', sub: COMPANY.website.replace(/^https?:\/\//, ''),
                    onPress: () => open(COMPANY.website),
                },
                COMPANY.address && {
                    key: 'addr', icon: 'location', color: colors.orange,
                    title: 'Visit us', sub: COMPANY.address,
                    onPress: () => {
                        const q = encodeURIComponent(COMPANY.address);
                        open(Platform.OS === 'ios' ? `http://maps.apple.com/?q=${q}` : `geo:0,0?q=${q}`);
                    },
                },
            ].filter(Boolean),
        []
    );

    return (
        <View style={s.screen}>
            <ScrollView
                showsVerticalScrollIndicator={false}
                contentContainerStyle={{ paddingBottom: 60 }}
            >
                <Header title="Support" bottomSpace={18} />

                <View style={s.body}>
                    <Text style={s.sectionLabel}>Get support</Text>
                    <View style={s.card}>
                        {supportChannels.map((c, i) => (
                            <Pressable
                                key={c.key}
                                accessibilityRole="button"
                                accessibilityLabel={`${c.title}: ${c.sub}`}
                                onPress={c.onPress}
                                style={({ pressed }) => [s.row, i > 0 && s.rowBorder, pressed && { opacity: 0.75 }]}
                            >
                                <View style={[s.iconBox, { backgroundColor: c.color + '1F' }]}>
                                    <Ionicons name={c.icon} size={21} color={c.color} />
                                </View>
                                <View style={{ flex: 1 }}>
                                    <Text style={s.title}>{c.title}</Text>
                                    <Text style={s.sub} numberOfLines={2}>{c.sub}</Text>
                                </View>
                                <Ionicons name="chevron-forward" size={18} color={colors.muted} />
                            </Pressable>
                        ))}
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
    body: { paddingHorizontal: 16, marginTop: -28 },

    card: { backgroundColor: colors.card, borderRadius: 20, padding: 6, marginBottom: 18, ...shadow },
    row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14, paddingHorizontal: 10 },
    rowBorder: { borderTopWidth: 1, borderTopColor: '#EEF1F6' },
    iconBox: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
    title: { fontFamily: fonts.bold, fontSize: 15, color: colors.navy },
    sub: { fontFamily: fonts.medium, fontSize: 12.5, color: colors.muted, marginTop: 2 },

    sectionLabel: {
        fontFamily: fonts.bold, fontSize: 12, letterSpacing: 0.8, color: colors.muted,
        marginBottom: 8, marginLeft: 6, textTransform: 'uppercase',
    },
});