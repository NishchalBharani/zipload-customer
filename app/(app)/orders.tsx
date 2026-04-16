import { useState, useEffect, useCallback } from 'react';
import {
  View, Text, StyleSheet, FlatList, TouchableOpacity,
  RefreshControl, ActivityIndicator,
} from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { supabase } from '../../lib/supabase';
import { useAuthStore } from '../../stores/authStore';
import { Colors, FontFamily, FontSize, Spacing, Radius } from '../../constants/theme';
import { Order, OrderStatus } from '../../types';

const STATUS_CONFIG: Record<OrderStatus, { label: string; color: string; emoji: string }> = {
  pending:    { label: 'Finding Driver',  color: Colors.warning,  emoji: '🔍' },
  accepted:   { label: 'Driver Assigned', color: Colors.info,     emoji: '✅' },
  pickup:     { label: 'Driver En Route', color: Colors.info,     emoji: '🏍️' },
  in_transit: { label: 'In Transit',      color: Colors.primary,  emoji: '🚚' },
  delivered:  { label: 'Delivered',       color: Colors.success,  emoji: '📦' },
  cancelled:  { label: 'Cancelled',       color: Colors.error,    emoji: '❌' },
};

const VEHICLE_EMOJI: Record<string, string> = {
  bike: '🏍️',
  three_wheeler: '🛺',
  truck: '🚛',
};

type FilterTab = 'active' | 'past';

