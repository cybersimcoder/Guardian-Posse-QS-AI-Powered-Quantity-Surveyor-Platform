import React, { useCallback } from 'react';
import {
  View,
  Text,
  FlatList,
  StyleSheet,
  RefreshControl,
  Pressable,
  ActivityIndicator,
  Platform,
} from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { Feather } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useColors } from '@/hooks/useColors';
import { listAudit, type CnAuditEntry } from '@/lib/api';

const ACTION_META: Record<
  string,
  { label: string; icon: string; colorKey: 'primary' | 'success' | 'warning' | 'destructive' | 'mutedForeground' }
> = {
  case_created:    { label: 'Case created',    icon: 'folder-plus',  colorKey: 'primary' },
  case_updated:    { label: 'Case updated',    icon: 'edit-2',       colorKey: 'mutedForeground' },
  case_deleted:    { label: 'Case deleted',    icon: 'trash-2',      colorKey: 'destructive' },
  output_generated:{ label: 'Output generated',icon: 'zap',          colorKey: 'primary' },
  output_viewed:   { label: 'Output viewed',   icon: 'eye',          colorKey: 'mutedForeground' },
  output_edited:   { label: 'Output edited',   icon: 'edit',         colorKey: 'warning' },
  output_approved: { label: 'Output approved', icon: 'check-circle', colorKey: 'success' },
  output_exported: { label: 'Output exported', icon: 'download',     colorKey: 'success' },
  output_deleted:  { label: 'Output deleted',  icon: 'trash-2',      colorKey: 'destructive' },
};

