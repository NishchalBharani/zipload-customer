import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import { Platform } from 'react-native';
import { supabase } from './supabase';

// Configure how notifications appear when app is in foreground
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

export async function registerPushToken(userId: string): Promise<string | null> {
  // Push notifications only work on real devices
  if (!Device.isDevice) {
    console.log('Push notifications require a real device');
    return null;
  }

  try {
    // Request permission
    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;

    if (existingStatus !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }

    if (finalStatus !== 'granted') {
      console.log('Push notification permission denied');
      return null;
    }

    // Android channel
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('orders', {
        name: 'Order Updates',
        importance: Notifications.AndroidImportance.MAX,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: '#00C896',
        sound: 'default',
      });
    }

    // Get Expo push token - with error handling for missing project
    let token: string | null = null;
    try {
      const tokenData = await Notifications.getExpoPushTokenAsync();
      token = tokenData.data;
    } catch (tokenError: any) {
      // Ignore project ID errors - push still works, just won't link to EAS
      if (tokenError?.message?.includes('projectId')) {
        console.log('Push token requires EAS build for project linking');
      } else {
        console.log('Could not get push token:', tokenError?.message);
      }
    }

    if (!token) {
      return null;
    }

    // Save to Supabase
    await supabase.from('push_tokens').upsert({
      user_id: userId,
      token,
      platform: Platform.OS,
      updated_at: new Date().toISOString(),
    }, { onConflict: 'user_id' });

    return token;
  } catch (error) {
    console.log('Push token registration failed:', error);
    return null;
  }
}

// Send a local notification (for testing without a server)
export async function sendLocalNotification(title: string, body: string, data?: Record<string, unknown>) {
  try {
    await Notifications.scheduleNotificationAsync({
      content: { title, body, data, sound: 'default' },
      trigger: null, // immediate
    });
  } catch (error) {
    console.log('Local notification failed:', error);
  }
}

// Order status notification messages
export const ORDER_NOTIFICATIONS: Record<string, { title: string; body: string }> = {
  accepted:   { title: '✅ Driver Assigned!',    body: 'A driver has accepted your order and is on the way.' },
  pickup:     { title: '🏍️ Driver En Route',     body: 'Your driver is heading to the pickup location.' },
  in_transit: { title: '🚚 Order Picked Up!',    body: 'Your package is on the way to the destination.' },
  delivered:  { title: '📦 Order Delivered!',    body: 'Your package has been delivered successfully.' },
  cancelled:  { title: '❌ Order Cancelled',     body: 'Your order has been cancelled.' },
};