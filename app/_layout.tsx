import 'react-native-gesture-handler';
import { useEffect } from 'react';
import { View, ActivityIndicator, Platform } from 'react-native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { DMSans_400Regular, DMSans_500Medium, DMSans_600SemiBold, DMSans_700Bold } from '@expo-google-fonts/dm-sans';
import { Syne_600SemiBold, Syne_700Bold } from '@expo-google-fonts/syne';
import Constants from 'expo-constants';
import { useAuthStore } from '../stores/authStore';
import { Colors } from '../constants/theme';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'; // ADD THIS IMPORT

// Only import notifications outside of Expo Go
const isExpoGo = Constants.appOwnership === 'expo';

// CREATE A QUERY CLIENT INSTANCE
const queryClient = new QueryClient();

export default function RootLayout() {
  const { initialize, isLoading } = useAuthStore();

  const [fontsLoaded] = useFonts({
    Syne_600SemiBold, Syne_700Bold,
    DMSans_400Regular, DMSans_500Medium,
    DMSans_600SemiBold, DMSans_700Bold,
  });

  useEffect(() => {
    initialize();

    // Skip push notification setup in Expo Go
    if (isExpoGo) return;

    // Set up notifications only in dev builds / production
    (async () => {
      const Notifications = await import('expo-notifications');
      Notifications.setNotificationHandler({
        handleNotification: async () => ({
          shouldShowAlert: true,
          shouldPlaySound: true,
          shouldSetBadge: false,
          shouldShowBanner: true,
          shouldShowList: true,
        }),
      });
    })();
  }, []);

  if (!fontsLoaded || isLoading) {
    return (
      <View style={{ flex: 1, backgroundColor: Colors.bg, justifyContent: 'center', alignItems: 'center' }}>
        <ActivityIndicator color={Colors.primary} size="large" />
      </View>
    );
  }

  return (
    <QueryClientProvider client={queryClient}> {/* ADD THIS WRAPPER */}
      <GestureHandlerRootView style={{ flex: 1 }}>
        <SafeAreaProvider>
          <StatusBar style="light" backgroundColor={Colors.bg} />
          <Stack screenOptions={{ headerShown: false, animation: 'none' }}>
            <Stack.Screen name="index" />
            <Stack.Screen name="(auth)" />
            <Stack.Screen name="(app)" />
          </Stack>
        </SafeAreaProvider>
      </GestureHandlerRootView>
    </QueryClientProvider>
  );
}