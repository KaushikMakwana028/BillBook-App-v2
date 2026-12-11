import React from 'react';
import { ActivityIndicator, View } from 'react-native';
import { NavigationContainer, DefaultTheme } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';

import { useAuth } from '../context/AuthContext';
import { colors } from '../theme';
import BottomBar from '../components/BottomBar';

import LoginScreen from '../screens/LoginScreen';
import SignupScreen from '../screens/SignupScreen';
import VerifyOtpScreen from '../screens/VerifyOtpScreen';
import DashboardScreen from '../screens/DashboardScreen';
import InvoicesScreen from '../screens/InvoicesScreen';
import InvoiceDetailScreen from '../screens/InvoiceDetailScreen';
import CustomersScreen from '../screens/CustomersScreen';
import CustomerDetailScreen from '../screens/CustomerDetailScreen';
import CreateSaleScreen from '../screens/CreateSaleScreen';
import MoreScreen from '../screens/MoreScreen';
import BusinessProfileScreen from '../screens/BusinessProfileScreen';
import ProductsScreen from '../screens/ProductsScreen';
import CategoriesScreen from '../screens/CategoriesScreen';
import InvoiceTemplatesScreen from '../screens/InvoiceTemplatesScreen';
import WhatsAppConnectScreen from '../screens/WhatsAppConnectScreen';
import SupportScreen from '../screens/SupportScreen';
import AboutScreen from '../screens/AboutScreen';
import SubscriptionsScreen from '../screens/SubscriptionsScreen';
import DeleteAccountScreen from '../screens/DeleteAccountScreen';
import PrivacyPolicyScreen from '../screens/PrivacyPolicyScreen';
import TermsConditionsScreen from '../screens/TermsConditionsScreen';

const Stack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();

const navTheme = {
    ...DefaultTheme,
    colors: {
        ...DefaultTheme.colors,
        background: colors.bg,
        card: colors.card,
        primary: colors.orange,
        text: colors.text,
        border: colors.border,
    },
};

function MainTabs() {
    return (
        <Tab.Navigator
            screenOptions={{ headerShown: false }}
            tabBar={(props) => (
                <BottomBar {...props} onAddPress={() => props.navigation.navigate('CreateSale')} />
            )}
        >
            <Tab.Screen name="Home" component={DashboardScreen} />
            <Tab.Screen name="Invoices" component={InvoicesScreen} />
            <Tab.Screen name="Customers" component={CustomersScreen} />
            <Tab.Screen name="More" component={MoreScreen} />
        </Tab.Navigator>
    );
}

export default function AppNavigator() {
    const { user, loading, isPlanExpired } = useAuth();

    if (loading) {
        return (
            <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg }}>
                <ActivityIndicator size="large" color={colors.orange} />
            </View>
        );
    }

    return (
        <NavigationContainer theme={navTheme}>
            <Stack.Navigator
                screenOptions={{
                    headerShown: false,
                    animation: 'fade',
                    contentStyle: { backgroundColor: colors.bg },
                }}
            >
                {user ? (
                    isPlanExpired ? (
                        <>
                            <Stack.Screen name="Main" component={MainTabs} />
                            <Stack.Screen name="Subscriptions" component={SubscriptionsScreen} options={{ animation: 'slide_from_right' }} />
                            <Stack.Screen name="PrivacyPolicy" component={PrivacyPolicyScreen} options={{ animation: 'slide_from_right' }} />
                            <Stack.Screen name="TermsConditions" component={TermsConditionsScreen} options={{ animation: 'slide_from_right' }} />
                        </>
                    ) : (
                        <>
                            <Stack.Screen name="Main" component={MainTabs} />
                            <Stack.Screen name="InvoiceDetail" component={InvoiceDetailScreen} options={{ animation: 'slide_from_right' }} />
                            <Stack.Screen name="CustomerDetail" component={CustomerDetailScreen} options={{ animation: 'slide_from_right' }} />
                            <Stack.Screen name="CreateSale" component={CreateSaleScreen} options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
                            <Stack.Screen name="BusinessProfile" component={BusinessProfileScreen} options={{ animation: 'slide_from_right' }} />
                            <Stack.Screen name="Products" component={ProductsScreen} options={{ animation: 'slide_from_right' }} />
                            <Stack.Screen name="Categories" component={CategoriesScreen} options={{ animation: 'slide_from_right' }} />
                            <Stack.Screen name="InvoiceTemplates" component={InvoiceTemplatesScreen} options={{ animation: 'slide_from_right' }} />
                            <Stack.Screen name="WhatsAppConnect" component={WhatsAppConnectScreen} options={{ animation: 'slide_from_right' }} />
                            <Stack.Screen name="Support" component={SupportScreen} options={{ animation: 'slide_from_right' }} />
                            <Stack.Screen name="About" component={AboutScreen} options={{ animation: 'slide_from_right' }} />
                            <Stack.Screen name="Subscriptions" component={SubscriptionsScreen} options={{ animation: 'slide_from_right' }} />
                            <Stack.Screen name="DeleteAccount" component={DeleteAccountScreen} options={{ animation: 'slide_from_right' }} />
                            <Stack.Screen name="PrivacyPolicy" component={PrivacyPolicyScreen} options={{ animation: 'slide_from_right' }} />
                            <Stack.Screen name="TermsConditions" component={TermsConditionsScreen} options={{ animation: 'slide_from_right' }} />
                        </>
                    )
                ) : (
                    <>
                        <Stack.Screen name="Login" component={LoginScreen} />
                        <Stack.Screen name="Signup" component={SignupScreen} />
                        <Stack.Screen name="VerifyOtp" component={VerifyOtpScreen} />
                        <Stack.Screen name="PrivacyPolicy" component={PrivacyPolicyScreen} options={{ animation: 'slide_from_right' }} />
                        <Stack.Screen name="TermsConditions" component={TermsConditionsScreen} options={{ animation: 'slide_from_right' }} />
                    </>
                )}
            </Stack.Navigator>
        </NavigationContainer>
    );
}