import React, { useEffect, useRef } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../context/AuthContext';
import { useAppAlert } from '../context/AlertContext';
import { colors, fonts } from '../theme';

// route name -> [active icon, inactive icon, label]
// Keep this in sync with <Tab.Screen name=...> in AppNavigator.
const TABS = {
    Home: ['home', 'home-outline', 'Home'],
    Invoices: ['document-text', 'document-text-outline', 'Invoices'],
    Customers: ['people', 'people-outline', 'Customers'],
    More: ['grid', 'grid-outline', 'More'],
};

const FALLBACK_TAB = ['ellipse', 'ellipse-outline', 'Tab'];

function TabItem({ focused, tab, onPress, locked = false }) {
    const safeTab = Array.isArray(tab) && tab.length >= 3 ? tab : FALLBACK_TAB;
    const anim = useRef(new Animated.Value(focused ? 1 : 0)).current;
    const press = useRef(new Animated.Value(1)).current;

    useEffect(() => {
        Animated.spring(anim, { toValue: focused ? 1 : 0, useNativeDriver: true, bounciness: 10 }).start();
    }, [focused, anim]);

    const pressTo = (v) =>
        Animated.spring(press, { toValue: v, useNativeDriver: true, speed: 30, bounciness: 6 }).start();

    return (
        <View style={{ flex: 1 }}>
            <Pressable onPress={onPress} onPressIn={() => pressTo(0.9)} onPressOut={() => pressTo(1)}>
                <Animated.View style={[styles.item, locked && { opacity: 0.55 }, { transform: [{ scale: press }] }]}>
                    <View style={styles.iconBox}>
                        <Animated.View
                            style={[
                                styles.pill,
                                {
                                    opacity: anim,
                                    transform: [{ scale: anim.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }],
                                },
                            ]}
                        />
                        <Animated.View
                            style={{
                                transform: [{ translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [0, -2] }) }],
                            }}
                        >
                            <Ionicons
                                name={focused ? safeTab[0] : safeTab[1]}
                                size={22}
                                color={focused ? colors.orange : colors.muted}
                            />
                        </Animated.View>
                        {locked ? (
                            <View style={styles.lockDot}>
                                <Ionicons name="lock-closed" size={9} color="#fff" />
                            </View>
                        ) : null}
                    </View>
                    <Text style={[styles.label, focused && styles.labelActive]} numberOfLines={1}>
                        {safeTab[2]}
                    </Text>
                </Animated.View>
            </Pressable>
        </View>
    );
}

export default function BottomBar({ state, navigation, onAddPress }) {
    const insets = useSafeAreaInsets();
    const { isPlanExpired } = useAuth();
    const { showAlert } = useAppAlert();
    const addScale = useRef(new Animated.Value(1)).current;

    if (!state || !Array.isArray(state.routes) || !navigation) return null;

    const addTo = (v) =>
        Animated.spring(addScale, { toValue: v, useNativeDriver: true, speed: 30, bounciness: 6 }).start();

    const promptBuyPlan = () => {
        showAlert({
            type: 'warning',
            icon: 'lock-closed',
            title: 'Plan Expired',
            message: 'Your plan has expired. Please buy a plan to unlock invoices, customers, products, and billing.',
            buttons: [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Buy Plan',
                    style: 'primary',
                    onPress: () => navigation.navigate('Subscriptions'),
                },
            ],
        });
    };

    const items = state.routes.map((route, index) => {
        const focused = state.index === index;
        const locked = isPlanExpired && route.name !== 'Home';
        const onPress = () => {
            if (locked) {
                promptBuyPlan();
                return;
            }
            const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
            if (!focused && !event.defaultPrevented) navigation.navigate(route.name, route.params);
        };
        return <TabItem key={route.key} focused={focused} tab={TABS[route.name]} onPress={onPress} locked={locked} />;
    });

    const mid = Math.ceil(items.length / 2);

    return (
        <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 10) }]}>
            {items.slice(0, mid)}

            <View style={styles.addWrap}>
                <Pressable
                    onPress={() => {
                        if (isPlanExpired) {
                            promptBuyPlan();
                            return;
                        }
                        if (typeof onAddPress === 'function') onAddPress();
                    }}
                    onPressIn={() => addTo(0.9)}
                    onPressOut={() => addTo(1)}
                >
                    <Animated.View style={{ transform: [{ scale: addScale }] }}>
                        <LinearGradient
                            colors={isPlanExpired ? ['#94A3B8', '#64748B'] : colors.gradientOrange}
                            style={styles.add}
                        >
                            <Ionicons name={isPlanExpired ? 'lock-closed' : 'add'} size={isPlanExpired ? 26 : 32} color="#fff" />
                        </LinearGradient>
                    </Animated.View>
                </Pressable>
            </View>

            {items.slice(mid)}
        </View>
    );
}

const styles = StyleSheet.create({
    bar: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#fff',
        paddingTop: 10,
        paddingHorizontal: 8,
        borderTopLeftRadius: 28,
        borderTopRightRadius: 28,
        shadowColor: colors.navy,
        shadowOffset: { width: 0, height: -6 },
        shadowOpacity: 0.08,
        shadowRadius: 14,
        elevation: 16,
    },
    item: { alignItems: 'center' },
    iconBox: { width: 48, height: 32, alignItems: 'center', justifyContent: 'center' },
    lockDot: {
        position: 'absolute',
        top: 1,
        right: 6,
        width: 15,
        height: 15,
        borderRadius: 8,
        backgroundColor: colors.danger,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1.5,
        borderColor: '#fff',
    },
    pill: {
        position: 'absolute',
        width: 48,
        height: 32,
        borderRadius: 16,
        backgroundColor: colors.orange + '24',
    },
    label: { fontSize: 11, color: colors.muted, fontFamily: fonts.semibold, marginTop: 2 },
    labelActive: { color: colors.orange, fontFamily: fonts.extrabold },
    addWrap: { width: 78, alignItems: 'center', marginTop: -34 },
    add: {
        width: 62,
        height: 62,
        borderRadius: 22,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 4,
        borderColor: '#fff',
        shadowColor: colors.orangeDark,
        shadowOffset: { width: 0, height: 10 },
        shadowOpacity: 0.45,
        shadowRadius: 16,
        elevation: 12,
    },
});