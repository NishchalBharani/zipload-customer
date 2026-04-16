import { useState, useEffect, useRef, useCallback } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, ScrollView,
  TextInput, Animated, Easing, StatusBar, Alert,
  ActivityIndicator, RefreshControl, Linking,
} from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Location from 'expo-location';
import * as Haptics from 'expo-haptics';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import NetInfo from '@react-native-community/netinfo';
import { useAuthStore } from '../../stores/authStore';
import { supabase, handleSupabaseError, withRetry } from '../../lib/supabase';
import { Colors, FontFamily, FontSize, Spacing, Radius, VehicleConfig } from '../../constants/theme';
import { VehicleType, VehiclePricing, Order } from '../../types';
import { useBookingStore } from '../../stores/bookingStore';

const GREETING = () => {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
};

export default function HomeScreen() {
  const { user, signOut } = useAuthStore();
  const { 
    pickup, 
    drop, 
    selectedVehicle, 
    setPickup, 
    setDrop, 
    setSelectedVehicle,
  } = useBookingStore();
  
  const [pricing, setPricing] = useState<VehiclePricing[]>([]);
  const [pickupText, setPickupText] = useState(pickup?.address ?? '');
  const [dropText, setDropText] = useState(drop?.address ?? '');
  const [isLoadingLocation, setIsLoadingLocation] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [isOffline, setIsOffline] = useState(false);
  
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(30)).current;
  const vehicleAnims = useRef<Animated.Value[]>([]).current;

  // Initialize vehicle animations
  useEffect(() => {
    const vehicleTypes = Object.keys(VehicleConfig);
    vehicleTypes.forEach(() => {
      vehicleAnims.push(new Animated.Value(0));
    });
  }, []);

  // Check network status
  useEffect(() => {
    const unsubscribe = NetInfo.addEventListener(state => {
      setIsOffline(!state.isInternetReachable);
    });
    return () => unsubscribe();
  }, []);

  // Entrance animations
  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeAnim, { 
        toValue: 1, 
        duration: 500, 
        useNativeDriver: true 
      }),
      Animated.timing(slideAnim, { 
        toValue: 0, 
        duration: 500, 
        easing: Easing.out(Easing.quad), 
        useNativeDriver: true 
      }),
    ]).start();

    if (vehicleAnims.length > 0) {
      Animated.stagger(100, vehicleAnims.map(anim =>
        Animated.spring(anim, { 
          toValue: 1, 
          useNativeDriver: true, 
          tension: 60, 
          friction: 8 
        })
      )).start();
    }

    fetchPricing();
  }, []);

  // Query for recent orders
  const { 
    data: recentOrders = [], 
    isLoading: ordersLoading,
    error: ordersError,
    refetch: refetchOrders 
  } = useQuery<Order[]>({
    queryKey: ['recent-orders', user?.id],
    queryFn: async () => {
      if (!user?.id) return [];
      
      const { data, error } = await withRetry(async () => {
        const result = await supabase
          .from('orders')
          .select('*')
          .eq('customer_id', user.id)
          .order('created_at', { ascending: false })
          .limit(5);
        
        return result;
      });

      if (error) throw error;
      return (data as Order[]) || [];
    },
    enabled: !!user?.id && !isOffline,
    staleTime: 1000 * 60 * 5, // 5 minutes
  });

  const fetchPricing = async () => {
    try {
      const { data, error } = await withRetry(async () => {
        const result = await supabase
          .from('vehicle_pricing')
          .select('*')
          .eq('is_active', true)
          .order('base_fare', { ascending: true });
        
        return result;
      });
      
      if (error) throw error;
      if (data) setPricing(data as VehiclePricing[]);
    } catch (error) {
      console.error('Error fetching pricing:', error);
      Alert.alert('Error', 'Failed to load vehicle pricing');
    }
  };

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    await Promise.all([
      fetchPricing(),
      refetchOrders(),
    ]);
    setRefreshing(false);
  }, [refetchOrders]);

  const getCurrentLocation = async () => {
    try {
      setIsLoadingLocation(true);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert(
          'Location Permission',
          'Please enable location access to use this feature.',
          [
            { text: 'Cancel', style: 'cancel' },
            { 
              text: 'Settings', 
              onPress: () => Linking.openSettings() 
            }
          ]
        );
        return;
      }

      const location = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });

      // Reverse geocode to get address
      const addresses = await Location.reverseGeocodeAsync({
        latitude: location.coords.latitude,
        longitude: location.coords.longitude,
      });

      const address = addresses[0];
      const addressString = [
        address?.street,
        address?.district,
        address?.city,
        address?.region,
      ].filter(Boolean).join(', ');

      setPickup({
        latitude: location.coords.latitude,
        longitude: location.coords.longitude,
        address: addressString || 'Current Location',
        name: 'Current Location',
      });

      setPickupText(addressString || 'Current Location');

      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (error) {
      console.error('Error getting location:', error);
      Alert.alert('Error', 'Failed to get current location');
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    } finally {
      setIsLoadingLocation(false);
    }
  };

  const canContinue = pickupText.trim().length > 5 && dropText.trim().length > 5 && selectedVehicle;

  const handleContinue = () => {
    if (!canContinue) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      return;
    }

    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    
    // Save to store
    setPickup({ 
      latitude: 0,
      longitude: 0, 
      address: pickupText,
      name: pickupText.split(',')[0],
    });
    
    setDrop({ 
      latitude: 0, 
      longitude: 0, 
      address: dropText,
      name: dropText.split(',')[0],
    });

    router.push('/(app)/booking/details');
  };

  const handleVehicleSelect = (vehicle: VehicleType, index: number) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    
    if (vehicleAnims[index]) {
      Animated.sequence([
        Animated.timing(vehicleAnims[index], { 
          toValue: 0.92, 
          duration: 80, 
          useNativeDriver: true 
        }),
        Animated.spring(vehicleAnims[index], { 
          toValue: 1, 
          useNativeDriver: true, 
          tension: 100, 
          friction: 5 
        }),
      ]).start();
    }
    
    setSelectedVehicle(vehicle);
  };

  const getPricingForVehicle = (vehicle: VehicleType) => {
    return pricing.find(p => p.vehicle === vehicle);
  };

  const handleOrderPress = (orderId: string) => {
    router.push({
      pathname: '/(app)/tracking/[orderId]',
      params: { orderId }
    });
  };

  // Show offline banner
  if (isOffline) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.offlineContainer}>
          <Text style={styles.offlineEmoji}>📡</Text>
          <Text style={styles.offlineTitle}>No Internet Connection</Text>
          <Text style={styles.offlineText}>
            Please check your connection and try again
          </Text>
          <TouchableOpacity 
            style={styles.offlineButton}
            onPress={() => NetInfo.fetch()}
          >
            <Text style={styles.offlineButtonText}>Retry</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor={Colors.bg} />
      <ScrollView
        style={styles.scrollView}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl 
            refreshing={refreshing} 
            onRefresh={handleRefresh}
            tintColor={Colors.primary}
          />
        }
      >
        {/* Header */}
        <Animated.View style={[
          styles.header, 
          { opacity: fadeAnim, transform: [{ translateY: slideAnim }] }
        ]}>
          <View>
            <Text style={styles.greeting}>
              {GREETING()}, {user?.full_name?.split(' ')[0] || 'there'} 👋
            </Text>
            <Text style={styles.headerTitle}>
              Where to{'\n'}deliver today?
            </Text>
          </View>
          <TouchableOpacity 
            style={styles.profileBtn} 
            onPress={() => router.push('/(app)/profile')}
            activeOpacity={0.7}
          >
            <Text style={styles.profileEmoji}>
              {user?.avatar_url ? '📸' : '👤'}
            </Text>
          </TouchableOpacity>
        </Animated.View>

        {/* Location Card */}
        <Animated.View style={[
          styles.locationCard, 
          { opacity: fadeAnim, transform: [{ translateY: slideAnim }] }
        ]}>
          <View style={styles.locationRow}>
            <View style={styles.dotContainer}>
              <View style={styles.dotGreen} />
              <View style={styles.dottedLine} />
            </View>
            <View style={styles.locationInputWrapper}>
              <Text style={styles.locationLabel}>PICKUP</Text>
              <View style={styles.locationInputRow}>
                <TextInput
                  style={styles.locationInput}
                  value={pickupText}
                  onChangeText={setPickupText}
                  placeholder="Enter pickup address"
                  placeholderTextColor={Colors.textMuted}
                  returnKeyType="next"
                  editable={!isLoadingLocation}
                />
                <TouchableOpacity
                  style={styles.locationIconBtn}
                  onPress={getCurrentLocation}
                  disabled={isLoadingLocation}
                >
                  {isLoadingLocation ? (
                    <ActivityIndicator size="small" color={Colors.primary} />
                  ) : (
                    <Text style={styles.locationIcon}>📍</Text>
                  )}
                </TouchableOpacity>
              </View>
            </View>
          </View>

          <View style={styles.locationDivider} />

          <View style={styles.locationRow}>
            <View style={styles.dotContainer}>
              <View style={styles.dotRed} />
            </View>
            <View style={styles.locationInputWrapper}>
              <Text style={styles.locationLabel}>DROP</Text>
              <TextInput
                style={styles.locationInput}
                value={dropText}
                onChangeText={setDropText}
                placeholder="Enter drop address"
                placeholderTextColor={Colors.textMuted}
                returnKeyType="done"
              />
            </View>
          </View>
        </Animated.View>

        {/* Vehicle Selection */}
        <Text style={styles.sectionTitle}>Select Vehicle</Text>
        <View style={styles.vehicleGrid}>
          {(Object.keys(VehicleConfig) as VehicleType[]).map((vehicle, index) => {
            const config = VehicleConfig[vehicle];
            const price = getPricingForVehicle(vehicle);
            const isSelected = selectedVehicle === vehicle;
            
            return (
              <Animated.View 
                key={vehicle} 
                style={{ 
                  transform: [{ scale: vehicleAnims[index] || 1 }], 
                  flex: 1 
                }}
              >
                <TouchableOpacity
                  style={[
                    styles.vehicleCard, 
                    isSelected && styles.vehicleCardSelected,
                    !price && styles.vehicleCardDisabled
                  ]}
                  onPress={() => handleVehicleSelect(vehicle, index)}
                  disabled={!price}
                  activeOpacity={0.85}
                >
                  {isSelected && (
                    <View style={styles.selectedBadge}>
                      <Text style={styles.selectedBadgeText}>✓</Text>
                    </View>
                  )}
                  <Text style={styles.vehicleEmoji}>{config.emoji}</Text>
                  <Text style={[
                    styles.vehicleLabel, 
                    isSelected && styles.vehicleLabelSelected
                  ]}>
                    {config.label}
                  </Text>
                  <Text style={styles.vehicleSubtitle}>{config.subtitle}</Text>
                  {price ? (
                    <View style={styles.priceTag}>
                      <Text style={styles.priceText}>₹{price.base_fare}</Text>
                      <Text style={styles.priceSubtext}>base</Text>
                    </View>
                  ) : (
                    <Text style={styles.unavailableText}>N/A</Text>
                  )}
                </TouchableOpacity>
              </Animated.View>
            );
          })}
        </View>

        {/* Pricing info strip */}
        {selectedVehicle && getPricingForVehicle(selectedVehicle) && (
          <View style={styles.infoStrip}>
            {(() => {
              const p = getPricingForVehicle(selectedVehicle)!;
              return (
                <>
                  <View style={styles.infoItem}>
                    <Text style={styles.infoValue}>₹{p.base_fare}</Text>
                    <Text style={styles.infoLabel}>Base fare</Text>
                  </View>
                  <View style={styles.infoSep} />
                  <View style={styles.infoItem}>
                    <Text style={styles.infoValue}>₹{p.per_km_rate}/km</Text>
                    <Text style={styles.infoLabel}>Distance</Text>
                  </View>
                  <View style={styles.infoSep} />
                  <View style={styles.infoItem}>
                    <Text style={styles.infoValue}>₹{p.per_kg_rate}/kg</Text>
                    <Text style={styles.infoLabel}>Weight</Text>
                  </View>
                </>
              );
            })()}
          </View>
        )}

        {/* CTA */}
        <TouchableOpacity
          style={[
            styles.ctaButton, 
            !canContinue && styles.ctaDisabled
          ]}
          onPress={handleContinue}
          disabled={!canContinue}
          activeOpacity={0.9}
        >
          <Text style={[
            styles.ctaText, 
            !canContinue && styles.ctaTextDisabled
          ]}>
            {canContinue 
              ? 'See Price & Continue →' 
              : 'Enter pickup & drop to continue'}
          </Text>
        </TouchableOpacity>

        {/* Recent orders */}
        <Text style={styles.sectionTitle}>Recent Deliveries</Text>
        
        {ordersLoading ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator color={Colors.primary} size="large" />
          </View>
        ) : ordersError ? (
          <View style={styles.errorContainer}>
            <Text style={styles.errorEmoji}>⚠️</Text>
            <Text style={styles.errorText}>Failed to load orders</Text>
            <TouchableOpacity onPress={() => refetchOrders()}>
              <Text style={styles.retryText}>Tap to retry</Text>
            </TouchableOpacity>
          </View>
        ) : recentOrders.length === 0 ? (
          <View style={styles.emptyRecent}>
            <Text style={styles.emptyEmoji}>📦</Text>
            <Text style={styles.emptyText}>No deliveries yet</Text>
            <Text style={styles.emptySubtext}>
              Your recent orders will appear here
            </Text>
          </View>
        ) : (
          <View style={styles.recentList}>
            {recentOrders.map((order) => (
              <TouchableOpacity
                key={order.id}
                style={styles.recentItem}
                onPress={() => handleOrderPress(order.id)}
                activeOpacity={0.7}
              >
                <View style={styles.recentItemLeft}>
                  <View style={[
                    styles.recentStatus,
                    { backgroundColor: getStatusColor(order.status) }
                  ]} />
                  <View>
                    <Text style={styles.recentOrderNumber}>
                      #{order.order_number.slice(-6)}
                    </Text>
                    <Text style={styles.recentOrderAddress} numberOfLines={1}>
                      {order.drop_address}
                    </Text>
                  </View>
                </View>
                <View style={styles.recentItemRight}>
                  <Text style={styles.recentOrderAmount}>
                    ₹{order.total_fare}
                  </Text>
                  <Text style={styles.recentOrderDate}>
                    {new Date(order.created_at).toLocaleDateString()}
                  </Text>
                </View>
              </TouchableOpacity>
            ))}
          </View>
        )}

        {/* Test sign out - remove in production */}
        {__DEV__ && (
          <TouchableOpacity 
            style={styles.devSignOut}
            onPress={signOut}
          >
            <Text style={styles.devSignOutText}>Sign Out (Dev Only)</Text>
          </TouchableOpacity>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

// Helper function for status colors
const getStatusColor = (status: string): string => {
  switch (status) {
    case 'delivered': return Colors.success;
    case 'cancelled': return Colors.error;
    case 'in_transit': return Colors.primary;
    default: return Colors.accent;
  }
};

const styles = StyleSheet.create({
  container: { 
    flex: 1, 
    backgroundColor: Colors.bg 
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: { 
    paddingHorizontal: Spacing.base, 
    paddingBottom: Spacing['4xl'] 
  },
  header: { 
    flexDirection: 'row', 
    justifyContent: 'space-between', 
    alignItems: 'flex-start', 
    paddingVertical: Spacing.xl 
  },
  greeting: { 
    fontFamily: FontFamily.regular, 
    fontSize: FontSize.sm, 
    color: Colors.textSecondary, 
    marginBottom: Spacing.xs 
  },
  headerTitle: { 
    fontFamily: FontFamily.displayBold, 
    fontSize: FontSize['2xl'], 
    color: Colors.textPrimary, 
    lineHeight: 36, 
    letterSpacing: -0.5 
  },
  profileBtn: { 
    width: 44, 
    height: 44, 
    borderRadius: Radius.full, 
    backgroundColor: Colors.bgSurface, 
    alignItems: 'center', 
    justifyContent: 'center', 
    borderWidth: 1, 
    borderColor: Colors.border 
  },
  profileEmoji: { 
    fontSize: 20 
  },
  locationCard: { 
    backgroundColor: Colors.bgSurface, 
    borderRadius: Radius.xl, 
    padding: Spacing.base, 
    marginBottom: Spacing.xl, 
    borderWidth: 1, 
    borderColor: Colors.border 
  },
  locationRow: { 
    flexDirection: 'row', 
    alignItems: 'center', 
    paddingVertical: Spacing.sm 
  },
  dotContainer: { 
    width: 24, 
    alignItems: 'center', 
    marginRight: Spacing.sm 
  },
  dotGreen: { 
    width: 12, 
    height: 12, 
    borderRadius: 6, 
    backgroundColor: Colors.primary 
  },
  dotRed: { 
    width: 12, 
    height: 12, 
    borderRadius: 6, 
    backgroundColor: Colors.accent 
  },
  dottedLine: { 
    width: 2, 
    height: 20, 
    backgroundColor: Colors.border, 
    marginTop: 4 
  },
  locationInputWrapper: { 
    flex: 1 
  },
  locationInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  locationInput: { 
    flex: 1,
    fontFamily: FontFamily.medium, 
    fontSize: FontSize.base, 
    color: Colors.textPrimary, 
    paddingVertical: 4 
  },
  locationIconBtn: {
    width: 36,
    height: 36,
    borderRadius: Radius.full,
    backgroundColor: Colors.bgElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  locationIcon: {
    fontSize: 18,
  },
  locationLabel: { 
    fontFamily: FontFamily.bold, 
    fontSize: FontSize.xs, 
    color: Colors.textMuted, 
    letterSpacing: 1.5, 
    marginBottom: 2 
  },
  locationDivider: { 
    height: 1, 
    backgroundColor: Colors.border, 
    marginLeft: 36, 
    marginVertical: 4 
  },
  sectionTitle: { 
    fontFamily: FontFamily.displaySemiBold, 
    fontSize: FontSize.md, 
    color: Colors.textPrimary, 
    marginBottom: Spacing.md, 
    marginTop: Spacing.sm 
  },
  vehicleGrid: { 
    flexDirection: 'row', 
    gap: Spacing.sm, 
    marginBottom: Spacing.lg 
  },
  vehicleCard: { 
    flex: 1, 
    backgroundColor: Colors.bgSurface, 
    borderRadius: Radius.xl, 
    padding: Spacing.md, 
    alignItems: 'center', 
    borderWidth: 1.5, 
    borderColor: Colors.border, 
    position: 'relative' 
  },
  vehicleCardSelected: { 
    borderColor: Colors.primary, 
    backgroundColor: Colors.bgElevated, 
    shadowColor: Colors.primary, 
    shadowOffset: { width: 0, height: 0 }, 
    shadowOpacity: 0.3, 
    shadowRadius: 12, 
    elevation: 6 
  },
  vehicleCardDisabled: {
    opacity: 0.5,
    borderColor: Colors.border,
  },
  selectedBadge: { 
    position: 'absolute', 
    top: 8, 
    right: 8, 
    width: 18, 
    height: 18, 
    borderRadius: 9, 
    backgroundColor: Colors.primary, 
    alignItems: 'center', 
    justifyContent: 'center' 
  },
  selectedBadgeText: { 
    color: Colors.bg, 
    fontSize: 10, 
    fontFamily: FontFamily.bold 
  },
  vehicleEmoji: { 
    fontSize: 32, 
    marginBottom: Spacing.xs 
  },
  vehicleLabel: { 
    fontFamily: FontFamily.semiBold, 
    fontSize: FontSize.sm, 
    color: Colors.textSecondary, 
    marginBottom: 2 
  },
  vehicleLabelSelected: { 
    color: Colors.primary 
  },
  vehicleSubtitle: { 
    fontFamily: FontFamily.regular, 
    fontSize: 10, 
    color: Colors.textMuted, 
    textAlign: 'center' 
  },
  unavailableText: {
    fontFamily: FontFamily.regular,
    fontSize: FontSize.xs,
    color: Colors.textMuted,
    marginTop: Spacing.sm,
  },
  priceTag: { 
    marginTop: Spacing.sm, 
    alignItems: 'center' 
  },
  priceText: { 
    fontFamily: FontFamily.displayBold, 
    fontSize: FontSize.sm, 
    color: Colors.textPrimary 
  },
  priceSubtext: { 
    fontFamily: FontFamily.regular, 
    fontSize: 10, 
    color: Colors.textMuted 
  },
  infoStrip: { 
    flexDirection: 'row', 
    backgroundColor: Colors.bgSurface, 
    borderRadius: Radius.lg, 
    padding: Spacing.base, 
    marginBottom: Spacing.lg, 
    borderWidth: 1, 
    borderColor: Colors.border, 
    justifyContent: 'space-around' 
  },
  infoItem: { 
    alignItems: 'center' 
  },
  infoValue: { 
    fontFamily: FontFamily.bold, 
    fontSize: FontSize.base, 
    color: Colors.textPrimary 
  },
  infoLabel: { 
    fontFamily: FontFamily.regular, 
    fontSize: FontSize.xs, 
    color: Colors.textMuted, 
    marginTop: 2 
  },
  infoSep: { 
    width: 1, 
    backgroundColor: Colors.border 
  },
  ctaButton: { 
    backgroundColor: Colors.primary, 
    borderRadius: Radius.lg, 
    height: 58, 
    alignItems: 'center', 
    justifyContent: 'center', 
    marginBottom: Spacing.xl, 
    shadowColor: Colors.primary, 
    shadowOffset: { width: 0, height: 4 }, 
    shadowOpacity: 0.4, 
    shadowRadius: 16, 
    elevation: 8 
  },
  ctaDisabled: { 
    backgroundColor: Colors.bgElevated, 
    shadowOpacity: 0, 
    elevation: 0 
  },
  ctaText: { 
    fontFamily: FontFamily.displayBold, 
    fontSize: FontSize.base, 
    color: Colors.bg 
  },
  ctaTextDisabled: { 
    color: Colors.textMuted 
  },
  emptyRecent: { 
    alignItems: 'center', 
    paddingVertical: Spacing['2xl'], 
    backgroundColor: Colors.bgSurface, 
    borderRadius: Radius.xl, 
    borderWidth: 1, 
    borderColor: Colors.border 
  },
  emptyEmoji: { 
    fontSize: 40, 
    marginBottom: Spacing.sm 
  },
  emptyText: { 
    fontFamily: FontFamily.semiBold, 
    fontSize: FontSize.base, 
    color: Colors.textSecondary 
  },
  emptySubtext: { 
    fontFamily: FontFamily.regular, 
    fontSize: FontSize.sm, 
    color: Colors.textMuted, 
    marginTop: 4 
  },
  offlineContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing['2xl'],
  },
  offlineEmoji: {
    fontSize: 60,
    marginBottom: Spacing.lg,
  },
  offlineTitle: {
    fontFamily: FontFamily.displayBold,
    fontSize: FontSize.xl,
    color: Colors.textPrimary,
    marginBottom: Spacing.sm,
    textAlign: 'center',
  },
  offlineText: {
    fontFamily: FontFamily.regular,
    fontSize: FontSize.base,
    color: Colors.textSecondary,
    textAlign: 'center',
    marginBottom: Spacing.xl,
  },
  offlineButton: {
    backgroundColor: Colors.primary,
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.md,
    borderRadius: Radius.lg,
  },
  offlineButtonText: {
    fontFamily: FontFamily.semiBold,
    fontSize: FontSize.base,
    color: Colors.bg,
  },
  loadingContainer: {
    padding: Spacing['2xl'],
    alignItems: 'center',
  },
  errorContainer: {
    padding: Spacing['2xl'],
    alignItems: 'center',
    backgroundColor: Colors.bgSurface,
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  errorEmoji: {
    fontSize: 40,
    marginBottom: Spacing.sm,
  },
  errorText: {
    fontFamily: FontFamily.regular,
    fontSize: FontSize.base,
    color: Colors.textSecondary,
    marginBottom: Spacing.sm,
  },
  retryText: {
    fontFamily: FontFamily.medium,
    fontSize: FontSize.sm,
    color: Colors.primary,
  },
  recentList: {
    gap: Spacing.sm,
  },
  recentItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: Colors.bgSurface,
    padding: Spacing.md,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  recentItemLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    flex: 1,
  },
  recentStatus: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  recentOrderNumber: {
    fontFamily: FontFamily.semiBold,
    fontSize: FontSize.sm,
    color: Colors.textPrimary,
  },
  recentOrderAddress: {
    fontFamily: FontFamily.regular,
    fontSize: FontSize.xs,
    color: Colors.textSecondary,
    maxWidth: 180,
  },
  recentItemRight: {
    alignItems: 'flex-end',
  },
  recentOrderAmount: {
    fontFamily: FontFamily.displayBold,
    fontSize: FontSize.base,
    color: Colors.textPrimary,
  },
  recentOrderDate: {
    fontFamily: FontFamily.regular,
    fontSize: FontSize.xs,
    color: Colors.textMuted,
  },
  devSignOut: {
    marginTop: Spacing.xl,
    padding: Spacing.md,
    alignItems: 'center',
  },
  devSignOutText: {
    fontFamily: FontFamily.regular,
    fontSize: FontSize.sm,
    color: Colors.textMuted,
  },
});