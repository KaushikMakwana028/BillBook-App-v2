import React, { useEffect, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    Linking,
    Pressable,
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
import { useAuth } from '../context/AuthContext';
import { whatsappService } from '../services/whatsappService';
import { colors, fonts } from '../theme';

const DEFAULT_WA_WEB_URL = 'https://billbook.moneymitraa.com/whatsapp';

export default function WhatsAppConnectScreen({ navigation }) {
    const { user } = useAuth();
    const isGuest = Boolean(user?.isGuest);

    const [connected, setConnected] = useState(false);
    const [connectUrl, setConnectUrl] = useState(DEFAULT_WA_WEB_URL);
    const [connectedPhone, setConnectedPhone] = useState('');
    const [loadingStatus, setLoadingStatus] = useState(!isGuest);
    const [checking, setChecking] = useState(false);
    const [loggingOut, setLoggingOut] = useState(false);

    const [phone, setPhone] = useState('');
    const [pairingCode, setPairingCode] = useState('');
    const [requestingCode, setRequestingCode] = useState(false);

    const applyStatusRes = (res) => {
        const isConn = Boolean(res?.data?.connected);
        if (res?.data?.connect_url) {
            setConnectUrl(res.data.connect_url);
        }
        if (res?.data?.phone || res?.data?.mobile || res?.data?.number) {
            setConnectedPhone(String(res.data.phone || res.data.mobile || res.data.number));
        } else if (!isConn) {
            setConnectedPhone('');
        }
        setConnected(isConn);
        return isConn;
    };

    // Initial load
    useEffect(() => {
        if (isGuest) return;
        let cancelled = false;
        whatsappService
            .getStatus()
            .then((res) => {
                if (!cancelled) applyStatusRes(res);
            })
            .catch(() => {})
            .finally(() => {
                if (!cancelled) setLoadingStatus(false);
            });
        return () => {
            cancelled = true;
        };
    }, [isGuest]);

    // Auto-poll status every 4s while disconnected
    useEffect(() => {
        if (isGuest || connected) return;
        const interval = setInterval(() => {
            whatsappService
                .getStatus()
                .then((res) => {
                    const isConn = applyStatusRes(res);
                    if (isConn) {
                        Alert.alert(
                            'WhatsApp Connected',
                            'Your WhatsApp is now active! Invoices will be sent directly from your WhatsApp number.'
                        );
                    }
                })
                .catch(() => {});
        }, 4000);
        return () => clearInterval(interval);
    }, [isGuest, connected]);

    const refreshStatus = async () => {
        if (isGuest) {
            Alert.alert('Guest Mode', 'Sign in with a real account to link your WhatsApp session.');
            return;
        }
        setChecking(true);
        try {
            const res = await whatsappService.getStatus();
            const isConn = applyStatusRes(res);
            if (isConn) {
                Alert.alert(
                    'WhatsApp Active',
                    'Your WhatsApp session is live. Customer invoices will be sent from your connected number.'
                );
            } else {
                Alert.alert(
                    'Not Connected Yet',
                    'Link via WhatsApp Web or Pairing Code below. Until then, invoices are automatically sent via BillBook Official WhatsApp Account.'
                );
            }
        } catch (err) {
            Alert.alert('Status Check Failed', err?.message || 'Could not reach WhatsApp gateway.');
        } finally {
            setChecking(false);
        }
    };

    const openWebConnect = async () => {
        const target = connectUrl || DEFAULT_WA_WEB_URL;
        try {
            await Linking.openURL(target);
        } catch {
            Alert.alert('Open Link', `Open this URL in your browser:\n${target}`);
        }
    };

    const shareWebLink = async () => {
        const target = connectUrl || DEFAULT_WA_WEB_URL;
        try {
            await Share.share({
                title: 'BillBook WhatsApp Web Connect',
                message: `Open this link on your PC/laptop/browser to link WhatsApp for BillBook:\n${target}\n\nThen scan the QR code from WhatsApp > Linked Devices.`,
            });
        } catch {
            // cancelled
        }
    };

    const requestPairingCode = async () => {
        const clean = phone.replace(/\D/g, '');
        if (!/^[6-9]\d{9}$/.test(clean) && clean.length < 10) {
            Alert.alert('Invalid number', 'Enter a valid 10-digit WhatsApp number.');
            return;
        }
        if (isGuest) {
            setConnected(true);
            setConnectedPhone(clean);
            return;
        }
        setRequestingCode(true);
        try {
            const res = await whatsappService.getPairingCode(clean);
            const codeVal = res?.data?.code || res?.data?.pairing_code || res?.code;
            if (codeVal) {
                setPairingCode(String(codeVal));
            } else {
                Alert.alert(
                    'Pairing',
                    res?.message || 'Could not generate pairing code. Use Web Connect link above.'
                );
            }
        } catch (err) {
            Alert.alert(
                'Pairing Failed',
                err?.message || 'Could not generate pairing code. Try Web Connect link above.'
            );
        } finally {
            setRequestingCode(false);
        }
    };

    const disconnect = () =>
        Alert.alert(
            'Disconnect WhatsApp?',
            'Your connected session will be removed. Invoices will fall back to BillBook Official Account.',
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Disconnect',
                    style: 'destructive',
                    onPress: async () => {
                        if (isGuest) {
                            setConnected(false);
                            setConnectedPhone('');
                            return;
                        }
                        setLoggingOut(true);
                        try {
                            await whatsappService.logout();
                            setConnected(false);
                            setConnectedPhone('');
                            setPairingCode('');
                            Alert.alert('Disconnected', 'Your WhatsApp session has been removed.');
                        } catch (err) {
                            Alert.alert('Logout Failed', err?.message || 'Could not disconnect.');
                        } finally {
                            setLoggingOut(false);
                        }
                    },
                },
            ]
        );

    return (
        <View style={s.screen}>
            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 140 }} keyboardShouldPersistTaps="handled">
                <Header
                    title="WhatsApp Connect"
                    subtitle="Send invoices automatically"
                    bottomSpace={28}
                    onBack={() => navigation.goBack()}
                    actions={[{ icon: 'refresh', onPress: refreshStatus }]}
                />

                <View style={s.body}>
                    {/* Live Status Card */}
                    <View style={s.card}>
                        <View style={s.statusRow}>
                            <View style={[s.waIcon, { backgroundColor: connected ? '#E7F7EE' : '#FFF4E5' }]}>
                                <Ionicons name="logo-whatsapp" size={28} color={connected ? colors.success : colors.orangeDark} />
                            </View>
                            <View style={{ flex: 1 }}>
                                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                                    <Text style={s.statusTitle}>
                                        {loadingStatus ? 'Checking...' : connected ? 'Connected & Active' : 'Not Connected'}
                                    </Text>
                                    <View style={[s.dot, { backgroundColor: connected ? colors.success : colors.orangeDark }]} />
                                </View>
                                <Text style={s.statusSub}>
                                    {connected
                                        ? connectedPhone
                                            ? `Sending invoices from +91 ${connectedPhone}`
                                            : 'All invoices send directly from your connected WhatsApp number.'
                                        : 'Fallback active: Invoices automatically send via BillBook Official Account until you connect.'}
                                </Text>
                            </View>
                        </View>

                        <Pressable style={s.refreshBtn} onPress={refreshStatus} disabled={checking}>
                            {checking ? (
                                <ActivityIndicator color={colors.navy} size="small" />
                            ) : (
                                <>
                                    <Ionicons name="refresh-outline" size={16} color={colors.navy} />
                                    <Text style={s.refreshBtnText}>Hard Refresh Status</Text>
                                </>
                            )}
                        </Pressable>
                    </View>

                    {connected ? (
                        <View style={s.card}>
                            <Text style={s.sectionTitle}>Active Routing</Text>
                            <Bullet icon="checkmark-circle" text="Invoices are delivered automatically from your connected WhatsApp number." />
                            <Bullet icon="checkmark-circle" text="Send or re-send any invoice in one tap from the Invoice screen." />
                            <Bullet icon="checkmark-circle" text="If you disconnect anytime, BillBook Official Account takes over seamlessly." />

                            <Pressable style={s.dangerBtn} onPress={disconnect} disabled={loggingOut}>
                                {loggingOut ? (
                                    <ActivityIndicator color={colors.danger} size="small" />
                                ) : (
                                    <>
                                        <Ionicons name="close-circle-outline" size={18} color={colors.danger} />
                                        <Text style={s.dangerText}>Disconnect WhatsApp</Text>
                                    </>
                                )}
                            </Pressable>
                        </View>
                    ) : (
                        <>
                            {/* Option 1: Web QR Connect (exact BillBook pattern) */}
                            <View style={s.card}>
                                <Text style={s.sectionTitle}>Connect via WhatsApp Web</Text>
                                <Text style={s.helper}>
                                    Open this link on your laptop or browser, then scan the QR code from WhatsApp → Linked Devices.
                                </Text>

                                <View style={s.linkBox}>
                                    <Ionicons name="link-outline" size={16} color={colors.blue} />
                                    <Text style={s.linkText} numberOfLines={1}>{connectUrl}</Text>
                                </View>

                                <Pressable onPress={openWebConnect} style={{ marginTop: 12 }}>
                                    {({ pressed }) => (
                                        <LinearGradient
                                            colors={['#22C55E', '#16A34A']}
                                            start={{ x: 0, y: 0 }}
                                            end={{ x: 1, y: 1 }}
                                            style={[s.primaryBtn, pressed && { opacity: 0.9 }]}
                                        >
                                            <Ionicons name="logo-whatsapp" size={18} color="#fff" />
                                            <Text style={s.primaryText}>Connect WhatsApp on Web</Text>
                                        </LinearGradient>
                                    )}
                                </Pressable>

                                <Pressable style={s.secondaryBtn} onPress={shareWebLink}>
                                    <Ionicons name="share-social-outline" size={17} color={colors.navy} />
                                    <Text style={s.secondaryBtnText}>Share Link to PC / Laptop</Text>
                                </Pressable>
                            </View>

                            {/* Option 2: Phone Pairing Code */}
                            <View style={s.card}>
                                <Text style={s.sectionTitle}>Or Link with Phone Number</Text>
                                <View style={s.inputRow}>
                                    <Text style={s.flag}>🇮🇳</Text>
                                    <Text style={s.code}>+91</Text>
                                    <View style={s.sep} />
                                    <TextInput
                                        value={phone}
                                        onChangeText={(t) => setPhone(t.replace(/\D/g, ''))}
                                        placeholder="98765 43210"
                                        placeholderTextColor={colors.muted}
                                        keyboardType="phone-pad"
                                        maxLength={10}
                                        style={s.input}
                                    />
                                </View>

                                {pairingCode ? (
                                    <View style={s.codeBox}>
                                        <Text style={s.codeHint}>Enter this code in WhatsApp → Linked Devices → Link with phone number:</Text>
                                        <Text style={s.pairCode}>{pairingCode}</Text>
                                    </View>
                                ) : null}

                                <Pressable onPress={requestPairingCode} disabled={requestingCode} style={{ marginTop: 12 }}>
                                    {({ pressed }) => (
                                        <LinearGradient
                                            colors={colors.gradientOrange}
                                            start={{ x: 0, y: 0 }}
                                            end={{ x: 1, y: 1 }}
                                            style={[s.primaryBtn, (pressed || requestingCode) && { opacity: 0.9 }]}
                                        >
                                            {requestingCode ? (
                                                <ActivityIndicator color="#fff" size="small" />
                                            ) : (
                                                <Text style={s.primaryText}>Get 8-Digit Pairing Code</Text>
                                            )}
                                        </LinearGradient>
                                    )}
                                </Pressable>
                            </View>
                        </>
                    )}

                    {/* Routing Info */}
                    <View style={s.card}>
                        <Text style={s.sectionTitle}>How Invoice Delivery Works</Text>
                        <Bullet icon="checkmark-circle-outline" text="If connected: Messages go directly from your linked WhatsApp number." />
                        <Bullet icon="shield-checkmark-outline" text="If not connected: BillBook Official Account sends invoices automatically on your behalf." />
                        <Bullet icon="information-circle-outline" text="Tap Refresh Status after scanning the QR code to confirm live connection." />
                    </View>
                </View>
            </ScrollView>
        </View>
    );
}

