import React, { useEffect, useRef } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, fonts } from '../theme';

/**
 * Props:
 *  title, subtitle
 *  avatar      -> string (initial letter) or a React element
 *  actions     -> [{ icon, onPress, badge }]
 *  bottomSpace -> extra bottom padding so content below can overlap the header
 *  onBack      -> shows a back button when provided
 */
export function Header({
    title,
    subtitle,
    avatar,
    actions,
    bottomSpace = 0,
    onBack,
}) {
    const insets = useSafeAreaInsets();
    const fade = useRef(new Animated.Value(0)).current;

    // defensive: treat null/undefined as empty list
    const safeActions = Array.isArray(actions) ? actions : [];

    useEffect(() => {
        Animated.timing(fade, { toValue: 1, duration: 450, useNativeDriver: true }).start();
    }, [fade]);

    return (
        <LinearGradient
            colors={colors.gradientNavy}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={[s.wrap, { paddingTop: insets.top + 14, paddingBottom: 22 + (bottomSpace || 0) }]}
        >
            <StatusBar style="light" />
            <View style={s.circle} pointerEvents="none" />

            <Animated.View
                style={[
                    s.row,
                    {
                        opacity: fade,
                        transform: [
                            { translateY: fade.interpolate({ inputRange: [0, 1], outputRange: [-10, 0] }) },
                        ],
                    },
                ]}
            >
                {onBack ? (
                    <Pressable onPress={onBack} hitSlop={8} style={s.iconBtn}>
                        <Ionicons name="chevron-back" size={22} color="#fff" />
                    </Pressable>
                ) : null}

                {avatar ? (
                    typeof avatar === 'string' ? (
                        <LinearGradient colors={colors.gradientOrange} style={s.avatar}>
                            <Text style={s.avatarText}>{avatar.slice(0, 1).toUpperCase()}</Text>
                        </LinearGradient>
                    ) : (
                        avatar
                    )
                ) : null}

                <View style={s.titleBox}>
                    <Text style={s.title} numberOfLines={1}>
                        {title ?? ''}
                    </Text>
                    {subtitle ? (
                        <Text style={s.subtitle} numberOfLines={1}>
                            {subtitle}
                        </Text>
                    ) : null}
                </View>

                {safeActions.map((a, i) => {
                    if (!a || !a.icon) return null;
                    return (
                        <Pressable key={`${a.icon}-${i}`} onPress={a.onPress} style={s.iconBtn} hitSlop={6}>
                            <Ionicons name={a.icon} size={20} color="#fff" />
                            {a.badge ? (
                                <View style={s.badge}>
                                    {typeof a.badge === 'number' ? (
                                        <Text style={s.badgeText}>{a.badge > 9 ? '9+' : a.badge}</Text>
                                    ) : null}
                                </View>
                            ) : null}
                        </Pressable>
                    );
                })}
            </Animated.View>
        </LinearGradient>
    );
}

export default Header;

const s = StyleSheet.create({
    wrap: {
        paddingHorizontal: 18,
        borderBottomLeftRadius: 28,
        borderBottomRightRadius: 28,
        overflow: 'hidden',
    },
    circle: {
        position: 'absolute',
        top: -50,
        right: -40,
        width: 180,
        height: 180,
        borderRadius: 90,
        backgroundColor: colors.orange,
        opacity: 0.18,
    },
    row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    titleBox: { flex: 1 },
    title: { fontFamily: fonts.extrabold, fontSize: 22, color: '#fff' },
    subtitle: {
        fontFamily: fonts.medium,
        fontSize: 13,
        color: 'rgba(255,255,255,0.75)',
        marginTop: 2,
    },
    avatar: {
        width: 44,
        height: 44,
        borderRadius: 22,
        alignItems: 'center',
        justifyContent: 'center',
    },
    avatarText: { fontFamily: fonts.bold, fontSize: 18, color: '#fff' },
    iconBtn: {
        width: 40,
        height: 40,
        borderRadius: 20,
        backgroundColor: 'rgba(255,255,255,0.14)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    badge: {
        position: 'absolute',
        top: 6,
        right: 6,
        minWidth: 10,
        height: 10,
        borderRadius: 5,
        backgroundColor: colors.orange,
        alignItems: 'center',
        justifyContent: 'center',
    },
    badgeText: { fontFamily: fonts.bold, fontSize: 8, color: '#fff' },
});