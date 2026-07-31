import React, { useCallback } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  RefreshControl,
  Pressable,
  ActivityIndicator,
  Platform,
} from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useColors } from '@/hooks/useColors';
import { getDashboard, type CnCase, type CnOutput } from '@/lib/api';

const OUTPUT_TYPE_LABELS: Record<string, string> = {
  clinical_note: 'SOAP Note',
  prior_auth: 'Prior Auth',
  appeal: 'Appeal',
  summary: 'Summary',
};

function formatDate(iso: string): string {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '—';
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function UsageBar({ percent, colors }: { percent: number; colors: ReturnType<typeof useColors> }) {
  const clamped = Math.min(100, Math.max(0, percent));
  const barColor =
    clamped >= 90 ? colors.destructive : clamped >= 70 ? colors.warning : colors.primary;
  return (
    <View style={[styles.usageTrack, { backgroundColor: colors.muted, borderRadius: 4 }]}>
      <View
        style={[
          styles.usageFill,
          { width: `${clamped}%` as `${number}%`, backgroundColor: barColor, borderRadius: 4 },
        ]}
      />
    </View>
  );
}

function StatCard({
  label,
  value,
  icon,
  accent,
  colors,
}: {
  label: string;
  value: string | number;
  icon: string;
  accent?: boolean;
  colors: ReturnType<typeof useColors>;
}) {
  return (
    <View
      style={[
        styles.statCard,
        {
          backgroundColor: accent ? colors.primary : colors.card,
          borderColor: colors.border,
        },
      ]}
    >
      <Feather
        name={icon as 'folder'}
        size={18}
        color={accent ? 'rgba(255,255,255,0.8)' : colors.primary}
        style={styles.statIcon}
      />
      <Text
        style={[styles.statValue, { color: accent ? '#fff' : colors.foreground }]}
      >
        {value}
      </Text>
      <Text
        style={[styles.statLabel, { color: accent ? 'rgba(255,255,255,0.75)' : colors.mutedForeground }]}
      >
        {label}
      </Text>
    </View>
  );
}

function CaseRow({ item, colors, onPress }: { item: CnCase; colors: ReturnType<typeof useColors>; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.recentRow,
        { backgroundColor: colors.card, borderColor: colors.border, opacity: pressed ? 0.75 : 1 },
      ]}
    >
      <View style={[styles.recentRowAccent, { backgroundColor: colors.primary }]} />
      <View style={styles.recentRowBody}>
        <Text style={[styles.recentRowTitle, { color: colors.foreground }]} numberOfLines={1}>
          {item.name}
        </Text>
        <Text style={[styles.recentRowSub, { color: colors.mutedForeground }]}>
          {item.outputCount} output{item.outputCount !== 1 ? 's' : ''}
          {item.pendingApprovals > 0 ? `  •  ${item.pendingApprovals} pending` : ''}
        </Text>
      </View>
      <Text style={[styles.recentRowDate, { color: colors.mutedForeground }]}>
        {formatDate(item.updatedAt)}
      </Text>
      <Feather name="chevron-right" size={16} color={colors.mutedForeground} />
    </Pressable>
  );
}

function OutputRow({ item, colors }: { item: CnOutput; colors: ReturnType<typeof useColors> }) {
  const isDraft = item.status === 'draft';
  return (
    <View
      style={[styles.recentRow, { backgroundColor: colors.card, borderColor: colors.border }]}
    >
      <View
        style={[
          styles.recentRowAccent,
          { backgroundColor: isDraft ? colors.mutedForeground : colors.success },
        ]}
      />
      <View style={styles.recentRowBody}>
        <Text style={[styles.recentRowTitle, { color: colors.foreground }]} numberOfLines={1}>
          {OUTPUT_TYPE_LABELS[item.type] ?? item.type}
        </Text>
        <Text style={[styles.recentRowSub, { color: colors.mutedForeground }]} numberOfLines={1}>
          {item.content.slice(0, 60)}…
        </Text>
      </View>
      <View
        style={[
          styles.statusChip,
          { backgroundColor: isDraft ? colors.draftLight : colors.successLight },
        ]}
      >
        <Text style={[styles.statusChipText, { color: isDraft ? colors.draft : colors.success }]}>
          {item.status}
        </Text>
      </View>
    </View>
  );
}

