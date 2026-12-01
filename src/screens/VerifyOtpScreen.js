import React, { useEffect, useRef, useState } from 'react';
import {
    ActivityIndicator,
    Animated,
    Easing,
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

const OTP_LENGTH = 6;
const RESEND_SECONDS = 30;

export default function VerifyOtpScreen({ navigation, route }) {
    const { mobile = '', email = '', mode = 'login', autoOtp = '' } = route?.params || {};
    const insets = useSafeAreaInsets();
    const { verifyOtp, resendOtp, registerInitiate } = useAuth();

    const [otp, setOtp] = useState(autoOtp && String(autoOtp).length === OTP_LENGTH ? String(autoOtp) : '');
    const [focused, setFocused] = useState(false);
    const [error, setError] = useState('');
    const [info, setInfo] = useState('');
    const [loading, setLoading] = useState(false);
    const [seconds, setSeconds] = useState(RESEND_SECONDS);
    const inputRef = useRef(null);

    // entrance animation
    const anim = useRef(new Animated.Value(0)).current;
    useEffect(() => {
        Animated.timing(anim, {
            toValue: 1,
            duration: 550,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
        }).start();
        const t = setTimeout(() => inputRef.current?.focus(), 500);
        return () => clearTimeout(t);
    }, []);

    // shake on error
    const shakeX = useRef(new Animated.Value(0)).current;
    const shake = () =>
        Animated.sequence(
            [-10, 10, -8, 8, -4, 0].map((v) =>
                Animated.timing(shakeX, { toValue: v, duration: 50, useNativeDriver: true })
            )
        ).start();

    // resend countdown
    useEffect(() => {
        if (seconds <= 0) return;
        const t = setTimeout(() => setSeconds((s) => s - 1), 1000);
        return () => clearTimeout(t);
    }, [seconds]);

    const onVerify = async () => {
        if (otp.length < OTP_LENGTH) {
            setError(`Enter the ${OTP_LENGTH}-digit OTP`);
            return shake();
        }
        setError('');
        setLoading(true);
        try {
            await verifyOtp({ mobile, otp, mode, email });
            // on success the navigator switches to the dashboard automatically
        } catch (e) {
            setError(e.response?.data?.message || e.message || 'Verification failed');
            setOtp('');
            shake();
            setLoading(false);
            inputRef.current?.focus();
        }
    };

    const onResend = async () => {
        if (seconds > 0) return;
        try {
            const res = mode === 'signup'
                ? await registerInitiate(email, mobile)
                : await resendOtp(mobile);
            if (res?.status) {
                setOtp(res?.data?.otp && String(res.data.otp).length === OTP_LENGTH ? String(res.data.otp) : '');
                setError('');
                setInfo('A new OTP has been sent');
                setSeconds(RESEND_SECONDS);
            } else {
                setError(res?.message || 'Could not resend OTP');
            }
        } catch (e) {
            setError(e.response?.data?.message || e.message || 'Could not resend OTP');
        }
    };

    const prettyMobile = `+91 ${mobile.slice(0, 5)} ${mobile.slice(5)}`;
    const mm = String(Math.floor(seconds / 60)).padStart(2, '0');
    const ss = String(seconds % 60).padStart(2, '0');
    const activeIndex = Math.min(otp.length, OTP_LENGTH - 1);

    return (
        <View style={styles.container}>
            <StatusBar style="dark" />
            <View style={styles.circleTop} />
            <View style={styles.circleBottom} />

            <Pressable
                onPress={() => navigation.goBack()}
                style={[styles.back, { top: insets.top + 10 }]}
                hitSlop={8}
            >
                <Ionicons name="arrow-back" size={22} color={colors.navy} />
            </Pressable>

            <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
                <ScrollView
                    contentContainerStyle={[styles.scroll, { paddingTop: insets.top + 70 }]}
                    keyboardShouldPersistTaps="handled"
                    showsVerticalScrollIndicator={false}
                >
                    <Animated.View
                        style={{
                            opacity: anim,
                            transform: [{ translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [30, 0] }) }],
                        }}
                    >
                        {/* Icon */}
                        <View style={{ alignItems: 'center', marginBottom: 24 }}>
                            <LinearGradient colors={colors.gradientOrange} style={styles.iconBox}>
                                <Ionicons name="shield-checkmark" size={38} color="#fff" />
                            </LinearGradient>
                        </View>

                        <Animated.View style={[styles.card, { transform: [{ translateX: shakeX }] }]}>
                            <Text style={styles.title}>Verify OTP</Text>
                            <Text style={styles.sub}>
                                We've sent a 6-digit code to{'\n'}
                                <Text style={styles.mobile}>{prettyMobile}</Text>
                            </Text>
                            <Pressable onPress={() => navigation.goBack()} hitSlop={8} style={{ alignSelf: 'flex-start' }}>
                                <Text style={styles.change}>Wrong number? Change</Text>
                            </Pressable>

                            {/* OTP boxes (one invisible input sits on top and receives the typing) */}
                            <View style={styles.otpWrap}>
                                <View style={styles.otpRow}>
                                    {Array.from({ length: OTP_LENGTH }).map((_, i) => (
                                        <View
                                            key={i}
                                            style={[
                                                styles.otpBox,
                                                !!otp[i] && styles.otpBoxFilled,
                                                focused && i === activeIndex && styles.otpBoxActive,
                                                !!error && styles.otpBoxError,
                                            ]}
                                        >
                                            <Text style={styles.otpDigit}>{otp[i] || ''}</Text>
                                        </View>
                                    ))}
                                </View>
                                <TextInput
                                    ref={inputRef}
                                    value={otp}
                                    onChangeText={(t) => {
                                        setOtp(t.replace(/\D/g, '').slice(0, OTP_LENGTH));
                                        setError('');
                                        setInfo('');
                                    }}
                                    keyboardType="number-pad"
                                    maxLength={OTP_LENGTH}
                                    textContentType="oneTimeCode"
                                    autoComplete="sms-otp"
                                    caretHidden
                                    style={styles.hiddenInput}
                                    onFocus={() => setFocused(true)}
                                    onBlur={() => setFocused(false)}
                                />
                            </View>

                            {!!error && <Text style={styles.error}>{error}</Text>}
                            {!!info && !error && <Text style={styles.info}>{info}</Text>}

                            {/* Verify */}
                            <Pressable
                                onPress={onVerify}
                                disabled={loading}
                                style={({ pressed }) => [{ marginTop: 22 }, pressed && styles.pressed]}
                            >
                                <LinearGradient
                                    colors={colors.gradientOrange}
                                    start={{ x: 0, y: 0 }}
                                    end={{ x: 1, y: 1 }}
                                    style={styles.btn}
                                >
                                    {loading ? (
                                        <ActivityIndicator color="#fff" />
                                    ) : (
                                        <Text style={styles.btnText}>{mode === 'signup' ? 'Verify & Create Account' : 'Verify & Login'}</Text>
                                    )}
                                </LinearGradient>
                            </Pressable>

                            {/* Resend */}
                            <View style={styles.resendRow}>
                                {seconds > 0 ? (
                                    <Text style={styles.resendText}>
                                        Resend OTP in{' '}
                                        <Text style={styles.timer}>
                                            {mm}:{ss}
                                        </Text>
                                    </Text>
                                ) : (
                                    <>
                                        <Text style={styles.resendText}>Didn't receive the code? </Text>
                                        <Pressable onPress={onResend} hitSlop={10}>
                                            <Text style={styles.resendLink}>Resend</Text>
                                        </Pressable>
                                    </>
                                )}
                            </View>

                            {__DEV__ && !!autoOtp && <Text style={styles.demo}>OTP: {autoOtp}</Text>}
                        </Animated.View>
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
    back: {
        position: 'absolute',
        left: 20,
        width: 42,
        height: 42,
        borderRadius: 14,
        backgroundColor: '#fff',
        borderWidth: 1,
        borderColor: '#E8ECF2',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 5,
    },
    scroll: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: 20, paddingBottom: 30 },

    iconBox: {
        width: 78,
        height: 78,
        borderRadius: 26,
        alignItems: 'center',
        justifyContent: 'center',
        transform: [{ rotate: '-6deg' }],
        shadowColor: colors.orangeDark,
        shadowOffset: { width: 0, height: 10 },
        shadowOpacity: 0.35,
        shadowRadius: 16,
        elevation: 10,
    },

    card: {
        backgroundColor: colors.card,
        borderRadius: 26,
        paddingHorizontal: 18,
        paddingVertical: 24,
        borderWidth: 1,
        borderColor: '#E8ECF2',
        shadowColor: colors.navy,
        shadowOffset: { width: 0, height: 12 },
        shadowOpacity: 0.1,
        shadowRadius: 22,
        elevation: 8,
    },
    title: { fontSize: 26, fontFamily: fonts.extrabold, color: colors.navy },
    sub: { fontSize: 14, fontFamily: fonts.medium, color: colors.muted, marginTop: 6, lineHeight: 22 },
    mobile: { fontFamily: fonts.bold, color: colors.navy },
    change: { fontSize: 13, fontFamily: fonts.bold, color: colors.orange, marginTop: 6 },

    otpWrap: { marginTop: 24 },
    otpRow: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8 },
    otpBox: {
        flex: 1,
        maxWidth: 44,
        minWidth: 36,
        height: 52,
        borderRadius: 14,
        borderWidth: 1.5,
        borderColor: colors.border,
        backgroundColor: '#F9FAFC',
        alignItems: 'center',
        justifyContent: 'center',
    },
    otpBoxFilled: { backgroundColor: '#fff', borderColor: colors.blue },
    otpBoxActive: { borderColor: colors.orange, backgroundColor: '#fff' },
    otpBoxError: { borderColor: colors.danger },
    otpDigit: { fontSize: 22, fontFamily: fonts.extrabold, color: colors.navy },
    hiddenInput: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, opacity: 0 },

    error: { color: colors.danger, fontSize: 12.5, fontFamily: fonts.medium, marginTop: 12, textAlign: 'center' },
    info: { color: colors.success, fontSize: 12.5, fontFamily: fonts.medium, marginTop: 12, textAlign: 'center' },

    btn: {
        height: 54,
        borderRadius: 14,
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

    resendRow: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', marginTop: 20 },
    resendText: { fontSize: 13.5, fontFamily: fonts.medium, color: colors.muted },
    timer: { fontFamily: fonts.bold, color: colors.navy },
    resendLink: { fontSize: 13.5, fontFamily: fonts.extrabold, color: colors.orange },

    demo: { textAlign: 'center', marginTop: 14, fontSize: 12, fontFamily: fonts.semibold, color: colors.slate },
});