export default function OrdersScreen() {
  const { user } = useAuthStore();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState<FilterTab>('active');

  // Refresh orders whenever this tab comes into focus
  useFocusEffect(
    useCallback(() => {
      fetchOrders();
    }, [activeTab])
  );

  const fetchOrders = async () => {
    if (!user) return;
    setLoading(true);

    const activeStatuses = ['pending', 'accepted', 'pickup', 'in_transit'];
    const pastStatuses = ['delivered', 'cancelled'];
    const statuses = activeTab === 'active' ? activeStatuses : pastStatuses;

    const { data, error } = await supabase
      .from('orders')
      .select('*')
      .eq('customer_id', user.id)
      .in('status', statuses)
      .order('created_at', { ascending: false });

    if (data) setOrders(data);
    setLoading(false);
    setRefreshing(false);
  };

  const onRefresh = () => {
    setRefreshing(true);
    fetchOrders();
  };

  const formatDate = (dateStr: string) => {
    const date = new Date(dateStr);
    return date.toLocaleDateString('en-IN', {
      day: 'numeric', month: 'short', year: 'numeric',
      hour: '2-digit', minute: '2-digit',
    });
  };

  const renderOrder = ({ item }: { item: Order }) => {
    const status = STATUS_CONFIG[item.status as OrderStatus];
    const isActive = ['pending', 'accepted', 'pickup', 'in_transit'].includes(item.status);

    return (
      <TouchableOpacity
        style={styles.orderCard}
        onPress={() => isActive && router.push({
          pathname: '/(app)/tracking/[orderId]',
          params: { orderId: item.id },
        })}
        activeOpacity={isActive ? 0.8 : 1}
      >
        {/* Top row */}
        <View style={styles.orderHeader}>
          <View style={styles.orderIdRow}>
            <Text style={styles.vehicleEmoji}>{VEHICLE_EMOJI[item.vehicle_type]}</Text>
            <Text style={styles.orderId}>{item.order_number}</Text>
          </View>
          <View style={[styles.statusBadge, { backgroundColor: status.color + '20', borderColor: status.color + '40' }]}>
            <Text style={styles.statusEmoji}>{status.emoji}</Text>
            <Text style={[styles.statusText, { color: status.color }]}>{status.label}</Text>
          </View>
        </View>

        {/* Route */}
        <View style={styles.routeSection}>
          <View style={styles.routeRow}>
            <View style={styles.dotGreen} />
            <Text style={styles.routeText} numberOfLines={1}>{item.pickup_address}</Text>
          </View>
          <View style={styles.routeLineWrap}>
            <View style={styles.routeLine} />
          </View>
          <View style={styles.routeRow}>
            <View style={styles.dotRed} />
            <Text style={styles.routeText} numberOfLines={1}>{item.drop_address}</Text>
          </View>
        </View>

        {/* Footer */}
        <View style={styles.orderFooter}>
          <Text style={styles.orderDate}>{formatDate(item.created_at)}</Text>
          <View style={styles.fareRow}>
            <Text style={styles.fareLabel}>
              {item.payment_method === 'cod' ? '💵 COD' : '📱 UPI'} ·
            </Text>
            <Text style={styles.fareAmount}>₹{item.total_fare}</Text>
          </View>
        </View>

        {/* Track button for active orders */}
        {isActive && (
          <View style={styles.trackBtnRow}>
            <View style={styles.trackBtn}>
              <Text style={styles.trackBtnText}>Track Order →</Text>
            </View>
          </View>
        )}
      </TouchableOpacity>
    );
  };

  const renderEmpty = () => (
    <View style={styles.emptyState}>
      <Text style={styles.emptyEmoji}>{activeTab === 'active' ? '🚀' : '📋'}</Text>
      <Text style={styles.emptyTitle}>
        {activeTab === 'active' ? 'No active orders' : 'No past orders'}
      </Text>
      <Text style={styles.emptySubtitle}>
        {activeTab === 'active'
          ? 'Place a delivery to see it here'
          : 'Your completed orders will appear here'}
      </Text>
      {activeTab === 'active' && (
        <TouchableOpacity style={styles.bookNowBtn} onPress={() => router.push('/(app)/home')}>
          <Text style={styles.bookNowText}>Book a Delivery →</Text>
        </TouchableOpacity>
      )}
    </View>
  );

  return (
    <SafeAreaView style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>My Orders</Text>
      </View>

      {/* Filter Tabs */}
      <View style={styles.tabRow}>
        {(['active', 'past'] as FilterTab[]).map((tab) => (
          <TouchableOpacity
            key={tab}
            style={[styles.tab, activeTab === tab && styles.tabActive]}
            onPress={() => { setActiveTab(tab); setOrders([]); }}
          >
            <Text style={[styles.tabText, activeTab === tab && styles.tabTextActive]}>
              {tab === 'active' ? '🔴 Active' : '✅ Past'}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {loading && orders.length === 0 ? (
        <View style={styles.loadingState}>
          <ActivityIndicator color={Colors.primary} size="large" />
        </View>
      ) : (
        <FlatList
          data={orders}
          renderItem={renderOrder}
          keyExtractor={(item) => item.id}
          contentContainerStyle={[styles.listContent, orders.length === 0 && styles.listEmpty]}
          showsVerticalScrollIndicator={false}
          ListEmptyComponent={renderEmpty}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={Colors.primary}
              colors={[Colors.primary]}
            />
          }
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.bg },
  header: { paddingHorizontal: Spacing.base, paddingVertical: Spacing.lg },
  headerTitle: { fontFamily: FontFamily.displayBold, fontSize: FontSize['2xl'], color: Colors.textPrimary, letterSpacing: -0.5 },

  // Filter tabs
  tabRow: { flexDirection: 'row', marginHorizontal: Spacing.base, marginBottom: Spacing.base, backgroundColor: Colors.bgSurface, borderRadius: Radius.lg, padding: 4, borderWidth: 1, borderColor: Colors.border },
  tab: { flex: 1, paddingVertical: Spacing.sm, alignItems: 'center', borderRadius: Radius.md },
  tabActive: { backgroundColor: Colors.primary },
  tabText: { fontFamily: FontFamily.semiBold, fontSize: FontSize.sm, color: Colors.textMuted },
  tabTextActive: { color: Colors.bg },

  listContent: { paddingHorizontal: Spacing.base, paddingBottom: Spacing['4xl'] },
  listEmpty: { flex: 1 },
  loadingState: { flex: 1, alignItems: 'center', justifyContent: 'center' },

  // Order card
  orderCard: {
    backgroundColor: Colors.bgSurface, borderRadius: Radius.xl,
    padding: Spacing.base, marginBottom: Spacing.md,
    borderWidth: 1, borderColor: Colors.border,
  },
  orderHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: Spacing.md },
  orderIdRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.xs },
  vehicleEmoji: { fontSize: 18 },
  orderId: { fontFamily: FontFamily.bold, fontSize: FontSize.sm, color: Colors.textSecondary },
  statusBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: Spacing.sm, paddingVertical: 4, borderRadius: Radius.full, borderWidth: 1 },
  statusEmoji: { fontSize: 12 },
  statusText: { fontFamily: FontFamily.semiBold, fontSize: FontSize.xs },

  // Route
  routeSection: { marginBottom: Spacing.md },
  routeRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  dotGreen: { width: 8, height: 8, borderRadius: 4, backgroundColor: Colors.primary },
  dotRed: { width: 8, height: 8, borderRadius: 4, backgroundColor: Colors.accent },
  routeLineWrap: { paddingLeft: 3, paddingVertical: 2 },
  routeLine: { width: 2, height: 14, backgroundColor: Colors.border },
  routeText: { flex: 1, fontFamily: FontFamily.regular, fontSize: FontSize.sm, color: Colors.textPrimary },

  // Footer
  orderFooter: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderTopWidth: 1, borderTopColor: Colors.border, paddingTop: Spacing.sm },
  orderDate: { fontFamily: FontFamily.regular, fontSize: FontSize.xs, color: Colors.textMuted },
  fareRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  fareLabel: { fontFamily: FontFamily.regular, fontSize: FontSize.xs, color: Colors.textMuted },
  fareAmount: { fontFamily: FontFamily.displayBold, fontSize: FontSize.base, color: Colors.primary },

  // Track button
  trackBtnRow: { marginTop: Spacing.sm },
  trackBtn: { backgroundColor: Colors.primary + '15', borderRadius: Radius.md, paddingVertical: Spacing.xs, alignItems: 'center', borderWidth: 1, borderColor: Colors.primary + '30' },
  trackBtnText: { fontFamily: FontFamily.semiBold, fontSize: FontSize.sm, color: Colors.primary },

  // Empty state
  emptyState: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: Spacing['4xl'] },
  emptyEmoji: { fontSize: 56, marginBottom: Spacing.lg },
  emptyTitle: { fontFamily: FontFamily.displayBold, fontSize: FontSize.xl, color: Colors.textPrimary, marginBottom: Spacing.sm },
  emptySubtitle: { fontFamily: FontFamily.regular, fontSize: FontSize.base, color: Colors.textSecondary, textAlign: 'center', lineHeight: 22 },
  bookNowBtn: { marginTop: Spacing.xl, backgroundColor: Colors.primary, borderRadius: Radius.lg, paddingHorizontal: Spacing['2xl'], paddingVertical: Spacing.md },
  bookNowText: { fontFamily: FontFamily.displayBold, fontSize: FontSize.base, color: Colors.bg },
});