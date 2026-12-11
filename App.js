import React, { useState } from 'react';
import { View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import {
  useFonts,
  Urbanist_400Regular,
  Urbanist_500Medium,
  Urbanist_600SemiBold,
  Urbanist_700Bold,
  Urbanist_800ExtraBold,
} from '@expo-google-fonts/urbanist';

import { AuthProvider } from './src/context/AuthContext';
import { AlertProvider } from './src/context/AlertContext';
import { PaymentProvider } from './src/context/PaymentContext';
import AppNavigator from './src/navigation/AppNavigator';
import SplashScreen from './src/screens/SplashScreen';
import { colors } from './src/theme';

export default function App() {
  const [splashFinished, setSplashFinished] = useState(false);

  const [fontsLoaded, fontError] = useFonts({
    Urbanist_400Regular,
    Urbanist_500Medium,
    Urbanist_600SemiBold,
    Urbanist_700Bold,
    Urbanist_800ExtraBold,
  });

  const ready = fontsLoaded || fontError;

  return (
    <SafeAreaProvider>
      <AlertProvider>
        <AuthProvider>
          <PaymentProvider>
            <View style={{ flex: 1, backgroundColor: colors.bg }}>
              <StatusBar style="dark" />

              {ready && splashFinished ? (
                <AppNavigator />
              ) : (
                <SplashScreen
                  onFinish={() => setSplashFinished(true)}
                />
              )}
            </View>
          </PaymentProvider>
        </AuthProvider>
      </AlertProvider>
    </SafeAreaProvider>
  );
}