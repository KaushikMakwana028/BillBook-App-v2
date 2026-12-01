import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Header from '../components/Header';
import { colors, fonts } from '../theme';

export default function PlaceholderScreen({ route }) {
    const anim = useRef(new Animated.Value(0)).current;

    useEffect(() => {
        Animated.timing(anim, {
            toValue: 1,
            duration: 500,
            delay: 200,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
        }).start();
    }, []);

    return (
        <View style={styles.container}>
            <Header title={route.name} subtitle="billbook24" />
            <View style={styles.center}>
                <Animated.View
                    style={{
                        alignItems: 'center',
                        opacity: anim,
                        transform: [{ translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [24, 0] }) }],
                    }}
                >
                    <View style={styles.iconBox}>
                        <Ionicons name="construct-outline" size={38} color={colors.orange} />
                    </View>
                    <Text style={styles.title}>Coming soon</Text>
                    <Text style={styles.sub}>The {route.name} screen is under construction.</Text>
                </Animated.View>
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.bg },
    center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 30 },
    iconBox: {
        width: 80,
        height: 80,
        borderRadius: 26,
        backgroundColor: colors.orange + '1F',
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 16,
    },
    title: { fontSize: 20, fontFamily: fonts.extrabold, color: colors.navy },
    sub: { fontSize: 14, fontFamily: fonts.medium, color: colors.muted, marginTop: 6, textAlign: 'center' },
});