function formatDateTime(iso: string): string {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '—';
  const now = new Date();
  const diff = now.getTime() - d.getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function AuditRow({ item, colors }: { item: CnAuditEntry; colors: ReturnType<typeof useColors> }) {
  const meta = ACTION_META[item.action] ?? {
    label: item.action,
    icon: 'activity',
    colorKey: 'mutedForeground' as const,
  };

  const iconColor = colors[meta.colorKey as keyof typeof colors] as string;

  return (
    <View style={[styles.row, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <View style={[styles.iconWrap, { backgroundColor: colors.muted }]}>
        <Feather name={meta.icon as 'activity'} size={16} color={iconColor} />
      </View>
      <View style={styles.rowBody}>
        <Text style={[styles.rowLabel, { color: colors.foreground }]}>{meta.label}</Text>
        {item.caseId != null && (
          <Text style={[styles.rowSub, { color: colors.mutedForeground }]}>
            Case #{item.caseId}
            {item.outputId != null ? `  ·  Output #${item.outputId}` : ''}
          </Text>
        )}
      </View>
      <Text style={[styles.rowTime, { color: colors.mutedForeground }]}>
        {formatDateTime(item.createdAt)}
      </Text>
    </View>
  );
}

function DateGroup({ label, colors }: { label: string; colors: ReturnType<typeof useColors> }) {
  return (
    <Text style={[styles.dateGroup, { color: colors.mutedForeground }]}>{label}</Text>
  );
}

function groupByDay(entries: CnAuditEntry[]): Array<{ type: 'header'; label: string } | { type: 'entry'; item: CnAuditEntry }> {
  const result: Array<{ type: 'header'; label: string } | { type: 'entry'; item: CnAuditEntry }> = [];
  let lastDay = '';
  for (const entry of entries) {
    const d = new Date(entry.createdAt);
    const dayLabel = isNaN(d.getTime())
      ? 'Unknown date'
      : d.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
    if (dayLabel !== lastDay) {
      result.push({ type: 'header', label: dayLabel });
      lastDay = dayLabel;
    }
    result.push({ type: 'entry', item: entry });
  }
  return result;
}

export default function AuditScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();

  const { data, isLoading, isError, refetch, isRefetching } = useQuery({
    queryKey: ['cn-audit'],
    queryFn: () => listAudit({ limit: 100 }),
    staleTime: 30_000,
  });

  const onRefresh = useCallback(() => { refetch(); }, [refetch]);

  const grouped = data ? groupByDay(data) : [];

  const topPad = Platform.OS === 'web' ? 67 : insets.top;
  const bottomPad = Platform.OS === 'web' ? 34 : insets.bottom;

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {/* Header */}
      <View style={[styles.header, { backgroundColor: colors.foreground, paddingTop: topPad + 16 }]}>
        <Text style={styles.headerTitle}>Audit Log</Text>
        <View style={[styles.headerTag, { backgroundColor: colors.primary }]}>
          <Feather name="lock" size={12} color="#fff" />
          <Text style={styles.headerTagText}>Immutable</Text>
        </View>
      </View>

      {isLoading && (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={[styles.stateText, { color: colors.mutedForeground }]}>Loading audit log…</Text>
        </View>
      )}

      {isError && (
        <View style={styles.center}>
          <Feather name="alert-circle" size={32} color={colors.mutedForeground} />
          <Text style={[styles.stateText, { color: colors.mutedForeground }]}>
            Could not load audit log
          </Text>
          <Pressable
            onPress={() => refetch()}
            style={[styles.retryBtn, { backgroundColor: colors.primary }]}
          >
            <Text style={styles.retryBtnText}>Retry</Text>
          </Pressable>
        </View>
      )}

      {!isLoading && !isError && (
        <FlatList
          data={grouped}
          keyExtractor={(item, i) =>
            item.type === 'header' ? `h-${item.label}-${i}` : `e-${item.item.id}`
          }
          renderItem={({ item }) =>
            item.type === 'header' ? (
              <DateGroup label={item.label} colors={colors} />
            ) : (
              <AuditRow item={item.item} colors={colors} />
            )
          }
          contentContainerStyle={[
            styles.list,
            { paddingBottom: bottomPad + 100 },
          ]}
          refreshControl={
            <RefreshControl
              refreshing={isRefetching}
              onRefresh={onRefresh}
              tintColor={colors.primary}
            />
          }
          scrollEnabled={grouped.length > 0}
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <Feather name="shield" size={44} color={colors.mutedForeground} />
              <Text style={[styles.emptyTitle, { color: colors.foreground }]}>No audit entries</Text>
              <Text style={[styles.emptyBody, { color: colors.mutedForeground }]}>
                Actions on cases and outputs will appear here
              </Text>
            </View>
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingBottom: 18,
  },
  headerTitle: {
    fontSize: 26,
    fontFamily: 'Inter_700Bold',
    color: '#FFFFFF',
    letterSpacing: -0.5,
  },
  headerTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 20,
  },
  headerTagText: {
    color: '#fff',
    fontSize: 11,
    fontFamily: 'Inter_600SemiBold',
  },
  list: { paddingTop: 12, paddingHorizontal: 16 },
  dateGroup: {
    fontSize: 11,
    fontFamily: 'Inter_600SemiBold',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
    marginTop: 16,
    marginBottom: 6,
    marginLeft: 2,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 10,
    borderWidth: 1,
    marginBottom: 6,
    padding: 12,
    gap: 12,
  },
  iconWrap: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  rowBody: { flex: 1 },
  rowLabel: { fontSize: 14, fontFamily: 'Inter_500Medium' },
  rowSub: { fontSize: 12, fontFamily: 'Inter_400Regular', marginTop: 2 },
  rowTime: { fontSize: 11, fontFamily: 'Inter_400Regular', flexShrink: 0 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  stateText: { fontSize: 14, fontFamily: 'Inter_400Regular' },
  retryBtn: { paddingHorizontal: 20, paddingVertical: 10, borderRadius: 8, marginTop: 4 },
  retryBtnText: { color: '#fff', fontSize: 14, fontFamily: 'Inter_600SemiBold' },
  emptyContainer: {
    alignItems: 'center',
    paddingTop: 60,
    paddingHorizontal: 40,
    gap: 8,
  },
  emptyTitle: { fontSize: 18, fontFamily: 'Inter_600SemiBold', marginTop: 12 },
  emptyBody: {
    fontSize: 14,
    fontFamily: 'Inter_400Regular',
    textAlign: 'center',
    lineHeight: 20,
  },
});
