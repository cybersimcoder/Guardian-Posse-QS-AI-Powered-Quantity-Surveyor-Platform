import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  Pressable,
  ActivityIndicator,
  Platform,
  KeyboardAvoidingView,
  ScrollView,
} from 'react-native';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useColors } from '@/hooks/useColors';
import { createCase } from '@/lib/api';

export default function NewCaseScreen() {
  const colors = useColors();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: () => createCase({ name: name.trim(), description: description.trim() || undefined }),
    onSuccess: (newCase) => {
      queryClient.invalidateQueries({ queryKey: ['cn-cases'] });
      queryClient.invalidateQueries({ queryKey: ['cn-dashboard'] });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      // Navigate to the new case workspace
      router.replace(`/case/${newCase.id}`);
    },
    onError: (e: unknown) => {
      const msg = e instanceof Error ? e.message : 'Could not create case. Please try again.';
      setError(msg);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    },
  });

  const handleCreate = () => {
    setError(null);
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Case name is required.');
      return;
    }
    if (trimmed.length < 2) {
      setError('Case name must be at least 2 characters.');
      return;
    }
    mutation.mutate();
  };

  const topPad = Platform.OS === 'web' ? 67 : insets.top;
  const bottomPad = Platform.OS === 'web' ? 34 : insets.bottom;

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        {/* Header */}
        <View
          style={[
            styles.header,
            { backgroundColor: colors.foreground, paddingTop: topPad + 16, borderBottomColor: 'transparent' },
          ]}
        >
          <Pressable onPress={() => router.back()} style={styles.closeBtn}>
            <Feather name="x" size={22} color="rgba(255,255,255,0.7)" />
          </Pressable>
          <Text style={styles.headerTitle}>New Case</Text>
          <Pressable
            onPress={handleCreate}
            disabled={mutation.isPending || !name.trim()}
            style={({ pressed }) => [
              styles.createBtn,
              {
                backgroundColor: colors.primary,
                opacity: mutation.isPending || !name.trim() || pressed ? 0.6 : 1,
              },
            ]}
          >
            {mutation.isPending ? (
              <ActivityIndicator size="small" color="#fff" />
            ) : (
              <Text style={styles.createBtnText}>Create</Text>
            )}
          </Pressable>
        </View>

        <ScrollView
          contentContainerStyle={[styles.content, { paddingBottom: bottomPad + 24 }]}
          keyboardShouldPersistTaps="handled"
        >
          {/* Disclosure */}
          <View style={[styles.disclosureBanner, { backgroundColor: colors.muted }]}>
            <Feather name="info" size={13} color={colors.mutedForeground} />
            <Text style={[styles.disclosureText, { color: colors.mutedForeground }]}>
              Sample data only — do not enter real patient health information (PHI)
            </Text>
          </View>

          {/* Name field */}
          <View style={styles.fieldGroup}>
            <Text style={[styles.fieldLabel, { color: colors.mutedForeground }]}>
              CASE NAME *
            </Text>
            <TextInput
              style={[
                styles.input,
                {
                  backgroundColor: colors.card,
                  borderColor: error && !name.trim() ? colors.destructive : colors.border,
                  color: colors.foreground,
                },
              ]}
              placeholder="e.g. Patient Follow-up Visit #12"
              placeholderTextColor={colors.mutedForeground}
              value={name}
              onChangeText={(v) => { setName(v); setError(null); }}
              autoFocus
              returnKeyType="next"
              maxLength={120}
              editable={!mutation.isPending}
            />
            <Text style={[styles.charCount, { color: colors.mutedForeground }]}>
              {name.length}/120
            </Text>
          </View>

          {/* Description field */}
          <View style={styles.fieldGroup}>
            <Text style={[styles.fieldLabel, { color: colors.mutedForeground }]}>
              DESCRIPTION (OPTIONAL)
            </Text>
            <TextInput
              style={[
                styles.textArea,
                {
                  backgroundColor: colors.card,
                  borderColor: colors.border,
                  color: colors.foreground,
                },
              ]}
              placeholder="Brief context about this case (no PHI)…"
              placeholderTextColor={colors.mutedForeground}
              value={description}
              onChangeText={setDescription}
              multiline
              numberOfLines={4}
              maxLength={500}
              textAlignVertical="top"
              editable={!mutation.isPending}
            />
            <Text style={[styles.charCount, { color: colors.mutedForeground }]}>
              {description.length}/500
            </Text>
          </View>

          {/* Error */}
          {error && (
            <View style={[styles.errorBanner, { backgroundColor: '#FEE2E2', borderColor: '#FECACA' }]}>
              <Feather name="alert-circle" size={14} color={colors.destructive} />
              <Text style={[styles.errorText, { color: colors.destructive }]}>{error}</Text>
            </View>
          )}

          {/* Create button (also at bottom for ergonomics) */}
          <Pressable
            onPress={handleCreate}
            disabled={mutation.isPending || !name.trim()}
            style={({ pressed }) => [
              styles.submitBtn,
              {
                backgroundColor: colors.primary,
                opacity: mutation.isPending || !name.trim() || pressed ? 0.6 : 1,
              },
            ]}
          >
            {mutation.isPending ? (
              <ActivityIndicator size="small" color="#fff" />
            ) : (
              <>
                <Feather name="folder-plus" size={16} color="#fff" />
                <Text style={styles.submitBtnText}>Create Case</Text>
              </>
            )}
          </Pressable>

          <Text style={[styles.hint, { color: colors.mutedForeground }]}>
            Once created, you can generate SOAP notes, prior auth letters, appeals, and summaries inside the case workspace.
          </Text>
        </ScrollView>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 16,
  },
  closeBtn: { padding: 4 },
  headerTitle: {
    fontSize: 17,
    fontFamily: 'Inter_600SemiBold',
    color: '#FFFFFF',
  },
  createBtn: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 8,
    minWidth: 70,
    alignItems: 'center',
  },
  createBtnText: {
    color: '#fff',
    fontSize: 14,
    fontFamily: 'Inter_600SemiBold',
  },
  content: { padding: 16, gap: 4 },
  disclosureBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    borderRadius: 10,
    padding: 12,
    marginBottom: 20,
  },
  disclosureText: {
    fontSize: 12,
    fontFamily: 'Inter_400Regular',
    flex: 1,
    lineHeight: 17,
  },
  fieldGroup: { marginBottom: 16 },
  fieldLabel: {
    fontSize: 11,
    fontFamily: 'Inter_600SemiBold',
    letterSpacing: 0.5,
    marginBottom: 8,
  },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    fontFamily: 'Inter_400Regular',
  },
  textArea: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    fontFamily: 'Inter_400Regular',
    minHeight: 110,
  },
  charCount: {
    fontSize: 11,
    fontFamily: 'Inter_400Regular',
    textAlign: 'right',
    marginTop: 4,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    borderWidth: 1,
    borderRadius: 8,
    padding: 10,
    marginBottom: 8,
  },
  errorText: {
    fontSize: 13,
    fontFamily: 'Inter_400Regular',
    flex: 1,
    lineHeight: 18,
  },
  submitBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    borderRadius: 12,
    marginTop: 8,
    marginBottom: 16,
  },
  submitBtnText: {
    color: '#fff',
    fontSize: 15,
    fontFamily: 'Inter_600SemiBold',
  },
  hint: {
    fontSize: 12,
    fontFamily: 'Inter_400Regular',
    textAlign: 'center',
    lineHeight: 18,
    paddingHorizontal: 8,
  },
});
