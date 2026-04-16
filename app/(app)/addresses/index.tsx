import { useState, useEffect, useCallback } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, FlatList,
  TextInput, Alert, ActivityIndicator, Modal, KeyboardAvoidingView, Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useFocusEffect } from 'expo-router';
import { supabase } from '../../../lib/supabase';
import { useAuthStore } from '../../../stores/authStore';
import { Colors, FontFamily, FontSize, Spacing, Radius } from '../../../constants/theme';

interface SavedAddress {
  id: string;
  label: string;
  address_text: string;
  created_at: string;
}

const LABEL_OPTIONS = [
  { label: 'Home',   emoji: '🏠' },
  { label: 'Office', emoji: '🏢' },
  { label: 'Other',  emoji: '📍' },
];

export default function AddressesScreen() {
  const { user } = useAuthStore();
  const [addresses, setAddresses] = useState<SavedAddress[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalVisible, setModalVisible] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  // Form state
  const [selectedLabel, setSelectedLabel] = useState('Home');
  const [addressText, setAddressText] = useState('');

  useFocusEffect(useCallback(() => { fetchAddresses(); }, []));

  const fetchAddresses = async () => {
    if (!user) return;
    setLoading(true);
    const { data } = await supabase
      .from('saved_addresses')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: true });
    if (data) setAddresses(data);
    setLoading(false);
  };

  const openAddModal = () => {
    setEditingId(null);
    setSelectedLabel('Home');
    setAddressText('');
    setModalVisible(true);
  };

  const openEditModal = (addr: SavedAddress) => {
    setEditingId(addr.id);
    setSelectedLabel(addr.label);
    setAddressText(addr.address_text);
    setModalVisible(true);
  };

  const handleSave = async () => {
    if (!user || !addressText.trim()) return;
    setSaving(true);

    if (editingId) {
      await supabase
        .from('saved_addresses')
        .update({ label: selectedLabel, address_text: addressText.trim() })
        .eq('id', editingId);
    } else {
      await supabase
        .from('saved_addresses')
        .insert({
          user_id: user.id,
          label: selectedLabel,
          address_text: addressText.trim(),
          location: 'POINT(0 0)', // placeholder until maps
        });
    }

    setSaving(false);
    setModalVisible(false);
    fetchAddresses();
  };

  const handleDelete = (id: string, label: string) => {
    Alert.alert(
      'Delete Address',
      `Remove "${label}" from saved addresses?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete', style: 'destructive',
          onPress: async () => {
            await supabase.from('saved_addresses').delete().eq('id', id);
            fetchAddresses();
          },
        },
      ]
    );
  };

  const getLabelEmoji = (label: string) =>
    LABEL_OPTIONS.find(l => l.label === label)?.emoji ?? '📍';

  const renderAddress = ({ item }: { item: SavedAddress }) => (
    <View style={styles.addressCard}>
      <View style={styles.addressIcon}>
        <Text style={styles.addressEmoji}>{getLabelEmoji(item.label)}</Text>
      </View>
      <View style={styles.addressContent}>
        <Text style={styles.addressLabel}>{item.label}</Text>
        <Text style={styles.addressText} numberOfLines={2}>{item.address_text}</Text>
      </View>
      <View style={styles.addressActions}>
        <TouchableOpacity style={styles.actionBtn} onPress={() => openEditModal(item)}>
          <Text style={styles.actionBtnText}>✏️</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.actionBtn} onPress={() => handleDelete(item.id, item.label)}>
          <Text style={styles.actionBtnText}>🗑️</Text>
        </TouchableOpacity>
      </View>
    </View>
  );

  return (
    <SafeAreaView style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => router.back()}>
          <Text style={styles.backText}>←</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Saved Addresses</Text>
        <TouchableOpacity style={styles.addBtn} onPress={openAddModal}>
          <Text style={styles.addBtnText}>+ Add</Text>
        </TouchableOpacity>
      </View>

      {loading ? (
        <View style={styles.loadingState}>
          <ActivityIndicator color={Colors.primary} size="large" />
        </View>
      ) : (
        <FlatList
          data={addresses}
          renderItem={renderAddress}
          keyExtractor={item => item.id}
          contentContainerStyle={[styles.listContent, addresses.length === 0 && styles.listEmpty]}
          showsVerticalScrollIndicator={false}
          ListEmptyComponent={
            <View style={styles.emptyState}>
              <Text style={styles.emptyEmoji}>📍</Text>
              <Text style={styles.emptyTitle}>No saved addresses</Text>
              <Text style={styles.emptySubtitle}>Save your home, office or frequent locations for faster booking</Text>
              <TouchableOpacity style={styles.emptyAddBtn} onPress={openAddModal}>
                <Text style={styles.emptyAddBtnText}>+ Add Address</Text>
              </TouchableOpacity>
            </View>
          }
        />
      )}

      {/* Add / Edit Modal */}
      <Modal
        visible={modalVisible}
        animationType="slide"
        transparent
        onRequestClose={() => setModalVisible(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalOverlay}
        >
          <TouchableOpacity style={styles.modalBackdrop} onPress={() => setModalVisible(false)} />
          <View style={styles.modalSheet}>
            <View style={styles.modalHandle} />
            <Text style={styles.modalTitle}>{editingId ? 'Edit Address' : 'Add Address'}</Text>

            {/* Label picker */}
            <Text style={styles.fieldLabel}>Label</Text>
            <View style={styles.labelRow}>
              {LABEL_OPTIONS.map(opt => (
                <TouchableOpacity
                  key={opt.label}
                  style={[styles.labelChip, selectedLabel === opt.label && styles.labelChipActive]}
                  onPress={() => setSelectedLabel(opt.label)}
                >
                  <Text style={styles.labelChipEmoji}>{opt.emoji}</Text>
                  <Text style={[styles.labelChipText, selectedLabel === opt.label && styles.labelChipTextActive]}>
                    {opt.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            {/* Address input */}
            <Text style={styles.fieldLabel}>Full Address</Text>
            <View style={styles.inputCard}>
              <TextInput
                style={styles.addressInput}
                value={addressText}
                onChangeText={setAddressText}
                placeholder="Enter full address with landmark..."
                placeholderTextColor={Colors.textMuted}
                multiline
                numberOfLines={3}
                autoFocus
              />
            </View>

            <TouchableOpacity
              style={[styles.saveBtn, (!addressText.trim() || saving) && styles.saveBtnDisabled]}
              onPress={handleSave}
              disabled={!addressText.trim() || saving}
            >
              {saving
                ? <ActivityIndicator color={Colors.bg} />
                : <Text style={styles.saveBtnText}>{editingId ? 'Update Address' : 'Save Address'}</Text>
              }
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.bg },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: Spacing.base, paddingVertical: Spacing.md, borderBottomWidth: 1, borderBottomColor: Colors.border },
  backBtn: { width: 40, height: 40, borderRadius: Radius.full, backgroundColor: Colors.bgSurface, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: Colors.border },
  backText: { fontFamily: FontFamily.bold, fontSize: FontSize.lg, color: Colors.textPrimary },
  headerTitle: { fontFamily: FontFamily.displayBold, fontSize: FontSize.md, color: Colors.textPrimary },
  addBtn: { backgroundColor: Colors.primary, borderRadius: Radius.lg, paddingHorizontal: Spacing.md, paddingVertical: Spacing.xs },
  addBtnText: { fontFamily: FontFamily.semiBold, fontSize: FontSize.sm, color: Colors.bg },
  loadingState: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  listContent: { padding: Spacing.base },
  listEmpty: { flex: 1 },

  // Address card
  addressCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: Colors.bgSurface, borderRadius: Radius.xl, padding: Spacing.base, marginBottom: Spacing.sm, borderWidth: 1, borderColor: Colors.border, gap: Spacing.sm },
  addressIcon: { width: 44, height: 44, borderRadius: Radius.full, backgroundColor: Colors.bgElevated, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: Colors.border },
  addressEmoji: { fontSize: 20 },
  addressContent: { flex: 1 },
  addressLabel: { fontFamily: FontFamily.displaySemiBold, fontSize: FontSize.base, color: Colors.textPrimary, marginBottom: 2 },
  addressText: { fontFamily: FontFamily.regular, fontSize: FontSize.sm, color: Colors.textSecondary, lineHeight: 18 },
  addressActions: { flexDirection: 'row', gap: Spacing.xs },
  actionBtn: { width: 36, height: 36, borderRadius: Radius.md, backgroundColor: Colors.bgElevated, alignItems: 'center', justifyContent: 'center' },
  actionBtnText: { fontSize: 16 },

  // Empty state
  emptyState: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: Spacing['4xl'] },
  emptyEmoji: { fontSize: 56, marginBottom: Spacing.lg },
  emptyTitle: { fontFamily: FontFamily.displayBold, fontSize: FontSize.xl, color: Colors.textPrimary, marginBottom: Spacing.sm },
  emptySubtitle: { fontFamily: FontFamily.regular, fontSize: FontSize.base, color: Colors.textSecondary, textAlign: 'center', lineHeight: 22, paddingHorizontal: Spacing['2xl'] },
  emptyAddBtn: { marginTop: Spacing.xl, backgroundColor: Colors.primary, borderRadius: Radius.lg, paddingHorizontal: Spacing['2xl'], paddingVertical: Spacing.md },
  emptyAddBtnText: { fontFamily: FontFamily.displayBold, fontSize: FontSize.base, color: Colors.bg },

  // Modal
  modalOverlay: { flex: 1, justifyContent: 'flex-end' },
  modalBackdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.6)' },
  modalSheet: { backgroundColor: Colors.bgSurface, borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: Spacing['2xl'], paddingBottom: Spacing['4xl'], borderTopWidth: 1, borderColor: Colors.border },
  modalHandle: { width: 40, height: 4, backgroundColor: Colors.border, borderRadius: 2, alignSelf: 'center', marginBottom: Spacing.lg },
  modalTitle: { fontFamily: FontFamily.displayBold, fontSize: FontSize.xl, color: Colors.textPrimary, marginBottom: Spacing.lg },
  fieldLabel: { fontFamily: FontFamily.semiBold, fontSize: FontSize.sm, color: Colors.textSecondary, marginBottom: Spacing.sm },
  labelRow: { flexDirection: 'row', gap: Spacing.sm, marginBottom: Spacing.lg },
  labelChip: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: Spacing.xs, paddingVertical: Spacing.sm, backgroundColor: Colors.bgElevated, borderRadius: Radius.lg, borderWidth: 1.5, borderColor: Colors.border },
  labelChipActive: { borderColor: Colors.primary, backgroundColor: Colors.primary + '20' },
  labelChipEmoji: { fontSize: 18 },
  labelChipText: { fontFamily: FontFamily.semiBold, fontSize: FontSize.sm, color: Colors.textSecondary },
  labelChipTextActive: { color: Colors.primary },
  inputCard: { backgroundColor: Colors.bgElevated, borderRadius: Radius.lg, padding: Spacing.base, marginBottom: Spacing.lg, borderWidth: 1, borderColor: Colors.border },
  addressInput: { fontFamily: FontFamily.regular, fontSize: FontSize.base, color: Colors.textPrimary, minHeight: 72 },
  saveBtn: { backgroundColor: Colors.primary, borderRadius: Radius.lg, height: 56, alignItems: 'center', justifyContent: 'center', shadowColor: Colors.primary, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.35, shadowRadius: 12, elevation: 6 },
  saveBtnDisabled: { backgroundColor: Colors.bgElevated, shadowOpacity: 0, elevation: 0 },
  saveBtnText: { fontFamily: FontFamily.displayBold, fontSize: FontSize.base, color: Colors.bg },
});