import { useState, useEffect } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, ScrollView,
  TextInput, Alert, ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { supabase } from '../../lib/supabase';
import { useAuthStore } from '../../stores/authStore';
import { Colors, FontFamily, FontSize, Spacing, Radius } from '../../constants/theme';

export default function ProfileScreen() {
  const { user, signOut, fetchProfile } = useAuthStore();
  const [fullName, setFullName] = useState(user?.full_name ?? '');
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setFullName(user?.full_name ?? '');
    setPhone(user?.phone ?? '');
  }, [user]);

  const handleSave = async () => {
    if (!user) return;
    setSaving(true);
    const { error } = await supabase
      .from('profiles')
      .update({ full_name: fullName, phone: phone || null })
      .eq('id', user.id);
    setSaving(false);
    if (error) {
      Alert.alert('Error', 'Could not save profile. Try again.');
      return;
    }
    await fetchProfile(user.id);
    setEditing(false);
  };

  const handleSignOut = () => {
    Alert.alert('Sign Out', 'Are you sure you want to sign out?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign Out', style: 'destructive', onPress: signOut },
    ]);
  };

  const menuItems = [
    { emoji: '📍', label: 'Saved Addresses', onPress: () => router.push('/(app)/addresses') },
    { emoji: '🔔', label: 'Notifications', onPress: () => router.push('/(app)/notifications') },
    { emoji: '🛡️', label: 'Privacy Policy', onPress: () => {} },
    { emoji: '📋', label: 'Terms of Service', onPress: () => {} },
    { emoji: '💬', label: 'Contact Support', onPress: () => {} },
  ];

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>

        {/* Header */}
        <View style={styles.header}>
          <Text style={styles.headerTitle}>Profile</Text>
          <TouchableOpacity
            style={styles.editBtn}
            onPress={() => editing ? handleSave() : setEditing(true)}
            disabled={saving}
          >
            {saving
              ? <ActivityIndicator size="small" color={Colors.primary} />
              : <Text style={styles.editBtnText}>{editing ? 'Save' : 'Edit'}</Text>
            }
          </TouchableOpacity>
        </View>

        {/* Avatar */}
        <View style={styles.avatarSection}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>
              {user?.full_name ? user.full_name[0].toUpperCase() : user?.email?.[0].toUpperCase() ?? '?'}
            </Text>
          </View>
          <Text style={styles.displayName}>{user?.full_name || 'Add your name'}</Text>
          <Text style={styles.displayEmail}>{user?.email}</Text>
        </View>

        {/* Profile Fields */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Personal Info</Text>
          <View style={styles.card}>
            {/* Name */}
            <View style={styles.fieldRow}>
              <Text style={styles.fieldEmoji}>👤</Text>
              <View style={styles.fieldContent}>
                <Text style={styles.fieldLabel}>Full Name</Text>
                {editing ? (
                  <TextInput
                    style={styles.fieldInput}
                    value={fullName}
                    onChangeText={setFullName}
                    placeholder="Enter your full name"
                    placeholderTextColor={Colors.textMuted}
                    autoCapitalize="words"
                  />
                ) : (
                  <Text style={styles.fieldValue}>{user?.full_name || 'Not set'}</Text>
                )}
              </View>
            </View>

            <View style={styles.fieldDivider} />

            {/* Phone */}
            <View style={styles.fieldRow}>
              <Text style={styles.fieldEmoji}>📱</Text>
              <View style={styles.fieldContent}>
                <Text style={styles.fieldLabel}>Phone Number</Text>
                {editing ? (
                  <TextInput
                    style={styles.fieldInput}
                    value={phone}
                    onChangeText={setPhone}
                    placeholder="+91 98765 43210"
                    placeholderTextColor={Colors.textMuted}
                    keyboardType="phone-pad"
                  />
                ) : (
                  <Text style={styles.fieldValue}>{user?.phone || 'Not set'}</Text>
                )}
              </View>
            </View>

            <View style={styles.fieldDivider} />

            {/* Email */}
            <View style={styles.fieldRow}>
              <Text style={styles.fieldEmoji}>✉️</Text>
              <View style={styles.fieldContent}>
                <Text style={styles.fieldLabel}>Email</Text>
                <Text style={styles.fieldValue}>{user?.email}</Text>
              </View>
            </View>
          </View>
        </View>

        {/* Cancel edit */}
        {editing && (
          <TouchableOpacity style={styles.cancelBtn} onPress={() => { setEditing(false); setFullName(user?.full_name ?? ''); setPhone(user?.phone ?? ''); }}>
            <Text style={styles.cancelBtnText}>Cancel</Text>
          </TouchableOpacity>
        )}

        {/* Menu items */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Settings</Text>
          <View style={styles.card}>
            {menuItems.map((item, index) => (
              <View key={item.label}>
                <TouchableOpacity style={styles.menuRow} onPress={item.onPress} activeOpacity={0.7}>
                  <Text style={styles.menuEmoji}>{item.emoji}</Text>
                  <Text style={styles.menuLabel}>{item.label}</Text>
                  <Text style={styles.menuArrow}>›</Text>
                </TouchableOpacity>
                {index < menuItems.length - 1 && <View style={styles.fieldDivider} />}
              </View>
            ))}
          </View>
        </View>

        {/* App info */}
        <View style={styles.appInfo}>
          <Text style={styles.appInfoLogo}>⚡ ZipLoad</Text>
          <Text style={styles.appInfoVersion}>Version 1.0.0 · Beta</Text>
        </View>

        {/* Sign Out */}
        <TouchableOpacity style={styles.signOutBtn} onPress={handleSignOut} activeOpacity={0.8}>
          <Text style={styles.signOutText}>Sign Out</Text>
        </TouchableOpacity>

      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.bg },
  scrollContent: { paddingHorizontal: Spacing.base, paddingBottom: Spacing['4xl'] },

  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: Spacing.lg },
  headerTitle: { fontFamily: FontFamily.displayBold, fontSize: FontSize['2xl'], color: Colors.textPrimary, letterSpacing: -0.5 },
  editBtn: { backgroundColor: Colors.bgSurface, borderRadius: Radius.lg, paddingHorizontal: Spacing.base, paddingVertical: Spacing.xs, borderWidth: 1, borderColor: Colors.primary },
  editBtnText: { fontFamily: FontFamily.semiBold, fontSize: FontSize.sm, color: Colors.primary },

  // Avatar
  avatarSection: { alignItems: 'center', paddingVertical: Spacing.xl },
  avatar: { width: 80, height: 80, borderRadius: 40, backgroundColor: Colors.primary, alignItems: 'center', justifyContent: 'center', marginBottom: Spacing.md, shadowColor: Colors.primary, shadowOffset: { width: 0, height: 0 }, shadowOpacity: 0.4, shadowRadius: 16, elevation: 8 },
  avatarText: { fontFamily: FontFamily.displayBold, fontSize: FontSize['2xl'], color: Colors.bg },
  displayName: { fontFamily: FontFamily.displayBold, fontSize: FontSize.lg, color: Colors.textPrimary, marginBottom: 4 },
  displayEmail: { fontFamily: FontFamily.regular, fontSize: FontSize.sm, color: Colors.textSecondary },

  // Section
  section: { marginBottom: Spacing.lg },
  sectionTitle: { fontFamily: FontFamily.displaySemiBold, fontSize: FontSize.base, color: Colors.textPrimary, marginBottom: Spacing.sm },
  card: { backgroundColor: Colors.bgSurface, borderRadius: Radius.xl, borderWidth: 1, borderColor: Colors.border, overflow: 'hidden' },

  // Fields
  fieldRow: { flexDirection: 'row', alignItems: 'center', padding: Spacing.base, gap: Spacing.sm },
  fieldEmoji: { fontSize: 20, width: 28 },
  fieldContent: { flex: 1 },
  fieldLabel: { fontFamily: FontFamily.regular, fontSize: FontSize.xs, color: Colors.textMuted, marginBottom: 2 },
  fieldValue: { fontFamily: FontFamily.medium, fontSize: FontSize.base, color: Colors.textPrimary },
  fieldInput: { fontFamily: FontFamily.medium, fontSize: FontSize.base, color: Colors.textPrimary, borderBottomWidth: 1, borderBottomColor: Colors.primary, paddingBottom: 2 },
  fieldDivider: { height: 1, backgroundColor: Colors.border, marginLeft: Spacing.base },

  // Menu
  menuRow: { flexDirection: 'row', alignItems: 'center', padding: Spacing.base, gap: Spacing.sm },
  menuEmoji: { fontSize: 20, width: 28 },
  menuLabel: { flex: 1, fontFamily: FontFamily.medium, fontSize: FontSize.base, color: Colors.textPrimary },
  menuArrow: { fontFamily: FontFamily.regular, fontSize: FontSize.xl, color: Colors.textMuted },

  cancelBtn: { alignItems: 'center', marginBottom: Spacing.lg },
  cancelBtnText: { fontFamily: FontFamily.semiBold, fontSize: FontSize.base, color: Colors.textMuted },

  appInfo: { alignItems: 'center', paddingVertical: Spacing.xl },
  appInfoLogo: { fontFamily: FontFamily.displayBold, fontSize: FontSize.lg, color: Colors.textMuted },
  appInfoVersion: { fontFamily: FontFamily.regular, fontSize: FontSize.xs, color: Colors.textMuted, marginTop: 4 },

  signOutBtn: { backgroundColor: Colors.error + '15', borderRadius: Radius.lg, height: 54, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: Colors.error + '30', marginBottom: Spacing.base },
  signOutText: { fontFamily: FontFamily.displayBold, fontSize: FontSize.base, color: Colors.error },
});