import React, { useEffect, useRef } from 'react';
import {
    View,
    Text,
    Image,
    Animated,
    StyleSheet,
    Dimensions,
} from 'react-native';

const { width } = Dimensions.get('window');

const NAVY = '#0D2347';
const ORANGE = '#F7941D';

export default function SplashScreen({ onFinish }) {
    const logoScale = useRef(new Animated.Value(0.75)).current;
    const logoOpacity = useRef(new Animated.Value(0)).current;

    const taglineOpacity = useRef(new Animated.Value(0)).current;
    const taglineTranslate = useRef(new Animated.Value(20)).current;

    const glowScale = useRef(new Animated.Value(0.8)).current;
    const glowOpacity = useRef(new Animated.Value(0.3)).current;

    const lineWidth = useRef(new Animated.Value(0)).current;

    useEffect(() => {
        Animated.parallel([
            Animated.spring(logoScale, {
                toValue: 1,
                friction: 6,
                tension: 60,
                useNativeDriver: true,
            }),

            Animated.timing(logoOpacity, {
                toValue: 1,
                duration: 900,
                useNativeDriver: true,
            }),

            Animated.sequence([
                Animated.delay(500),
                Animated.parallel([
                    Animated.timing(taglineOpacity, {
                        toValue: 1,
                        duration: 700,
                        useNativeDriver: true,
                    }),
                    Animated.timing(taglineTranslate, {
                        toValue: 0,
                        duration: 700,
                        useNativeDriver: true,
                    }),
                ]),
            ]),

            Animated.timing(lineWidth, {
                toValue: 1,
                duration: 1400,
                useNativeDriver: false,
            }),
        ]).start();

        Animated.loop(
            Animated.sequence([
                Animated.parallel([
                    Animated.timing(glowScale, {
                        toValue: 1.12,
                        duration: 1200,
                        useNativeDriver: true,
                    }),
                    Animated.timing(glowOpacity, {
                        toValue: 0.65,
                        duration: 1200,
                        useNativeDriver: true,
                    }),
                ]),
                Animated.parallel([
                    Animated.timing(glowScale, {
                        toValue: 0.8,
                        duration: 1200,
                        useNativeDriver: true,
                    }),
                    Animated.timing(glowOpacity, {
                        toValue: 0.25,
                        duration: 1200,
                        useNativeDriver: true,
                    }),
                ]),
            ])
        ).start();

        const timer = setTimeout(() => {
            onFinish?.();
        }, 2800);

        return () => clearTimeout(timer);
    }, []);

    return (
        <View style={styles.container}>
            {/* Decorative background */}
            <View style={styles.topCircle} />
            <View style={styles.bottomCircle} />

            {/* Animated glow */}
            <Animated.View
                style={[
                    styles.glow,
                    {
                        opacity: glowOpacity,
                        transform: [{ scale: glowScale }],
                    },
                ]}
            />

            {/* Logo */}
            <Animated.View
                style={[
                    styles.logoContainer,
                    {
                        opacity: logoOpacity,
                        transform: [{ scale: logoScale }],
                    },
                ]}
            >
                <Image
                    source={require('../../assets/logo.png')}
                    style={styles.logo}
                    resizeMode="contain"
                />
            </Animated.View>

            {/* Animated underline */}
            <View style={styles.lineTrack}>
                <Animated.View
                    style={[
                        styles.line,
                        {
                            width: lineWidth.interpolate({
                                inputRange: [0, 1],
                                outputRange: ['0%', '100%'],
                            }),
                        },
                    ]}
                />
            </View>

            {/* Tagline */}
            <Animated.View
                style={{
                    opacity: taglineOpacity,
                    transform: [{ translateY: taglineTranslate }],
                    alignItems: 'center',
                }}
            >
                <Text style={styles.tagline}>
                    BILLING <Text style={styles.separator}>|</Text> STOCK
                    <Text style={styles.separator}> | </Text> RETAIL
                </Text>

                <Text style={styles.subtitle}>
                    Simplifying your business, one bill at a time.
                </Text>
            </Animated.View>

            {/* Bottom loading indicator */}
            <View style={styles.bottom}>
                <View style={styles.loadingTrack}>
                    <Animated.View
                        style={[
                            styles.loadingBar,
                            {
                                width: lineWidth.interpolate({
                                    inputRange: [0, 1],
                                    outputRange: ['0%', '100%'],
                                }),
                            },
                        ]}
                    />
                </View>

                <Text style={styles.version}>SMART BUSINESS MANAGEMENT</Text>
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#FFFFFF',
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
    },

    topCircle: {
        position: 'absolute',
        top: -100,
        right: -100,
        width: 280,
        height: 280,
        borderRadius: 140,
        backgroundColor: '#FFF5E8',
    },

    bottomCircle: {
        position: 'absolute',
        bottom: -120,
        left: -100,
        width: 320,
        height: 320,
        borderRadius: 160,
        backgroundColor: '#F1F5FC',
    },

    glow: {
        position: 'absolute',
        width: width * 0.75,
        height: width * 0.75,
        borderRadius: width,
        backgroundColor: '#FFE5BE',
    },

    logoContainer: {
        width: width * 0.88,
        height: 120,
        alignItems: 'center',
        justifyContent: 'center',
    },

    logo: {
        width: '100%',
        height: '100%',
    },

    lineTrack: {
        width: width * 0.45,
        height: 3,
        backgroundColor: '#E8ECF3',
        marginTop: 28,
        marginBottom: 24,
        borderRadius: 5,
        overflow: 'hidden',
    },

    line: {
        height: 3,
        backgroundColor: ORANGE,
        borderRadius: 5,
    },

    tagline: {
        fontSize: 13,
        fontWeight: '800',
        color: NAVY,
        letterSpacing: 2.5,
    },

    separator: {
        color: ORANGE,
    },

    subtitle: {
        fontSize: 12,
        color: '#7B879B',
        marginTop: 12,
        letterSpacing: 0.3,
    },

    bottom: {
        position: 'absolute',
        bottom: 55,
        alignItems: 'center',
    },

    loadingTrack: {
        width: 110,
        height: 3,
        backgroundColor: '#EDF0F5',
        borderRadius: 4,
        overflow: 'hidden',
        marginBottom: 14,
    },

    loadingBar: {
        height: 3,
        backgroundColor: NAVY,
    },

    version: {
        fontSize: 9,
        fontWeight: '700',
        letterSpacing: 2,
        color: '#9AA4B5',
    },
});