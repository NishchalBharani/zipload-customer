import { Tabs } from 'expo-router';
import { View, Text, StyleSheet, TouchableOpacity, Platform } from 'react-native';
import { Colors, FontFamily, FontSize } from '../../constants/theme';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';

function ZipLoadTabBar({ state, descriptors, navigation }: BottomTabBarProps) {
  const tabs = [
    { name: 'home',    label: 'Home',    emoji: '🏠' },
    { name: 'orders',  label: 'Orders',  emoji: '📦' },
    { name: 'profile', label: 'Profile', emoji: '👤' },
  ];

  return (
    <View style={styles.tabBarWrapper}>
      <View style={styles.tabBar}>
        {tabs.map((tab) => {
          const route = state.routes.find(r => r.name === tab.name);
          if (!route) return null;
          const isFocused = state.index === state.routes.indexOf(route);
          const onPress = () => {
            const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
            if (!isFocused && !event.defaultPrevented) navigation.navigate(route.name);
          };
          return (
            <TouchableOpacity key={tab.name} style={styles.tabItem} onPress={onPress} activeOpacity={0.7}>
              {isFocused && <View style={styles.activePill} />}
              <View style={styles.tabIconWrap}>
                <Text style={styles.tabEmoji}>{tab.emoji}</Text>
              </View>
              <Text style={[styles.tabLabel, isFocused && styles.tabLabelActive]}>{tab.label}</Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

export default function AppLayout() {
  return (
    <Tabs tabBar={(props) => <ZipLoadTabBar {...props} />} screenOptions={{ headerShown: false }}>
      <Tabs.Screen name="home" />
      <Tabs.Screen name="orders" />
      <Tabs.Screen name="profile" />
      {/* Hidden from tab bar */}
      <Tabs.Screen name="booking"     options={{ href: null }} />
      <Tabs.Screen name="tracking"    options={{ href: null }} />
      <Tabs.Screen name="rating"      options={{ href: null }} />
      <Tabs.Screen name="addresses"   options={{ href: null }} />
      <Tabs.Screen name="notifications" options={{ href: null }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  tabBarWrapper: { backgroundColor: Colors.bg, paddingBottom: Platform.OS === 'ios' ? 24 : 8, paddingTop: 8, paddingHorizontal: 16, borderTopWidth: 1, borderTopColor: Colors.border },
  tabBar: { flexDirection: 'row', backgroundColor: Colors.bgSurface, borderRadius: 20, paddingVertical: 6, paddingHorizontal: 8, borderWidth: 1, borderColor: Colors.border },
  tabItem: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 6, position: 'relative' },
  activePill: { position: 'absolute', top: 0, left: 12, right: 12, bottom: 0, backgroundColor: Colors.bgElevated, borderRadius: 14, borderWidth: 1, borderColor: Colors.primary + '40' },
  tabIconWrap: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: 12 },
  tabEmoji: { fontSize: 20 },
  tabLabel: { fontFamily: FontFamily.medium, fontSize: FontSize.xs, color: Colors.textMuted, marginTop: 2 },
  tabLabelActive: { color: Colors.primary, fontFamily: FontFamily.semiBold },
});