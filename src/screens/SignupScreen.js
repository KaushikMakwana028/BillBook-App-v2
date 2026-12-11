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

export default function SignupScreen({ navigation }) {
    const insets = useSafeAreaInsets();
    const { registerInitiate } = useAuth();

    const [email, setEmail] = useState('');
    const [mobile, setMobile] = useState('');
    const [focus, setFocus] = useState(null); // 'email' | 'mobile' | null
    const [errors, setErrors] = useState({});
    const [loading, setLoading] = useState(false);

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

    const validate = () => {
        const e = {};
        if (!/^\S+@\S+\.\S+$/.test(email.trim())) e.email = 'Enter a valid email address';
        if (!/^\d{10}$/.test(mobile)) e.mobile = 'Enter a valid 10-digit mobile number';
        setErrors(e);
        return Object.keys(e).length === 0;
    };

    const onSubmit = async () => {
        if (!validate()) return shake();
        setLoading(true);
        try {
            const cleanEmail = email.trim();
            const res = await registerInitiate(cleanEmail, mobile);
            if (res?.status) {
                navigation.navigate('VerifyOtp', {
                    mobile,
                    email: cleanEmail,
                    mode: 'signup',
                    autoOtp: res?.data?.otp ? String(res.data.otp) : '',
                });
            } else {
                const msg = res?.message || 'Could not send OTP';
                if (msg.toLowerCase().includes('already registered')) {
                    Alert.alert('Account Exists', msg, [
                        { text: 'Cancel', style: 'cancel' },
                        { text: 'Sign In', onPress: () => navigation.goBack() },
                    ]);
                } else {
                    setErrors({ mobile: msg });
                    shake();
                }
            }
        } catch (e) {
            setErrors({ mobile: e.response?.data?.message || e.message || 'Could not send OTP' });
            shake();
        } finally {
            setLoading(false);
        }
    };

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
                    contentContainerStyle={[styles.scroll, { paddingTop: insets.top + 60 }]}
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
                            <Text style={styles.title}>Create your account</Text>
                            <Text style={styles.sub}>Register with your email and mobile number</Text>

                            {/* Email */}
                            <Text style={styles.label}>Email address</Text>
                            <View
                                style={[
                                    styles.inputBox,
                                    focus === 'email' && styles.inputFocused,
                                    !!errors.email && styles.inputError,
                                ]}
                            >
                                <Ionicons
                                    name="mail-outline"
                                    size={20}
                                    color={focus === 'email' ? colors.orange : colors.muted}
                                    style={{ marginRight: 12 }}
                                />
                                <TextInput
                                    value={email}
                                    onChangeText={(t) => {
                                        setEmail(t);
                                        setErrors((p) => ({ ...p, email: undefined }));
                                    }}
                                    placeholder="you@business.com"
                                    placeholderTextColor={colors.muted}
                                    keyboardType="email-address"
                                    autoCapitalize="none"
                                    autoCorrect={false}
                                    style={styles.input}
                                    onFocus={() => setFocus('email')}
                                    onBlur={() => setFocus(null)}
                                />
                            </View>
                            {!!errors.email && <Text style={styles.error}>{errors.email}</Text>}

                            {/* Mobile */}
                            <Text style={[styles.label, { marginTop: 16 }]}>Mobile number</Text>
                            <View
                                style={[
                                    styles.inputBox,
                                    focus === 'mobile' && styles.inputFocused,
                                    !!errors.mobile && styles.inputError,
                                ]}
                            >
                                <Text style={styles.flag}>🇮🇳</Text>
                                <Text style={styles.code}>+91</Text>
                                <View style={styles.sep} />
                                <TextInput
                                    value={mobile}
                                    onChangeText={(t) => {
                                        setMobile(t.replace(/\D/g, ''));
                                        setErrors((p) => ({ ...p, mobile: undefined }));
                                    }}
                                    placeholder="98765 43210"
                                    placeholderTextColor={colors.muted}
                                    keyboardType="phone-pad"
                                    maxLength={10}
                                    style={[styles.input, { letterSpacing: 1 }]}
                                    onFocus={() => setFocus('mobile')}
                                    onBlur={() => setFocus(null)}
                                />
                            </View>
                            {!!errors.mobile && <Text style={styles.error}>{errors.mobile}</Text>}

                            <View style={styles.note}>
                                <Ionicons name="shield-checkmark-outline" size={18} color={colors.blue} />
                                <Text style={styles.noteText}>We'll send a 6-digit OTP to verify your mobile number.</Text>
                            </View>

                            {/* Send OTP */}
                            <Pressable
                                onPress={onSubmit}
                                disabled={loading}
                                style={({ pressed }) => [{ marginTop: 20 }, pressed && styles.pressed]}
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
                                        <>
                                            <Text style={styles.btnText}>Send OTP</Text>
                                            <Ionicons name="arrow-forward" size={18} color="#fff" style={{ marginLeft: 8 }} />
                                        </>
                                    )}
                                </LinearGradient>
                            </Pressable>
                        </Animated.View>

                        <View style={styles.footer}>
                            <Text style={styles.footerText}>Already have an account? </Text>
                            <Pressable onPress={() => navigation.goBack()} hitSlop={10}>
                                <Text style={styles.footerLink}>Login</Text>
                            </Pressable>
                        </View>

                        <Text style={styles.legalNote}>
                            By creating an account, you agree to our{' '}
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
    sub: { fontSize: 14, fontFamily: fonts.medium, color: colors.muted, marginTop: 4, marginBottom: 22 },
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
        fontSize: 16,
        fontFamily: fonts.semibold,
        color: colors.navy,
    },
    error: { color: colors.danger, fontSize: 12, fontFamily: fonts.medium, marginTop: 6, marginLeft: 4 },

    note: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: colors.blue + '12',
        borderRadius: 12,
        padding: 12,
        marginTop: 18,
    },
    noteText: { flex: 1, marginLeft: 10, fontSize: 12.5, fontFamily: fonts.medium, color: colors.slate, lineHeight: 18 },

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