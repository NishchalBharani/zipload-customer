import { useState, useEffect, useRef } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, ScrollView,
  Animated, Easing, Alert, Linking, ActivityIndicator,
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { supabase } from '../../../lib/supabase';
import { Colors, FontFamily, FontSize, Spacing, Radius } from '../../../constants/theme';
import { Order, OrderStatus } from '../../../types';
import DriverMap from '../../../components/DriverMap';

// ── Status pipeline config ────────────────────────────────────
const STEPS: { status: OrderStatus; label: string; emoji: string; description: string }[] = [
  { status: 'pending',    emoji: '🔍', label: 'Finding Driver',   description: 'Looking for the nearest available driver...' },
  { status: 'accepted',   emoji: '✅', label: 'Driver Assigned',  description: 'A driver has accepted your order.' },
  { status: 'pickup',     emoji: '🏍️', label: 'En Route to You',  description: 'Driver is heading to the pickup location.' },
  { status: 'in_transit', emoji: '🚚', label: 'In Transit',       description: 'Your package is on the way to destination.' },
  { status: 'delivered',  emoji: '📦', label: 'Delivered',        description: 'Package delivered successfully!' },
];

const STATUS_ORDER: OrderStatus[] = ['pending', 'accepted', 'pickup', 'in_transit', 'delivered'];

const VEHICLE_EMOJI: Record<string, string> = {
  bike: '🏍️',
  three_wheeler: '🛺',
  truck: '🚛',
};

