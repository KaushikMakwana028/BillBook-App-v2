import React, { useEffect, useRef, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    Animated,
    Easing,
    Image,
    KeyboardAvoidingView,
    Platform,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../context/AuthContext';
import { colors, fonts } from '../theme';

export default function LoginScreen({ navigation }) {
    const insets = useSafeAreaInsets();
    const { sendOtp, guestLogin } = useAuth();

    const [mobile, setMobile] = useState('');
    const [focused, setFocused] = useState(false);
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(null); // null | 'otp' | 'guest'

    // entrance animation
    const logoAnim = useRef(new Animated.Value(0)).current;
    const cardAnim = useRef(new Animated.Value(0)).current;
    useEffect(() => {
        Animated.stagger(
            150,
            [logoAnim, cardAnim].map((a) =>
                Animated.timing(a, { toValue: 1, duration: 550, easing: Easing.out(Easing.cubic), useNativeDriver: true })
            )
        ).start();
    }, []);

    // shake on error
    const shakeX = useRef(new Animated.Value(0)).current;
    const shake = () =>
        Animated.sequence(
            [-10, 10, -8, 8, -4, 0].map((v) =>
                Animated.timing(shakeX, { toValue: v, duration: 50, useNativeDriver: true })
            )
        ).start();

    const onSendOtp = async () => {
        if (!/^\d{10}$/.test(mobile)) {
            setError('Enter a valid 10-digit mobile number');
            return shake();
        }
        setError('');
        setLoading('otp');
        try {
            const res = await sendOtp(mobile);
            if (res?.status) {
                navigation.navigate('VerifyOtp', {
                    mobile,
                    mode: 'login',
                    autoOtp: res?.data?.otp ? String(res.data.otp) : '',
                });
            } else {
                const msg = res?.message || 'Could not send OTP';
                if (msg.toLowerCase().includes('not registered') || msg.toLowerCase().includes('not found')) {
                    Alert.alert('Account Not Found', msg, [
                        { text: 'Cancel', style: 'cancel' },
                        { text: 'Register Now', onPress: () => navigation.navigate('Signup') },
                    ]);
                } else {
                    setError(msg);
                    shake();
                }
            }
        } catch (e) {
            setError(e.response?.data?.message || e.message || 'Could not send OTP');
            shake();
        } finally {
            setLoading(null);
        }
    };

    const onGuest = async () => {
        setError('');
        setLoading('guest');
        try {
            await guestLogin(); // navigator switches to the dashboard automatically
        } catch (e) {
            setError(e.message || 'Something went wrong');
            setLoading(null);
        }
    };

    return (
        <View style={styles.container}>
            <StatusBar style="dark" />
            <View style={styles.circleTop} />
            <View style={styles.circleBottom} />

            <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
                <ScrollView
                    contentContainerStyle={[styles.scroll, { paddingTop: insets.top + 20 }]}
                    keyboardShouldPersistTaps="handled"
                    showsVerticalScrollIndicator={false}
                >
                    {/* Logo */}
                    <Animated.View
                        style={[
                            styles.logoWrap,
                            {
                                opacity: logoAnim,
                                transform: [{ translateY: logoAnim.interpolate({ inputRange: [0, 1], outputRange: [-20, 0] }) }],
                            },
                        ]}
                    >
                        <Image source={require('../../assets/logo.png')} style={styles.logo} resizeMode="contain" />
                    </Animated.View>

                    {/* Card */}
                    <Animated.View
                        style={{
                            opacity: cardAnim,
                            transform: [{ translateY: cardAnim.interpolate({ inputRange: [0, 1], outputRange: [30, 0] }) }],
                        }}
                    >
                        <Animated.View style={[styles.card, { transform: [{ translateX: shakeX }] }]}>
                            <Text style={styles.title}>Welcome back</Text>
                            <Text style={styles.sub}>Enter your mobile number to receive a one-time password</Text>

                            <Text style={styles.label}>Mobile number</Text>
                            <View
                                style={[
                                    styles.inputBox,
                                    focused && styles.inputFocused,
                                    !!error && styles.inputError,
                                ]}
                            >
                                <Text style={styles.flag}>🇮🇳</Text>
                                <Text style={styles.code}>+91</Text>
                                <View style={styles.sep} />
                                <TextInput
                                    value={mobile}
                                    onChangeText={(t) => {
                                        setMobile(t.replace(/\D/g, ''));
                                        setError('');
                                    }}
                                    placeholder="98765 43210"
                                    placeholderTextColor={colors.muted}
                                    keyboardType="phone-pad"
                                    maxLength={10}
                                    style={styles.input}
                                    onFocus={() => setFocused(true)}
                                    onBlur={() => setFocused(false)}
                                />
                            </View>
                            {!!error && <Text style={styles.error}>{error}</Text>}

                            {/* Send OTP */}
                            <Pressable
                                onPress={onSendOtp}
                                disabled={!!loading}
                                style={({ pressed }) => [{ marginTop: 20 }, pressed && styles.pressed]}
                            >
                                <LinearGradient
                                    colors={colors.gradientOrange}
                                    start={{ x: 0, y: 0 }}
                                    end={{ x: 1, y: 1 }}
                                    style={styles.btn}
                                >
                                    {loading === 'otp' ? (
                                        <ActivityIndicator color="#fff" />
                                    ) : (
                                        <>
                                            <Text style={styles.btnText}>Send OTP</Text>
                                            <Ionicons name="arrow-forward" size={18} color="#fff" style={{ marginLeft: 8 }} />
                                        </>
                                    )}
                                </LinearGradient>
                            </Pressable>

                            <View style={styles.divider}>
                                <View style={styles.line} />
                                <Text style={styles.or}>or</Text>
                                <View style={styles.line} />
                            </View>

                            {/* Guest login */}
                            <Pressable
                                onPress={onGuest}
                                disabled={!!loading}
                                style={({ pressed }) => [styles.guestBtn, pressed && styles.pressed]}
                            >
                                {loading === 'guest' ? (
                                    <ActivityIndicator color={colors.navy} />
                                ) : (
                                    <>
                                        <Ionicons name="person-outline" size={20} color={colors.navy} />
                                        <Text style={styles.guestText}>Continue as Guest</Text>
                                    </>
                                )}
                            </Pressable>
                        </Animated.View>

                        <View style={styles.footer}>
                            <Text style={styles.footerText}>New to billbook24? </Text>
                            <Pressable onPress={() => navigation.navigate('Signup')} hitSlop={10}>
                                <Text style={styles.footerLink}>Register</Text>
                            </Pressable>
                        </View>

                        <Text style={styles.legalNote}>
                            By continuing, you agree to our{' '}
                            <Text style={styles.legalLink} onPress={() => navigation.navigate('TermsConditions')}>
                                Terms & Conditions
                            </Text>
                            {' '}and{' '}
                            <Text style={styles.legalLink} onPress={() => navigation.navigate('PrivacyPolicy')}>
                                Privacy Policy
                            </Text>
                            .
                        </Text>
                    </Animated.View>
                </ScrollView>
            </KeyboardAvoidingView>
        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.bg },
    circleTop: {
        position: 'absolute',
        top: -110,
        right: -90,
        width: 280,
        height: 280,
        borderRadius: 140,
        backgroundColor: colors.orange,
        opacity: 0.12,
    },
    circleBottom: {
        position: 'absolute',
        bottom: -120,
        left: -100,
        width: 300,
        height: 300,
        borderRadius: 150,
        backgroundColor: colors.blue,
        opacity: 0.08,
    },
    scroll: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: 22, paddingBottom: 30 },

    logoWrap: { alignItems: 'center', marginBottom: 24 },
    logo: { width: '100%', height: 100, borderRadius: 50 },

    card: {
        backgroundColor: colors.card,
        borderRadius: 26,
        padding: 24,
        borderWidth: 1,
        borderColor: '#E8ECF2',
        shadowColor: colors.navy,
        shadowOffset: { width: 0, height: 12 },
        shadowOpacity: 0.1,
        shadowRadius: 22,
        elevation: 8,
    },
    title: { fontSize: 26, fontFamily: fonts.extrabold, color: colors.navy },
    sub: { fontSize: 14, fontFamily: fonts.medium, color: colors.muted, marginTop: 4, marginBottom: 22, lineHeight: 20 },
    label: { fontSize: 13, fontFamily: fonts.semibold, color: colors.slate, marginBottom: 8 },

    inputBox: {
        flexDirection: 'row',
        alignItems: 'center',
        height: 56,
        borderWidth: 1.5,
        borderColor: colors.border,
        borderRadius: 14,
        backgroundColor: '#F9FAFC',
        paddingHorizontal: 14,
    },
    inputFocused: { borderColor: colors.orange, backgroundColor: '#fff' },
    inputError: { borderColor: colors.danger },
    flag: { fontSize: 20, marginRight: 8 },
    code: { fontSize: 16, fontFamily: fonts.bold, color: colors.navy },
    sep: { width: 1.5, height: 24, backgroundColor: colors.border, marginHorizontal: 12 },
    input: {
        flex: 1,
        height: 56,
        paddingVertical: 0,
        fontSize: 17,
        fontFamily: fonts.semibold,
        color: colors.navy,
        letterSpacing: 1,
    },
    error: { color: colors.danger, fontSize: 12, fontFamily: fonts.medium, marginTop: 6, marginLeft: 4 },

    btn: {
        height: 54,
        borderRadius: 14,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        shadowColor: colors.orangeDark,
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.35,
        shadowRadius: 14,
        elevation: 8,
    },
    btnText: { color: '#fff', fontSize: 16, fontFamily: fonts.bold, letterSpacing: 0.4 },
    pressed: { opacity: 0.9, transform: [{ scale: 0.98 }] },

    divider: { flexDirection: 'row', alignItems: 'center', marginVertical: 20 },
    line: { flex: 1, height: 1, backgroundColor: colors.border },
    or: { marginHorizontal: 12, color: colors.muted, fontSize: 12, fontFamily: fonts.semibold },

    guestBtn: {
        height: 54,
        borderRadius: 14,
        borderWidth: 1.5,
        borderColor: colors.navy,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
    },
    guestText: { color: colors.navy, fontSize: 16, fontFamily: fonts.bold },

    footer: { flexDirection: 'row', justifyContent: 'center', marginTop: 26 },
    footerText: { color: colors.muted, fontSize: 14, fontFamily: fonts.medium },
    footerLink: { color: colors.orange, fontSize: 14, fontFamily: fonts.extrabold },
    legalNote: {
        marginTop: 14,
        textAlign: 'center',
        color: colors.muted,
        fontSize: 12,
        fontFamily: fonts.medium,
        lineHeight: 18,
        paddingHorizontal: 12,
    },
    legalLink: { color: colors.navy, fontFamily: fonts.bold, textDecorationLine: 'underline' },
});