export default function DashboardScreen() {
  const colors = useColors();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const { data, isLoading, isError, refetch, isRefetching } = useQuery({
    queryKey: ['cn-dashboard'],
    queryFn: getDashboard,
    staleTime: 30_000,
  });

  const onRefresh = useCallback(() => { refetch(); }, [refetch]);

  const topPad = Platform.OS === 'web' ? 67 : insets.top;

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 100 }]}
      refreshControl={
        <RefreshControl
          refreshing={isRefetching}
          onRefresh={onRefresh}
          tintColor={colors.primary}
        />
      }
      showsVerticalScrollIndicator={false}
    >
      {/* Header */}
      <View style={[styles.header, { backgroundColor: colors.foreground, paddingTop: topPad + 16 }]}>
        <View>
          <Text style={styles.headerEyebrow}>SAMPLE DATA ONLY</Text>
          <Text style={styles.headerTitle}>ClaraNotes</Text>
          <Text style={styles.headerSub}>Clinical Documentation AI</Text>
        </View>
        <View style={[styles.headerBadge, { backgroundColor: colors.primary }]}>
          <Feather name="activity" size={20} color="#fff" />
        </View>
      </View>

      {isLoading && (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={[styles.loadingText, { color: colors.mutedForeground }]}>
            Loading dashboard…
          </Text>
        </View>
      )}

      {isError && (
        <View style={styles.center}>
          <Feather name="wifi-off" size={32} color={colors.mutedForeground} />
          <Text style={[styles.errorText, { color: colors.mutedForeground }]}>
            Could not load dashboard
          </Text>
          <Pressable
            onPress={() => refetch()}
            style={[styles.retryBtn, { backgroundColor: colors.primary }]}
          >
            <Text style={styles.retryBtnText}>Retry</Text>
          </Pressable>
        </View>
      )}

      {data && (
        <>
          {/* Stats */}
          <View style={styles.statsGrid}>
            <StatCard label="Cases" value={data.totalCases} icon="folder" colors={colors} />
            <StatCard
              label="Pending"
              value={data.pendingApprovals}
              icon="clock"
              accent={data.pendingApprovals > 0}
              colors={colors}
            />
            <StatCard
              label="Approved"
              value={data.approvedThisMonth}
              icon="check-circle"
              colors={colors}
            />
            <StatCard label="Outputs" value={data.totalOutputs} icon="file-text" colors={colors} />
          </View>

          {/* Usage */}
          <View style={[styles.section, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={styles.sectionHeader}>
              <Text style={[styles.sectionTitle, { color: colors.foreground }]}>Monthly Usage</Text>
              <Text style={[styles.sectionMeta, { color: colors.mutedForeground }]}>
                {data.tier === 'pro' ? 'Pro' : 'Free'} · {data.requestsUsed}/{data.requestsCap}
              </Text>
            </View>
            <UsageBar percent={data.usagePercent} colors={colors} />
            <Text style={[styles.usagePct, { color: colors.mutedForeground }]}>
              {Math.round(data.usagePercent)}% used
            </Text>
          </View>

          {/* Recent Cases */}
          {data.recentCases.length > 0 && (
            <View style={styles.listSection}>
              <View style={styles.listSectionHeader}>
                <Text style={[styles.listSectionTitle, { color: colors.foreground }]}>
                  Recent Cases
                </Text>
                <Pressable onPress={() => router.push('/(tabs)/cases')}>
                  <Text style={[styles.seeAll, { color: colors.primary }]}>See all</Text>
                </Pressable>
              </View>
              {data.recentCases.map((c) => (
                <CaseRow
                  key={c.id}
                  item={c}
                  colors={colors}
                  onPress={() => router.push(`/case/${c.id}`)}
                />
              ))}
            </View>
          )}

          {/* Recent Outputs */}
          {data.recentOutputs.length > 0 && (
            <View style={styles.listSection}>
              <Text style={[styles.listSectionTitle, { color: colors.foreground }]}>
                Recent Outputs
              </Text>
              {data.recentOutputs.map((o) => (
                <OutputRow key={o.id} item={o} colors={colors} />
              ))}
            </View>
          )}

          {data.recentCases.length === 0 && data.recentOutputs.length === 0 && (
            <View style={styles.emptyContainer}>
              <Feather name="folder-plus" size={40} color={colors.mutedForeground} />
              <Text style={[styles.emptyTitle, { color: colors.foreground }]}>No cases yet</Text>
              <Text style={[styles.emptyBody, { color: colors.mutedForeground }]}>
                Create your first case from the Cases tab
              </Text>
              <Pressable
                onPress={() => router.push('/(tabs)/cases')}
                style={[styles.emptyBtn, { backgroundColor: colors.primary }]}
              >
                <Text style={styles.emptyBtnText}>Go to Cases</Text>
              </Pressable>
            </View>
          )}
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { paddingBottom: 120 },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    paddingHorizontal: 20,
    paddingBottom: 20,
  },
  headerEyebrow: {
    fontSize: 9,
    fontFamily: 'Inter_600SemiBold',
    letterSpacing: 1.5,
    color: '#1A8C7F',
    marginBottom: 4,
  },
  headerTitle: {
    fontSize: 26,
    fontFamily: 'Inter_700Bold',
    color: '#FFFFFF',
    letterSpacing: -0.5,
  },
  headerSub: {
    fontSize: 13,
    fontFamily: 'Inter_400Regular',
    color: 'rgba(255,255,255,0.55)',
    marginTop: 2,
  },
  headerBadge: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: 16,
    paddingTop: 20,
    gap: 10,
  },
  statCard: {
    flex: 1,
    minWidth: '44%',
    borderRadius: 12,
    borderWidth: 1,
    padding: 14,
    alignItems: 'flex-start',
  },
  statIcon: { marginBottom: 8 },
  statValue: {
    fontSize: 26,
    fontFamily: 'Inter_700Bold',
    letterSpacing: -0.5,
  },
  statLabel: {
    fontSize: 12,
    fontFamily: 'Inter_500Medium',
    marginTop: 2,
  },
  section: {
    marginHorizontal: 16,
    marginTop: 16,
    borderRadius: 12,
    borderWidth: 1,
    padding: 16,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  sectionTitle: {
    fontSize: 15,
    fontFamily: 'Inter_600SemiBold',
  },
  sectionMeta: {
    fontSize: 12,
    fontFamily: 'Inter_400Regular',
  },
  usageTrack: { height: 6, width: '100%', overflow: 'hidden' },
  usageFill: { height: 6 },
  usagePct: {
    fontSize: 11,
    fontFamily: 'Inter_400Regular',
    marginTop: 6,
  },
  listSection: {
    paddingHorizontal: 16,
    marginTop: 20,
  },
  listSectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  listSectionTitle: {
    fontSize: 15,
    fontFamily: 'Inter_600SemiBold',
    marginBottom: 10,
  },
  seeAll: {
    fontSize: 13,
    fontFamily: 'Inter_500Medium',
  },
  recentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 10,
    borderWidth: 1,
    marginBottom: 8,
    overflow: 'hidden',
  },
  recentRowAccent: { width: 4, alignSelf: 'stretch' },
  recentRowBody: { flex: 1, paddingVertical: 12, paddingHorizontal: 12 },
  recentRowTitle: {
    fontSize: 14,
    fontFamily: 'Inter_600SemiBold',
  },
  recentRowSub: {
    fontSize: 12,
    fontFamily: 'Inter_400Regular',
    marginTop: 2,
  },
  recentRowDate: {
    fontSize: 11,
    fontFamily: 'Inter_400Regular',
    marginRight: 6,
  },
  statusChip: {
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
    marginRight: 12,
  },
  statusChipText: { fontSize: 11, fontFamily: 'Inter_600SemiBold' },
  center: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 60,
    gap: 12,
  },
  loadingText: { fontSize: 14, fontFamily: 'Inter_400Regular' },
  errorText: { fontSize: 14, fontFamily: 'Inter_400Regular', textAlign: 'center' },
  retryBtn: {
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 8,
    marginTop: 4,
  },
  retryBtnText: {
    color: '#fff',
    fontSize: 14,
    fontFamily: 'Inter_600SemiBold',
  },
  emptyContainer: {
    alignItems: 'center',
    paddingTop: 40,
    paddingHorizontal: 32,
    gap: 8,
  },
  emptyTitle: {
    fontSize: 18,
    fontFamily: 'Inter_600SemiBold',
    marginTop: 8,
  },
  emptyBody: {
    fontSize: 14,
    fontFamily: 'Inter_400Regular',
    textAlign: 'center',
    lineHeight: 20,
  },
  emptyBtn: {
    marginTop: 12,
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 10,
  },
  emptyBtnText: {
    color: '#fff',
    fontSize: 14,
    fontFamily: 'Inter_600SemiBold',
  },
});