export default function TrackingScreen() {
  const { orderId } = useLocalSearchParams<{ orderId: string }>();
  const [order, setOrder] = useState<Order | null>(null);
  const [driverInfo, setDriverInfo] = useState<{ full_name: string; phone: string } | null>(null);
  const [loading, setLoading] = useState(true);

  // Animations
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const pulseAnim = useRef(new Animated.Value(1)).current;
  const progressAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    fetchOrder();
    subscribeToOrder();
    startPulse();

    Animated.timing(fadeAnim, {
      toValue: 1, duration: 500, useNativeDriver: true,
    }).start();

    return () => {
      supabase.channel(`order-${orderId}`).unsubscribe();
    };
  }, [orderId]);

  useEffect(() => {
    if (order) animateProgress();
  }, [order?.status]);

  // Pulsing animation for active indicator
  const startPulse = () => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, { toValue: 1.15, duration: 800, useNativeDriver: true, easing: Easing.inOut(Easing.ease) }),
        Animated.timing(pulseAnim, { toValue: 1, duration: 800, useNativeDriver: true, easing: Easing.inOut(Easing.ease) }),
      ])
    ).start();
  };

  const animateProgress = () => {
    if (!order) return;
    const stepIndex = STATUS_ORDER.indexOf(order.status);
    const progress = stepIndex / (STATUS_ORDER.length - 1);
    Animated.spring(progressAnim, {
      toValue: progress, useNativeDriver: false, tension: 40, friction: 8,
    }).start();
  };

  const fetchOrder = async () => {
    const { data } = await supabase
      .from('orders')
      .select('*')
      .eq('id', orderId)
      .single();
    if (data) {
      setOrder(data);
      if (data.driver_id) {
        fetchDriverInfo(data.driver_id);
      }
    }
    setLoading(false);
  };

  const fetchDriverInfo = async (driverId: string) => {
    const { data } = await supabase
      .from('profiles')
      .select('full_name, phone')
      .eq('id', driverId)
      .single();
    if (data) setDriverInfo(data);
  };

  // Real-time subscription
  const subscribeToOrder = () => {
    supabase
      .channel(`order-${orderId}`)
      .on('postgres_changes', {
        event: 'UPDATE',
        schema: 'public',
        table: 'orders',
        filter: `id=eq.${orderId}`,
      }, (payload) => {
        setOrder(prev => prev ? { ...prev, ...payload.new } : null);
      })
      .subscribe();
  };

  const handleCancel = () => {
    Alert.alert(
      'Cancel Order',
      'Are you sure you want to cancel this order?',
      [
        { text: 'No', style: 'cancel' },
        {
          text: 'Yes, Cancel',
          style: 'destructive',
          onPress: async () => {
            await supabase
              .from('orders')
              .update({ status: 'cancelled', cancelled_at: new Date().toISOString() })
              .eq('id', orderId);
            router.replace('/(app)/orders');
          },
        },
      ]
    );
  };

  if (loading || !order) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.loadingContainer}>
          <Animated.Text style={[styles.loadingEmoji, { transform: [{ scale: pulseAnim }] }]}>
            ⚡
          </Animated.Text>
          <Text style={styles.loadingText}>Loading order...</Text>
        </View>
      </SafeAreaView>
    );
  }

  const currentStepIndex = STATUS_ORDER.indexOf(order.status);
  const currentStep = STEPS.find(s => s.status === order.status) ?? STEPS[0];
  const isActive = !['delivered', 'cancelled'].includes(order.status);
  const isCancelled = order.status === 'cancelled';

  return (
    <SafeAreaView style={styles.container}>
      <Animated.View style={[{ flex: 1 }, { opacity: fadeAnim }]}>

        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity
            style={styles.backBtn}
            onPress={() => router.replace('/(app)/orders')}
          >
            <Text style={styles.backText}>←</Text>
          </TouchableOpacity>
          <View>
            <Text style={styles.headerTitle}>Track Order</Text>
            <Text style={styles.headerSub}>{order.order_number}</Text>
          </View>
          <View style={{ width: 40 }} />
        </View>

        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.scrollContent}
        >
          {/* Status Hero Card */}
          <View style={[styles.heroCard, isCancelled && styles.heroCardCancelled]}>
            {/* Pulse ring for active orders */}
            {isActive && (
              <Animated.View style={[styles.pulseRing, { transform: [{ scale: pulseAnim }] }]} />
            )}

            <Text style={styles.heroEmoji}>
              {isCancelled ? '❌' : currentStep.emoji}
            </Text>
            <Text style={styles.heroStatus}>
              {isCancelled ? 'Order Cancelled' : currentStep.label}
            </Text>
            <Text style={styles.heroDescription}>
              {isCancelled
                ? (order.cancel_reason ?? 'This order was cancelled.')
                : currentStep.description
              }
            </Text>

            {/* ETA chip */}
            {isActive && order.distance_km && (
              <View style={styles.etaChip}>
                <Text style={styles.etaText}>
                  ⏱ Est. {Math.round((order.distance_km / 30) * 60)} min remaining
                </Text>
              </View>
            )}
          </View>

          {/* Live Map - Show when driver is assigned */}
          {order.driver_id && !isCancelled && (
            <DriverMap
              pickupAddress={order.pickup_address}
              dropAddress={order.drop_address}
              driverId={order.driver_id}
              vehicleType={order.vehicle_type}
              isActive={isActive}
            />
          )}

          {/* Driver Info Card - Show when driver is assigned */}
          {order.driver_id && driverInfo && !isCancelled && (
            <View style={styles.driverCard}>
              <View style={styles.driverCardLeft}>
                <View style={styles.driverAvatar}>
                  <Text style={styles.driverAvatarText}>
                    {driverInfo.full_name?.charAt(0)?.toUpperCase() || 'D'}
                  </Text>
                </View>
                <View style={styles.driverCardInfo}>
                  <Text style={styles.driverName}>{driverInfo.full_name || 'Driver'}</Text>
                  <Text style={styles.driverVehicle}>
                    {VEHICLE_EMOJI[order.vehicle_type]} {order.vehicle_type.replace('_', ' ')}
                  </Text>
                </View>
              </View>
              <View style={styles.driverActions}>
                {driverInfo.phone && (
                  <TouchableOpacity
                    style={styles.callBtn}
                    onPress={() => Linking.openURL(`tel:${driverInfo.phone}`)}
                  >
                    <Text style={styles.callBtnText}>📞</Text>
                  </TouchableOpacity>
                )}
              </View>
            </View>
          )}

          {/* Progress Stepper */}
          {!isCancelled && (
            <View style={styles.stepperCard}>
              <Text style={styles.stepperTitle}>Order Progress</Text>
              {STEPS.map((step, index) => {
                const isDone = currentStepIndex > index;
                const isCurrent = currentStepIndex === index;
                const isPending = currentStepIndex < index;
                const isLast = index === STEPS.length - 1;

                return (
                  <View key={step.status} style={styles.stepRow}>
                    {/* Line connector */}
                    <View style={styles.stepLeft}>
                      <View style={[
                        styles.stepDot,
                        isDone && styles.stepDotDone,
                        isCurrent && styles.stepDotCurrent,
                        isPending && styles.stepDotPending,
                      ]}>
                        {isDone
                          ? <Text style={styles.stepDotCheck}>✓</Text>
                          : isCurrent
                            ? <Animated.View style={[styles.stepDotInner, { transform: [{ scale: pulseAnim }] }]} />
                            : null
                        }
                      </View>
                      {!isLast && (
                        <View style={[styles.stepLine, isDone && styles.stepLineDone]} />
                      )}
                    </View>

                    {/* Step content */}
                    <View style={[styles.stepContent, !isLast && { paddingBottom: Spacing.lg }]}>
                      <Text style={[
                        styles.stepLabel,
                        isDone && styles.stepLabelDone,
                        isCurrent && styles.stepLabelCurrent,
                        isPending && styles.stepLabelPending,
                      ]}>
                        {step.emoji} {step.label}
                      </Text>
                      {isCurrent && (
                        <Text style={styles.stepDescription}>{step.description}</Text>
                      )}
                    </View>
                  </View>
                );
              })}
            </View>
          )}

          {/* Order Summary Card */}
          <View style={styles.summaryCard}>
            <Text style={styles.summaryTitle}>Order Summary</Text>

            <View style={styles.summaryRow}>
              <View style={styles.dotGreen} />
              <Text style={styles.summaryText} numberOfLines={2}>{order.pickup_address}</Text>
            </View>
            <View style={styles.summaryConnector}><View style={styles.summaryLine} /></View>
            <View style={styles.summaryRow}>
              <View style={styles.dotRed} />
              <Text style={styles.summaryText} numberOfLines={2}>{order.drop_address}</Text>
            </View>

            <View style={styles.summaryDivider} />

            <View style={styles.summaryMeta}>
              <View style={styles.summaryMetaItem}>
                <Text style={styles.summaryMetaLabel}>Vehicle</Text>
                <Text style={styles.summaryMetaValue}>
                  {VEHICLE_EMOJI[order.vehicle_type]} {order.vehicle_type.replace('_', ' ')}
                </Text>
              </View>
              <View style={styles.summaryMetaItem}>
                <Text style={styles.summaryMetaLabel}>Weight</Text>
                <Text style={styles.summaryMetaValue}>{order.weight_kg} kg</Text>
              </View>
              <View style={styles.summaryMetaItem}>
                <Text style={styles.summaryMetaLabel}>Payment</Text>
                <Text style={styles.summaryMetaValue}>
                  {order.payment_method === 'cod' ? '💵 COD' : '📱 UPI'}
                </Text>
              </View>
              <View style={styles.summaryMetaItem}>
                <Text style={styles.summaryMetaLabel}>Total</Text>
                <Text style={[styles.summaryMetaValue, styles.summaryFare]}>₹{order.total_fare}</Text>
              </View>
            </View>
          </View>

          {/* Action Buttons */}
          <View style={styles.actionsRow}>
            {/* Cancel — only for pending orders */}
            {order.status === 'pending' && (
              <TouchableOpacity style={styles.cancelBtn} onPress={handleCancel} activeOpacity={0.8}>
                <Text style={styles.cancelBtnText}>Cancel Order</Text>
              </TouchableOpacity>
            )}

            {/* Support */}
            <TouchableOpacity
              style={styles.supportBtn}
              onPress={() => Linking.openURL('mailto:support@zipload.in')}
              activeOpacity={0.8}
            >
              <Text style={styles.supportBtnText}>💬 Contact Support</Text>
            </TouchableOpacity>
          </View>

          {/* Go to orders after delivery */}
          {(order.status === 'delivered' || order.status === 'cancelled') && (
            <View style={styles.postDeliveryBtns}>
              {order.status === 'delivered' && (
                <TouchableOpacity
                  style={styles.rateBtn}
                  onPress={() => router.push({
                    pathname: '/(app)/rating/[orderId]',
                    params: { orderId: order.id, driverId: order.driver_id ?? '' },
                  })}
                  activeOpacity={0.9}
                >
                  <Text style={styles.rateBtnText}>⭐ Rate your experience</Text>
                </TouchableOpacity>
              )}
              <TouchableOpacity
                style={styles.doneBtn}
                onPress={() => router.replace('/(app)/orders')}
                activeOpacity={0.9}
              >
                <Text style={styles.doneBtnText}>View All Orders →</Text>
              </TouchableOpacity>
            </View>
          )}

        </ScrollView>
      </Animated.View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.bg },
  loadingContainer: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: Spacing.md },
  loadingEmoji: { fontSize: 56 },
  loadingText: { fontFamily: FontFamily.medium, fontSize: FontSize.base, color: Colors.textSecondary },

  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: Spacing.base, paddingVertical: Spacing.md, borderBottomWidth: 1, borderBottomColor: Colors.border },
  backBtn: { width: 40, height: 40, borderRadius: Radius.full, backgroundColor: Colors.bgSurface, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: Colors.border },
  backText: { fontFamily: FontFamily.bold, fontSize: FontSize.lg, color: Colors.textPrimary },
  headerTitle: { fontFamily: FontFamily.displayBold, fontSize: FontSize.md, color: Colors.textPrimary, textAlign: 'center' },
  headerSub: { fontFamily: FontFamily.regular, fontSize: FontSize.xs, color: Colors.textMuted, textAlign: 'center' },

  scrollContent: { paddingHorizontal: Spacing.base, paddingBottom: Spacing['4xl'], paddingTop: Spacing.lg },

  // Hero card
  heroCard: {
    backgroundColor: Colors.bgSurface, borderRadius: Radius.xl,
    padding: Spacing['2xl'], alignItems: 'center', marginBottom: Spacing.lg,
    borderWidth: 1, borderColor: Colors.primary + '40',
    shadowColor: Colors.primary, shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.15, shadowRadius: 20, elevation: 6,
    position: 'relative', overflow: 'hidden',
  },
  heroCardCancelled: { borderColor: Colors.error + '40', shadowColor: Colors.error },
  pulseRing: {
    position: 'absolute', width: 120, height: 120, borderRadius: 60,
    backgroundColor: Colors.primary + '10', top: '50%', marginTop: -60,
  },
  heroEmoji: { fontSize: 56, marginBottom: Spacing.md },
  heroStatus: { fontFamily: FontFamily.displayBold, fontSize: FontSize.xl, color: Colors.textPrimary, marginBottom: Spacing.xs, textAlign: 'center' },
  heroDescription: { fontFamily: FontFamily.regular, fontSize: FontSize.base, color: Colors.textSecondary, textAlign: 'center', lineHeight: 22 },
  etaChip: { marginTop: Spacing.lg, backgroundColor: Colors.primary + '20', borderRadius: Radius.full, paddingHorizontal: Spacing.base, paddingVertical: Spacing.xs, borderWidth: 1, borderColor: Colors.primary + '40' },
  etaText: { fontFamily: FontFamily.semiBold, fontSize: FontSize.sm, color: Colors.primary },

  // Stepper
  stepperCard: { backgroundColor: Colors.bgSurface, borderRadius: Radius.xl, padding: Spacing.base, marginBottom: Spacing.lg, borderWidth: 1, borderColor: Colors.border },
  stepperTitle: { fontFamily: FontFamily.displaySemiBold, fontSize: FontSize.base, color: Colors.textPrimary, marginBottom: Spacing.lg },
  stepRow: { flexDirection: 'row', gap: Spacing.md },
  stepLeft: { alignItems: 'center', width: 24 },
  stepDot: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: Colors.border, backgroundColor: Colors.bgSurface },
  stepDotDone: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  stepDotCurrent: { borderColor: Colors.primary, backgroundColor: Colors.bgElevated },
  stepDotPending: { borderColor: Colors.border, backgroundColor: Colors.bgSurface },
  stepDotCheck: { color: Colors.bg, fontSize: 12, fontFamily: FontFamily.bold },
  stepDotInner: { width: 10, height: 10, borderRadius: 5, backgroundColor: Colors.primary },
  stepLine: { width: 2, flex: 1, backgroundColor: Colors.border, marginTop: 4 },
  stepLineDone: { backgroundColor: Colors.primary },
  stepContent: { flex: 1, paddingTop: 2 },
  stepLabel: { fontFamily: FontFamily.semiBold, fontSize: FontSize.base },
  stepLabelDone: { color: Colors.textSecondary },
  stepLabelCurrent: { color: Colors.textPrimary },
  stepLabelPending: { color: Colors.textMuted },
  stepDescription: { fontFamily: FontFamily.regular, fontSize: FontSize.sm, color: Colors.textSecondary, marginTop: 4, lineHeight: 20 },

  // Summary
  summaryCard: { backgroundColor: Colors.bgSurface, borderRadius: Radius.xl, padding: Spacing.base, marginBottom: Spacing.lg, borderWidth: 1, borderColor: Colors.border },
  summaryTitle: { fontFamily: FontFamily.displaySemiBold, fontSize: FontSize.base, color: Colors.textPrimary, marginBottom: Spacing.md },
  summaryRow: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.sm },
  dotGreen: { width: 10, height: 10, borderRadius: 5, backgroundColor: Colors.primary, marginTop: 4 },
  dotRed: { width: 10, height: 10, borderRadius: 5, backgroundColor: Colors.accent, marginTop: 4 },
  summaryText: { flex: 1, fontFamily: FontFamily.regular, fontSize: FontSize.sm, color: Colors.textPrimary, lineHeight: 20 },
  summaryConnector: { paddingLeft: 4, paddingVertical: 2 },
  summaryLine: { width: 2, height: 16, backgroundColor: Colors.border },
  summaryDivider: { height: 1, backgroundColor: Colors.border, marginVertical: Spacing.md },
  summaryMeta: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
  summaryMetaItem: { width: '47%', backgroundColor: Colors.bgElevated, borderRadius: Radius.md, padding: Spacing.sm },
  summaryMetaLabel: { fontFamily: FontFamily.regular, fontSize: FontSize.xs, color: Colors.textMuted, marginBottom: 2 },
  summaryMetaValue: { fontFamily: FontFamily.semiBold, fontSize: FontSize.sm, color: Colors.textPrimary, textTransform: 'capitalize' },
  summaryFare: { color: Colors.primary, fontFamily: FontFamily.displayBold, fontSize: FontSize.base },

  // Actions
  actionsRow: { gap: Spacing.sm, marginBottom: Spacing.lg },
  cancelBtn: { backgroundColor: Colors.error + '15', borderRadius: Radius.lg, height: 52, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: Colors.error + '30' },
  cancelBtnText: { fontFamily: FontFamily.semiBold, fontSize: FontSize.base, color: Colors.error },
  supportBtn: { backgroundColor: Colors.bgSurface, borderRadius: Radius.lg, height: 52, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: Colors.border },
  supportBtnText: { fontFamily: FontFamily.semiBold, fontSize: FontSize.base, color: Colors.textSecondary },

  postDeliveryBtns: { gap: Spacing.sm },
  rateBtn: { backgroundColor: '#FFB020' + '20', borderRadius: Radius.lg, height: 54, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: '#FFB020' + '60' },
  rateBtnText: { fontFamily: FontFamily.displayBold, fontSize: FontSize.base, color: '#FFB020' },
  doneBtn: { backgroundColor: Colors.primary, borderRadius: Radius.lg, height: 58, alignItems: 'center', justifyContent: 'center', shadowColor: Colors.primary, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.4, shadowRadius: 16, elevation: 8 },
  doneBtnText: { fontFamily: FontFamily.displayBold, fontSize: FontSize.base, color: Colors.bg },

  driverCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: Colors.bgSurface,
    borderRadius: Radius.xl,
    padding: Spacing.base,
    marginBottom: Spacing.lg,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  driverCardLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  driverAvatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: Colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  driverAvatarText: {
    fontFamily: FontFamily.displayBold,
    fontSize: FontSize.lg,
    color: Colors.bg,
  },
  driverCardInfo: {},
  driverName: {
    fontFamily: FontFamily.semiBold,
    fontSize: FontSize.base,
    color: Colors.textPrimary,
  },
  driverVehicle: {
    fontFamily: FontFamily.regular,
    fontSize: FontSize.sm,
    color: Colors.textSecondary,
    textTransform: 'capitalize',
  },
  driverActions: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  callBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Colors.success + '20',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.success + '40',
  },
  callBtnText: {
    fontSize: 20,
  },
});