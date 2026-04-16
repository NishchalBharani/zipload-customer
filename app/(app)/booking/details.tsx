import { useState, useEffect, useRef } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, ScrollView,
  TextInput, Animated, ActivityIndicator, Alert,
} from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useBookingStore } from '../../../stores/bookingStore';
import { useAuthStore } from '../../../stores/authStore';
import { supabase } from '../../../lib/supabase';
import { Colors, FontFamily, FontSize, Spacing, Radius, VehicleConfig } from '../../../constants/theme';
import { VehiclePricing, PaymentMethod } from '../../../types';

const ESTIMATED_SPEED_KMH = 30;
const MOCK_DISTANCE_KM = 8;

export default function DetailsScreen() {
  const { pickup, drop, selectedVehicle, weight_kg, package_description, setWeight, setPackageDescription, reset } = useBookingStore();
  const { user } = useAuthStore();

  const [pricing, setPricing] = useState<VehiclePricing | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cod');
  const [loading, setLoading] = useState(false);
  const [note, setNote] = useState('');
  const [promoCode, setPromoCode] = useState('');
  const [promoApplied, setPromoApplied] = useState<{code: string; discount: number; description: string} | null>(null);
  const [promoLoading, setPromoLoading] = useState(false);
  const [promoError, setPromoError] = useState('');
  const [weightInput, setWeightInput] = useState(String(weight_kg));
  const [weightFocused, setWeightFocused] = useState(false);

  const fadeAnim = useRef(new Animated.Value(0)).current;
  const priceAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    Animated.timing(fadeAnim, { toValue: 1, duration: 400, useNativeDriver: true }).start();
    fetchPricing();
  }, []);

  useEffect(() => {
    Animated.sequence([
      Animated.timing(priceAnim, { toValue: 0.95, duration: 80, useNativeDriver: true }),
      Animated.spring(priceAnim, { toValue: 1, useNativeDriver: true, tension: 80, friction: 8 }),
    ]).start();
  }, [weight_kg, pricing]);

  const fetchPricing = async () => {
    if (!selectedVehicle) return;
    const { data } = await supabase
      .from('vehicle_pricing')
      .select('*')
      .eq('vehicle', selectedVehicle)
      .single();
    if (data) setPricing(data);
  };

  const distanceFare = pricing ? Math.round(MOCK_DISTANCE_KM * pricing.per_km_rate) : 0;
  const weightFare = pricing ? Math.round(weight_kg * pricing.per_kg_rate) : 0;
  const baseFare = pricing ? pricing.base_fare : 0;
  const discountAmount = promoApplied ? promoApplied.discount : 0;
  const totalFare = Math.max(baseFare + distanceFare + weightFare - discountAmount, pricing?.min_fare ?? 0);
  const etaMinutes = Math.round((MOCK_DISTANCE_KM / ESTIMATED_SPEED_KMH) * 60);

  const applyWeight = (val: string) => {
    const parsed = parseFloat(val);
    if (!isNaN(parsed) && parsed > 0) {
      const clamped = Math.min(parsed, pricing?.max_weight_kg ?? 2000);
      const rounded = Math.round(clamped * 2) / 2;
      setWeight(rounded);
      setWeightInput(String(rounded));
    } else {
      setWeightInput(String(weight_kg));
    }
  };

  const handleWeightStep = (delta: number) => {
    const newWeight = Math.max(0.5, Math.min(pricing?.max_weight_kg ?? 2000, weight_kg + delta));
    const rounded = Math.round(newWeight * 2) / 2;
    setWeight(rounded);
    setWeightInput(String(rounded));
  };

  const applyPromo = async () => {
    if (!promoCode.trim() || !user) return;
    setPromoLoading(true);
    setPromoError('');

    const { data, error } = await supabase
      .from('promo_codes')
      .select('*')
      .eq('code', promoCode.trim().toUpperCase())
      .eq('is_active', true)
      .single();

    if (error || !data) {
      setPromoError('Invalid or expired promo code.');
      setPromoLoading(false);
      return;
    }

    // Check validity dates
    const now = new Date();
    if (data.valid_until && new Date(data.valid_until) < now) {
      setPromoError('This promo code has expired.');
      setPromoLoading(false);
      return;
    }

    // Check min order value
    const subtotal = baseFare + distanceFare + weightFare;
    if (subtotal < data.min_order_value) {
      setPromoError(`Minimum order ₹${data.min_order_value} required.`);
      setPromoLoading(false);
      return;
    }

    // Check if already used
    const { data: usageData } = await supabase
      .from('promo_usage')
      .select('id')
      .eq('promo_id', data.id)
      .eq('user_id', user.id)
      .single();

    if (usageData) {
      setPromoError('You have already used this promo code.');
      setPromoLoading(false);
      return;
    }

    // Calculate discount
    let discount = 0;
    if (data.discount_type === 'percent') {
      discount = Math.round((subtotal * data.discount_value) / 100);
      if (data.max_discount) discount = Math.min(discount, data.max_discount);
    } else {
      discount = data.discount_value;
    }

    setPromoApplied({ code: data.code, discount, description: data.description });
    setPromoLoading(false);
  };

  const removePromo = () => {
    setPromoApplied(null);
    setPromoCode('');
    setPromoError('');
  };

  const handleConfirm = async () => {
    if (!user || !selectedVehicle || !pickup || !drop || !pricing) return;
    setLoading(true);

    const { data, error } = await supabase.from('orders').insert({
      customer_id: user.id,
      vehicle_type: selectedVehicle,
      pickup_address: pickup.address,
      pickup_location: `POINT(${pickup.longitude} ${pickup.latitude})`,
      drop_address: drop.address,
      drop_location: `POINT(${drop.longitude} ${drop.latitude})`,
      package_description,
      weight_kg,
      distance_km: MOCK_DISTANCE_KM,
      base_fare: baseFare,
      distance_fare: distanceFare,
      weight_fare: weightFare,
      surge_multiplier: 1.0,
      total_fare: totalFare,
      payment_method: paymentMethod,
      customer_note: note,
      promo_code: promoApplied?.code ?? null,
      discount_amount: promoApplied?.discount ?? 0,
      status: 'pending',
    }).select().single();

    setLoading(false);

    if (error) {
      Alert.alert('Error', 'Failed to place order. Please try again.');
      console.log('Order error:', error.message);
      return;
    }

    reset();
    router.replace({ pathname: '/(app)/tracking/[orderId]', params: { orderId: data.id } });
  };

  if (!selectedVehicle || !pickup || !drop) {
    router.back();
    return null;
  }

  const vehicleConfig = VehicleConfig[selectedVehicle];

  return (
    <SafeAreaView style={styles.container}>
      <Animated.View style={[{ flex: 1 }, { opacity: fadeAnim }]}>
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity style={styles.backBtn} onPress={() => router.back()}>
            <Text style={styles.backText}>←</Text>
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Booking Details</Text>
          <View style={{ width: 40 }} />
        </View>

        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          {/* Route Summary */}
          <View style={styles.routeCard}>
            <View style={styles.routeRow}>
              <View style={styles.dotGreen} />
              <Text style={styles.routeText} numberOfLines={1}>{pickup.address}</Text>
            </View>
            <View style={styles.routeConnector}>
              <View style={styles.routeLine} />
            </View>
            <View style={styles.routeRow}>
              <View style={styles.dotRed} />
              <Text style={styles.routeText} numberOfLines={1}>{drop.address}</Text>
            </View>
            <View style={styles.routeMeta}>
              <View style={styles.metaChip}>
                <Text style={styles.metaChipText}>{vehicleConfig.emoji} {vehicleConfig.label}</Text>
              </View>
              <View style={styles.metaChip}>
                <Text style={styles.metaChipText}>📏 ~{MOCK_DISTANCE_KM} km</Text>
              </View>
              <View style={styles.metaChip}>
                <Text style={styles.metaChipText}>⏱ ~{etaMinutes} min</Text>
              </View>
            </View>
          </View>

          {/* Package Description */}
          <Text style={styles.sectionTitle}>What are you sending?</Text>
          <View style={styles.inputCard}>
            <TextInput
              style={styles.descInput}
              value={package_description}
              onChangeText={setPackageDescription}
              placeholder="e.g. Electronics, Clothes, Documents..."
              placeholderTextColor={Colors.textMuted}
              multiline
              numberOfLines={2}
              maxLength={200}
            />
          </View>

          {/* Weight Selector */}
          <Text style={styles.sectionTitle}>Package Weight</Text>
          <View style={styles.weightCard}>
            {/* Minus */}
            <TouchableOpacity style={styles.weightBtn} onPress={() => handleWeightStep(-0.5)}>
              <Text style={styles.weightBtnText}>−</Text>
            </TouchableOpacity>

            {/* Manual input in center */}
            <View style={styles.weightInputWrapper}>
              <TextInput
                style={[styles.weightValue, weightFocused && styles.weightValueFocused]}
                value={weightInput}
                onChangeText={setWeightInput}
                onFocus={() => setWeightFocused(true)}
                onBlur={() => { setWeightFocused(false); applyWeight(weightInput); }}
                onSubmitEditing={() => applyWeight(weightInput)}
                keyboardType="decimal-pad"
                selectTextOnFocus
                returnKeyType="done"
                maxLength={7}
              />
              <Text style={styles.weightUnit}>kg</Text>
              {weightFocused && (
                <Text style={styles.weightHintInline}>tap elsewhere to apply</Text>
              )}
            </View>

            {/* Plus */}
            <TouchableOpacity style={styles.weightBtn} onPress={() => handleWeightStep(0.5)}>
              <Text style={styles.weightBtnText}>+</Text>
            </TouchableOpacity>
          </View>

          {/* Quick weight presets */}
          <View style={styles.presetRow}>
            {[1, 5, 10, 25, 50, 100].map((w) => (
              pricing && w <= pricing.max_weight_kg ? (
                <TouchableOpacity
                  key={w}
                  style={[styles.presetChip, weight_kg === w && styles.presetChipActive]}
                  onPress={() => { setWeight(w); setWeightInput(String(w)); }}
                >
                  <Text style={[styles.presetChipText, weight_kg === w && styles.presetChipTextActive]}>
                    {w}kg
                  </Text>
                </TouchableOpacity>
              ) : null
            ))}
          </View>

          {pricing && (
            <Text style={styles.weightHint}>Max {pricing.max_weight_kg} kg for {vehicleConfig.label}</Text>
          )}

          {/* Price Breakdown */}
          <Text style={styles.sectionTitle}>Price Breakdown</Text>
          <Animated.View style={[styles.priceCard, { transform: [{ scale: priceAnim }] }]}>
            <View style={styles.priceRow}>
              <Text style={styles.priceLabel}>Base fare</Text>
              <Text style={styles.priceValue}>₹{baseFare}</Text>
            </View>
            <View style={styles.priceRow}>
              <Text style={styles.priceLabel}>Distance (~{MOCK_DISTANCE_KM} km × ₹{pricing?.per_km_rate}/km)</Text>
              <Text style={styles.priceValue}>₹{distanceFare}</Text>
            </View>
            <View style={styles.priceRow}>
              <Text style={styles.priceLabel}>Weight ({weight_kg} kg × ₹{pricing?.per_kg_rate}/kg)</Text>
              <Text style={styles.priceValue}>₹{weightFare}</Text>
            </View>
            {promoApplied && (
              <View style={styles.priceRow}>
                <Text style={[styles.priceLabel, { color: Colors.success }]}>Promo ({promoApplied.code})</Text>
                <Text style={[styles.priceValue, { color: Colors.success }]}>-₹{promoApplied.discount}</Text>
              </View>
            )}
            <View style={styles.priceDivider} />
            <View style={styles.priceRow}>
              <Text style={styles.priceTotalLabel}>Total</Text>
              <Text style={styles.priceTotalValue}>₹{totalFare}</Text>
            </View>
            {pricing && totalFare === pricing.min_fare && (
              <Text style={styles.minFareNote}>* Minimum fare applied</Text>
            )}
          </Animated.View>

          {/* Promo Code */}
          <Text style={styles.sectionTitle}>Promo Code</Text>
          {promoApplied ? (
            <View style={styles.promoApplied}>
              <View style={styles.promoAppliedLeft}>
                <Text style={styles.promoAppliedEmoji}>🎉</Text>
                <View>
                  <Text style={styles.promoAppliedCode}>{promoApplied.code}</Text>
                  <Text style={styles.promoAppliedSaving}>You save ₹{promoApplied.discount}!</Text>
                </View>
              </View>
              <TouchableOpacity onPress={removePromo}>
                <Text style={styles.promoRemove}>✕</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={styles.promoRow}>
              <TextInput
                style={styles.promoInput}
                value={promoCode}
                onChangeText={(t) => { setPromoCode(t.toUpperCase()); setPromoError(''); }}
                placeholder="Enter promo code"
                placeholderTextColor={Colors.textMuted}
                autoCapitalize="characters"
                returnKeyType="done"
                onSubmitEditing={applyPromo}
              />
              <TouchableOpacity
                style={[styles.promoApplyBtn, !promoCode.trim() && styles.promoApplyBtnDisabled]}
                onPress={applyPromo}
                disabled={!promoCode.trim() || promoLoading}
              >
                {promoLoading
                  ? <ActivityIndicator color={Colors.bg} size="small" />
                  : <Text style={styles.promoApplyBtnText}>Apply</Text>
                }
              </TouchableOpacity>
            </View>
          )}
          {promoError ? <Text style={styles.promoError}>{promoError}</Text> : null}

          {/* Payment Method */}
          <Text style={styles.sectionTitle}>Payment Method</Text>
          <View style={styles.paymentRow}>
            {(['cod', 'upi'] as PaymentMethod[]).map((method) => (
              <TouchableOpacity
                key={method}
                style={[styles.paymentCard, paymentMethod === method && styles.paymentCardSelected]}
                onPress={() => setPaymentMethod(method)}
              >
                <Text style={styles.paymentEmoji}>{method === 'cod' ? '💵' : '📱'}</Text>
                <Text style={[styles.paymentLabel, paymentMethod === method && styles.paymentLabelSelected]}>
                  {method === 'cod' ? 'Cash on\nDelivery' : 'UPI\nPayment'}
                </Text>
                {paymentMethod === method && (
                  <View style={styles.paymentCheck}>
                    <Text style={styles.paymentCheckText}>✓</Text>
                  </View>
                )}
              </TouchableOpacity>
            ))}
          </View>

          {/* Note */}
          <Text style={styles.sectionTitle}>Note for driver (optional)</Text>
          <View style={styles.inputCard}>
            <TextInput
              style={styles.noteInput}
              value={note}
              onChangeText={setNote}
              placeholder="Any special instructions..."
              placeholderTextColor={Colors.textMuted}
              multiline
              numberOfLines={2}
              maxLength={150}
            />
          </View>

          {/* Confirm Button */}
          <TouchableOpacity
            style={[styles.confirmBtn, loading && styles.confirmBtnDisabled]}
            onPress={handleConfirm}
            disabled={loading}
            activeOpacity={0.9}
          >
            {loading
              ? <ActivityIndicator color={Colors.bg} />
              : (
                <View style={styles.confirmBtnInner}>
                  <Text style={styles.confirmBtnText}>Confirm Booking</Text>
                  <View style={styles.confirmFare}>
                    <Text style={styles.confirmFareText}>₹{totalFare}</Text>
                  </View>
                </View>
              )
            }
          </TouchableOpacity>
        </ScrollView>
      </Animated.View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.bg },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: Spacing.base, paddingVertical: Spacing.md, borderBottomWidth: 1, borderBottomColor: Colors.border },
  backBtn: { width: 40, height: 40, borderRadius: Radius.full, backgroundColor: Colors.bgSurface, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: Colors.border },
  backText: { fontFamily: FontFamily.bold, fontSize: FontSize.lg, color: Colors.textPrimary },
  headerTitle: { fontFamily: FontFamily.displayBold, fontSize: FontSize.md, color: Colors.textPrimary },
  scrollContent: { paddingHorizontal: Spacing.base, paddingBottom: Spacing['4xl'], paddingTop: Spacing.lg },
  routeCard: { backgroundColor: Colors.bgSurface, borderRadius: Radius.xl, padding: Spacing.base, marginBottom: Spacing.xl, borderWidth: 1, borderColor: Colors.border },
  routeRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  dotGreen: { width: 10, height: 10, borderRadius: 5, backgroundColor: Colors.primary },
  dotRed: { width: 10, height: 10, borderRadius: 5, backgroundColor: Colors.accent },
  routeConnector: { paddingLeft: 4, paddingVertical: 4 },
  routeLine: { width: 2, height: 16, backgroundColor: Colors.border, marginLeft: 3 },
  routeText: { flex: 1, fontFamily: FontFamily.medium, fontSize: FontSize.sm, color: Colors.textPrimary },
  routeMeta: { flexDirection: 'row', gap: Spacing.sm, marginTop: Spacing.md, flexWrap: 'wrap' },
  metaChip: { backgroundColor: Colors.bgElevated, borderRadius: Radius.full, paddingHorizontal: Spacing.sm, paddingVertical: Spacing.xs, borderWidth: 1, borderColor: Colors.border },
  metaChipText: { fontFamily: FontFamily.medium, fontSize: FontSize.xs, color: Colors.textSecondary },
  sectionTitle: { fontFamily: FontFamily.displaySemiBold, fontSize: FontSize.base, color: Colors.textPrimary, marginBottom: Spacing.sm, marginTop: Spacing.sm },
  inputCard: { backgroundColor: Colors.bgSurface, borderRadius: Radius.lg, padding: Spacing.base, marginBottom: Spacing.lg, borderWidth: 1, borderColor: Colors.border },
  descInput: { fontFamily: FontFamily.regular, fontSize: FontSize.base, color: Colors.textPrimary, minHeight: 48 },
  noteInput: { fontFamily: FontFamily.regular, fontSize: FontSize.base, color: Colors.textPrimary, minHeight: 48 },

  // Weight
  weightCard: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: Colors.bgSurface, borderRadius: Radius.xl, padding: Spacing.base, marginBottom: Spacing.sm, borderWidth: 1, borderColor: Colors.border },
  weightBtn: { width: 48, height: 48, borderRadius: Radius.full, backgroundColor: Colors.bgElevated, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: Colors.primary },
  weightBtnText: { fontFamily: FontFamily.bold, fontSize: FontSize.xl, color: Colors.primary, lineHeight: 28 },
  weightInputWrapper: { flex: 1, alignItems: 'center' },
  weightValue: { fontFamily: FontFamily.displayBold, fontSize: FontSize['3xl'], color: Colors.textPrimary, textAlign: 'center', borderBottomWidth: 2, borderBottomColor: Colors.border, paddingHorizontal: Spacing.sm, minWidth: 80 },
  weightValueFocused: { borderBottomColor: Colors.primary },
  weightUnit: { fontFamily: FontFamily.regular, fontSize: FontSize.sm, color: Colors.textSecondary, marginTop: 2 },
  weightHintInline: { fontFamily: FontFamily.regular, fontSize: FontSize.xs, color: Colors.primary, marginTop: 4 },

  // Presets
  presetRow: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.xs, marginBottom: Spacing.xs },
  presetChip: { paddingHorizontal: Spacing.sm, paddingVertical: Spacing.xs, borderRadius: Radius.full, backgroundColor: Colors.bgSurface, borderWidth: 1, borderColor: Colors.border },
  presetChipActive: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  presetChipText: { fontFamily: FontFamily.medium, fontSize: FontSize.xs, color: Colors.textSecondary },
  presetChipTextActive: { color: Colors.bg },
  weightHint: { fontFamily: FontFamily.regular, fontSize: FontSize.xs, color: Colors.textMuted, marginBottom: Spacing.lg },

  // Price
  priceCard: { backgroundColor: Colors.bgSurface, borderRadius: Radius.xl, padding: Spacing.base, marginBottom: Spacing.lg, borderWidth: 1, borderColor: Colors.border },
  priceRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: Spacing.xs },
  priceLabel: { fontFamily: FontFamily.regular, fontSize: FontSize.sm, color: Colors.textSecondary, flex: 1 },
  priceValue: { fontFamily: FontFamily.semiBold, fontSize: FontSize.sm, color: Colors.textPrimary },
  priceDivider: { height: 1, backgroundColor: Colors.border, marginVertical: Spacing.sm },
  priceTotalLabel: { fontFamily: FontFamily.displayBold, fontSize: FontSize.md, color: Colors.textPrimary },
  priceTotalValue: { fontFamily: FontFamily.displayBold, fontSize: FontSize.xl, color: Colors.primary },
  minFareNote: { fontFamily: FontFamily.regular, fontSize: FontSize.xs, color: Colors.textMuted, marginTop: Spacing.xs },

  // Payment
  paymentRow: { flexDirection: 'row', gap: Spacing.sm, marginBottom: Spacing.lg },
  paymentCard: { flex: 1, backgroundColor: Colors.bgSurface, borderRadius: Radius.xl, padding: Spacing.base, alignItems: 'center', borderWidth: 1.5, borderColor: Colors.border, position: 'relative' },
  paymentCardSelected: { borderColor: Colors.primary, backgroundColor: Colors.bgElevated },
  paymentEmoji: { fontSize: 28, marginBottom: Spacing.xs },
  paymentLabel: { fontFamily: FontFamily.semiBold, fontSize: FontSize.sm, color: Colors.textSecondary, textAlign: 'center' },
  paymentLabelSelected: { color: Colors.primary },
  paymentCheck: { position: 'absolute', top: 8, right: 8, width: 18, height: 18, borderRadius: 9, backgroundColor: Colors.primary, alignItems: 'center', justifyContent: 'center' },
  paymentCheckText: { color: Colors.bg, fontSize: 10, fontFamily: FontFamily.bold },

  // Promo
  promoRow: { flexDirection: 'row', gap: Spacing.sm, marginBottom: Spacing.xs },
  promoInput: { flex: 1, backgroundColor: Colors.bgSurface, borderRadius: Radius.lg, paddingHorizontal: Spacing.base, height: 52, fontFamily: FontFamily.bold, fontSize: FontSize.base, color: Colors.primary, borderWidth: 1, borderColor: Colors.border, letterSpacing: 2 },
  promoApplyBtn: { backgroundColor: Colors.primary, borderRadius: Radius.lg, paddingHorizontal: Spacing.lg, height: 52, alignItems: 'center', justifyContent: 'center' },
  promoApplyBtnDisabled: { backgroundColor: Colors.bgElevated },
  promoApplyBtnText: { fontFamily: FontFamily.displayBold, fontSize: FontSize.sm, color: Colors.bg },
  promoApplied: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: Colors.success + '15', borderRadius: Radius.lg, padding: Spacing.base, borderWidth: 1, borderColor: Colors.success + '40', marginBottom: Spacing.xs },
  promoAppliedLeft: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  promoAppliedEmoji: { fontSize: 24 },
  promoAppliedCode: { fontFamily: FontFamily.displayBold, fontSize: FontSize.base, color: Colors.success },
  promoAppliedSaving: { fontFamily: FontFamily.regular, fontSize: FontSize.sm, color: Colors.textSecondary },
  promoRemove: { fontFamily: FontFamily.bold, fontSize: FontSize.md, color: Colors.textMuted, padding: Spacing.xs },
  promoError: { fontFamily: FontFamily.regular, fontSize: FontSize.sm, color: Colors.error, marginBottom: Spacing.md },

  // Confirm
  confirmBtn: { backgroundColor: Colors.primary, borderRadius: Radius.lg, height: 62, alignItems: 'center', justifyContent: 'center', marginTop: Spacing.base, shadowColor: Colors.primary, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.4, shadowRadius: 16, elevation: 8 },
  confirmBtnDisabled: { opacity: 0.7 },
  confirmBtnInner: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  confirmBtnText: { fontFamily: FontFamily.displayBold, fontSize: FontSize.md, color: Colors.bg },
  confirmFare: { backgroundColor: 'rgba(0,0,0,0.2)', borderRadius: Radius.md, paddingHorizontal: Spacing.sm, paddingVertical: Spacing.xs },
  confirmFareText: { fontFamily: FontFamily.displayBold, fontSize: FontSize.base, color: Colors.bg },
});