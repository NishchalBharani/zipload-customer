import { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, TextInput, ActivityIndicator, Alert, ScrollView } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { supabase } from '../../../lib/supabase';
import { useAuthStore } from '../../../stores/authStore';
import { Colors, FontFamily, FontSize, Spacing, Radius } from '../../../constants/theme';

const RATING_TAGS = ['On time', 'Handled with care', 'Friendly driver', 'Fast delivery', 'Professional', 'Great communication'];
const STAR_LABELS = ['', 'Poor', 'Fair', 'Good', 'Great', 'Excellent'];

export default function RatingScreen() {
  const { orderId, driverId } = useLocalSearchParams<{ orderId: string; driverId?: string }>();
  const { user } = useAuthStore();
  const [rating, setRating] = useState(0);
  const [review, setReview] = useState('');
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  const toggleTag = (tag: string) => {
    setSelectedTags(prev =>
      prev.includes(tag) ? prev.filter(t => t !== tag) : [...prev, tag]
    );
  };

  const handleSubmit = async () => {
    if (!user || rating === 0) return;
    setSaving(true);
    const { error } = await supabase.from('ratings').insert({
      order_id: orderId,
      customer_id: user.id,
      driver_id: driverId ?? null,
      rating,
      review: review.trim() || null,
      tags: selectedTags,
    });
    setSaving(false);
    if (error) { Alert.alert('Error', 'Could not submit rating. Try again.'); return; }
    router.replace('/(app)/orders');
  };

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <TouchableOpacity style={styles.skipBtn} onPress={() => router.replace('/(app)/orders')}>
            <Text style={styles.skipText}>Skip</Text>
          </TouchableOpacity>
        </View>
        <View style={styles.hero}>
          <Text style={styles.heroEmoji}>📦</Text>
          <Text style={styles.heroTitle}>Order Delivered!</Text>
          <Text style={styles.heroSubtitle}>How was your delivery experience?</Text>
        </View>
        <View style={styles.starsRow}>
          {[1, 2, 3, 4, 5].map(star => (
            <TouchableOpacity key={star} onPress={() => setRating(star)} activeOpacity={0.7}>
              <Text style={[styles.star, rating >= star && styles.starActive]}>★</Text>
            </TouchableOpacity>
          ))}
        </View>
        {rating > 0 && <Text style={styles.ratingLabel}>{STAR_LABELS[rating]}</Text>}
        {rating >= 3 && (
          <>
            <Text style={styles.sectionTitle}>What went well?</Text>
            <View style={styles.tagsRow}>
              {RATING_TAGS.map(tag => (
                <TouchableOpacity
                  key={tag}
                  style={[styles.tagChip, selectedTags.includes(tag) && styles.tagChipActive]}
                  onPress={() => toggleTag(tag)}
                >
                  <Text style={[styles.tagText, selectedTags.includes(tag) && styles.tagTextActive]}>
                    {selectedTags.includes(tag) ? '✓ ' : ''}{tag}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </>
        )}
        <Text style={styles.sectionTitle}>Add a comment (optional)</Text>
        <View style={styles.reviewCard}>
          <TextInput
            style={styles.reviewInput}
            value={review}
            onChangeText={setReview}
            placeholder="Tell us more about your experience..."
            placeholderTextColor={Colors.textMuted}
            multiline
            numberOfLines={3}
            maxLength={300}
          />
          <Text style={styles.charCount}>{review.length}/300</Text>
        </View>
        <TouchableOpacity
          style={[styles.submitBtn, (rating === 0 || saving) && styles.submitBtnDisabled]}
          onPress={handleSubmit}
          disabled={rating === 0 || saving}
        >
          {saving
            ? <ActivityIndicator color={Colors.bg} />
            : <Text style={styles.submitBtnText}>Submit Rating →</Text>
          }
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.bg },
  scroll: { paddingHorizontal: Spacing['2xl'], paddingBottom: Spacing['4xl'] },
  header: { alignItems: 'flex-end', paddingVertical: Spacing.md },
  skipBtn: { paddingHorizontal: Spacing.md, paddingVertical: Spacing.xs },
  skipText: { fontFamily: FontFamily.medium, fontSize: FontSize.base, color: Colors.textMuted },
  hero: { alignItems: 'center', paddingVertical: Spacing['2xl'] },
  heroEmoji: { fontSize: 72, marginBottom: Spacing.lg },
  heroTitle: { fontFamily: FontFamily.displayBold, fontSize: FontSize['2xl'], color: Colors.textPrimary, marginBottom: Spacing.sm },
  heroSubtitle: { fontFamily: FontFamily.regular, fontSize: FontSize.base, color: Colors.textSecondary },
  starsRow: { flexDirection: 'row', justifyContent: 'center', gap: Spacing.sm, marginBottom: Spacing.sm },
  star: { fontSize: 48, color: Colors.border },
  starActive: { color: '#FFB020' },
  ratingLabel: { fontFamily: FontFamily.displayBold, fontSize: FontSize.lg, color: Colors.textPrimary, textAlign: 'center', marginBottom: Spacing.xl },
  sectionTitle: { fontFamily: FontFamily.displaySemiBold, fontSize: FontSize.base, color: Colors.textPrimary, marginBottom: Spacing.sm, marginTop: Spacing.lg },
  tagsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm, marginBottom: Spacing.sm },
  tagChip: { paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm, borderRadius: Radius.full, backgroundColor: Colors.bgSurface, borderWidth: 1.5, borderColor: Colors.border },
  tagChipActive: { borderColor: Colors.primary, backgroundColor: Colors.primary + '20' },
  tagText: { fontFamily: FontFamily.medium, fontSize: FontSize.sm, color: Colors.textSecondary },
  tagTextActive: { color: Colors.primary },
  reviewCard: { backgroundColor: Colors.bgSurface, borderRadius: Radius.lg, padding: Spacing.base, borderWidth: 1, borderColor: Colors.border, marginBottom: Spacing.xl },
  reviewInput: { fontFamily: FontFamily.regular, fontSize: FontSize.base, color: Colors.textPrimary, minHeight: 80 },
  charCount: { fontFamily: FontFamily.regular, fontSize: FontSize.xs, color: Colors.textMuted, textAlign: 'right', marginTop: Spacing.xs },
  submitBtn: { backgroundColor: Colors.primary, borderRadius: Radius.lg, height: 58, alignItems: 'center', justifyContent: 'center', shadowColor: Colors.primary, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.4, shadowRadius: 16, elevation: 8 },
  submitBtnDisabled: { backgroundColor: Colors.bgElevated, shadowOpacity: 0, elevation: 0 },
  submitBtnText: { fontFamily: FontFamily.displayBold, fontSize: FontSize.md, color: Colors.bg },
});