function Bullet({ icon, text }) {
    return (
        <View style={s.bullet}>
            <Ionicons name={icon} size={18} color={colors.blue} />
            <Text style={s.bulletText}>{text}</Text>
        </View>
    );
}

const shadow = { shadowColor: colors.navy, shadowOpacity: 0.07, shadowRadius: 14, shadowOffset: { width: 0, height: 5 }, elevation: 3 };

const s = StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.bg },
    body: { paddingHorizontal: 16, marginTop: -28 },
    card: { backgroundColor: colors.card, borderRadius: 20, padding: 14, marginBottom: 12, ...shadow },
    sectionTitle: { fontFamily: fonts.bold, fontSize: 15, color: colors.navy, marginBottom: 8 },
    helper: { fontFamily: fonts.medium, fontSize: 12.5, color: colors.muted, lineHeight: 18, marginBottom: 10 },

    statusRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    waIcon: { width: 52, height: 52, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
    statusTitle: { fontFamily: fonts.bold, fontSize: 16, color: colors.navy },
    statusSub: { fontFamily: fonts.medium, fontSize: 12, color: colors.muted, marginTop: 3, lineHeight: 17 },
    dot: { width: 9, height: 9, borderRadius: 4.5 },

    refreshBtn: { marginTop: 12, height: 40, borderRadius: 12, backgroundColor: '#EEF3FA', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
    refreshBtnText: { fontFamily: fonts.bold, fontSize: 13, color: colors.navy },

    linkBox: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#F3F5F9', borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, borderWidth: 1, borderColor: colors.border },
    linkText: { flex: 1, fontFamily: fonts.semibold, fontSize: 12.5, color: colors.blue },

    inputRow: { flexDirection: 'row', alignItems: 'center', height: 50, borderWidth: 1.5, borderColor: colors.border, borderRadius: 14, backgroundColor: '#F9FAFC', paddingHorizontal: 14 },
    flag: { fontSize: 18, marginRight: 8 },
    code: { fontFamily: fonts.bold, fontSize: 15, color: colors.navy },
    sep: { width: 1.5, height: 22, backgroundColor: colors.border, marginHorizontal: 10 },
    input: { flex: 1, height: 50, paddingVertical: 0, fontFamily: fonts.semibold, fontSize: 15, color: colors.navy, letterSpacing: 1 },

    codeBox: { marginTop: 12, padding: 12, borderRadius: 12, backgroundColor: '#FFF7ED', borderWidth: 1, borderColor: '#FED7AA', alignItems: 'center' },
    codeHint: { fontFamily: fonts.medium, fontSize: 11.5, color: colors.slate, textAlign: 'center', marginBottom: 4 },
    pairCode: { fontFamily: fonts.extrabold, fontSize: 22, color: colors.navy, letterSpacing: 4 },

    primaryBtn: { height: 48, borderRadius: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
    primaryText: { fontFamily: fonts.bold, fontSize: 14.5, color: '#fff' },
    secondaryBtn: { marginTop: 10, height: 46, borderRadius: 14, backgroundColor: '#EEF3FA', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
    secondaryBtnText: { fontFamily: fonts.bold, fontSize: 14, color: colors.navy },

    dangerBtn: { marginTop: 14, height: 46, borderRadius: 12, borderWidth: 1, borderColor: '#F6C9CB', alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8, backgroundColor: '#FDF2F2' },
    dangerText: { fontFamily: fonts.bold, fontSize: 14, color: colors.danger },

    bullet: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingVertical: 5 },
    bulletText: { flex: 1, fontFamily: fonts.medium, fontSize: 13, color: colors.slate, lineHeight: 19 },
});
