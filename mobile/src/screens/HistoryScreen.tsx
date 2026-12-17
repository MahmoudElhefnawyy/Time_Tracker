import { Ionicons } from '@expo/vector-icons';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { SkeletonBox } from '../components/SkeletonBox';
import { useTheme } from '../contexts/ThemeContext';
import { api } from '../lib/api';
import {
  formatDateShort,
  formatMinutesAsHours,
  formatTimeShort,
  getIsoWeekLabel,
} from '../lib/format';
import type { EntryStatus, TimeEntry } from '../types/models';

export function HistoryScreen() {
  const { palette } = useTheme();
  const [entries, setEntries] = useState<TimeEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [groupMode, setGroupMode] = useState<'day' | 'week'>('day');

  const loadHistory = useCallback(async (nextPage = 1, mode: 'replace' | 'append' = 'replace') => {
    if (mode === 'replace') setLoading(true);
    else setLoadingMore(true);
    setError(null);

    try {
      const res = await api.getMyEntries(nextPage, 20);
      setPage(res.pagination.page);
      setTotalPages(res.pagination.totalPages);
      setEntries((prev) => (mode === 'append' ? [...prev, ...res.data] : res.data));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load history');
    } finally {
      setLoading(false);
      setRefreshing(false);
      setLoadingMore(false);
    }
  }, []);

  useEffect(() => {
    void loadHistory(1, 'replace');
  }, [loadHistory]);

  const weeklyGroups = useMemo(() => {
    const map = new Map<
      string,
      { label: string; workedMinutes: number; overtimeMinutes: number; entries: TimeEntry[] }
    >();
    for (const e of entries) {
      const label = getIsoWeekLabel(e.clock_in);
      const curr = map.get(label) ?? {
        label,
        workedMinutes: 0,
        overtimeMinutes: 0,
        entries: [],
      };
      curr.workedMinutes += e.worked_minutes;
      curr.overtimeMinutes += e.overtime_minutes;
      curr.entries.push(e);
      map.set(label, curr);
    }
    return Array.from(map.values());
  }, [entries]);

  const statusColors = (status: EntryStatus) => {
    if (status === 'approved') return { bg: palette.successSoft, text: palette.success };
    if (status === 'corrected') return { bg: palette.primarySoft, text: palette.primary };
    return { bg: palette.warningSoft, text: palette.warning };
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: palette.background }]} edges={['top']}>
      <View style={[styles.header, { borderBottomColor: palette.border }]}>
        <View>
          <Text style={[styles.title, { color: palette.text }]}>History</Text>
          <Text style={[styles.subtitle, { color: palette.textSecondary }]}>
            Logged hours, overtime &amp; approval status
          </Text>
        </View>

        <View
          style={[
            styles.segment,
            { backgroundColor: palette.cardAlt, borderColor: palette.border },
          ]}
        >
          <Pressable
            onPress={() => setGroupMode('day')}
            style={[styles.segBtn, groupMode === 'day' && { backgroundColor: palette.card }]}
          >
            <Text
              style={[
                styles.segText,
                { color: groupMode === 'day' ? palette.text : palette.textSecondary },
              ]}
            >
              Day
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setGroupMode('week')}
            style={[styles.segBtn, groupMode === 'week' && { backgroundColor: palette.card }]}
          >
            <Text
              style={[
                styles.segText,
                { color: groupMode === 'week' ? palette.text : palette.textSecondary },
              ]}
            >
              Week
            </Text>
          </Pressable>
        </View>
      </View>

      {loading ? (
        <View style={styles.listPad}>
          <SkeletonBox height={86} borderRadius={8} />
          <SkeletonBox height={86} borderRadius={8} />
          <SkeletonBox height={86} borderRadius={8} />
        </View>
      ) : error ? (
        <View style={styles.centerBox}>
          <Ionicons name="alert-circle-outline" size={28} color={palette.danger} />
          <Text style={[styles.emptyTitle, { color: palette.text }]}>Could not load history</Text>
          <Text style={[styles.emptySub, { color: palette.textSecondary }]}>{error}</Text>
          <Pressable
            onPress={() => loadHistory(1, 'replace')}
            style={[styles.retryBtn, { backgroundColor: palette.ink }]}
          >
            <Text style={[styles.retryText, { color: palette.inkText }]}>Retry</Text>
          </Pressable>
        </View>
      ) : groupMode === 'week' ? (
        <FlatList
          data={weeklyGroups}
          keyExtractor={(item) => item.label}
          contentContainerStyle={
            weeklyGroups.length === 0 ? styles.emptyContainer : styles.listPad
          }
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                void loadHistory(1, 'replace');
              }}
              tintColor={palette.primary}
            />
          }
          ListEmptyComponent={
            <View style={styles.centerBox}>
              <Ionicons name="document-text-outline" size={32} color={palette.textMuted} />
              <Text style={[styles.emptyTitle, { color: palette.text }]}>No past entries yet</Text>
              <Text style={[styles.emptySub, { color: palette.textSecondary }]}>
                Completed clock-ins appear here grouped by week.
              </Text>
            </View>
          }
          renderItem={({ item }) => (
            <View
              style={[
                styles.card,
                { backgroundColor: palette.card, borderColor: palette.border },
              ]}
            >
              <View style={styles.cardTop}>
                <Text style={[styles.dateText, { color: palette.text }]}>{item.label}</Text>
                <Text style={[styles.hoursText, { color: palette.primary }]}>
                  {formatMinutesAsHours(item.workedMinutes)}
                </Text>
              </View>
              <Text style={[styles.subInfo, { color: palette.textSecondary }]}>
                {item.entries.length} entries · Overtime:{' '}
                {formatMinutesAsHours(item.overtimeMinutes)}
              </Text>
            </View>
          )}
        />
      ) : (
        <FlatList
          data={entries}
          keyExtractor={(item) => item.id}
          contentContainerStyle={entries.length === 0 ? styles.emptyContainer : styles.listPad}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                void loadHistory(1, 'replace');
              }}
              tintColor={palette.primary}
            />
          }
          ListEmptyComponent={
            <View style={styles.centerBox}>
              <Ionicons name="time-outline" size={32} color={palette.textMuted} />
              <Text style={[styles.emptyTitle, { color: palette.text }]}>No time entries yet</Text>
              <Text style={[styles.emptySub, { color: palette.textSecondary }]}>
                Clock in on the Clock tab to start tracking your hours.
              </Text>
            </View>
          }
          ListFooterComponent={
            page < totalPages ? (
              <Pressable
                onPress={() => loadHistory(page + 1, 'append')}
                disabled={loadingMore}
                style={[
                  styles.loadMoreBtn,
                  { borderColor: palette.border, backgroundColor: palette.card },
                ]}
              >
                <Text style={[styles.loadMoreText, { color: palette.primary }]}>
                  {loadingMore ? 'Loading...' : 'Load Older Entries'}
                </Text>
              </Pressable>
            ) : null
          }
          renderItem={({ item }) => {
            const pill = statusColors(item.status);
            return (
              <View
                style={[
                  styles.card,
                  { backgroundColor: palette.card, borderColor: palette.border },
                ]}
              >
                <View style={styles.cardTop}>
                  <Text style={[styles.dateText, { color: palette.text }]}>
                    {formatDateShort(item.clock_in)}
                  </Text>
                  <View
                    style={[
                      styles.badge,
                      { backgroundColor: pill.bg, borderColor: palette.border },
                    ]}
                  >
                    <View style={[styles.dot, { backgroundColor: pill.text }]} />
                    <Text style={[styles.badgeText, { color: pill.text }]}>{item.status}</Text>
                  </View>
                </View>

                <View style={styles.metricsRow}>
                  <Text style={[styles.timeRange, { color: palette.textSecondary }]}>
                    {formatTimeShort(item.clock_in)} –{' '}
                    {item.clock_out ? formatTimeShort(item.clock_out) : 'Active'}
                  </Text>
                  <Text style={[styles.hoursText, { color: palette.text }]}>
                    {formatMinutesAsHours(item.worked_minutes)}
                  </Text>
                </View>

                <View style={styles.tagsRow}>
                  <Text style={[styles.subInfo, { color: palette.textMuted }]}>
                    Break: {item.break_minutes}m
                  </Text>
                  {item.overtime_minutes > 0 && (
                    <Text style={[styles.tagText, { color: palette.warning }]}>
                      +{formatMinutesAsHours(item.overtime_minutes)} OT
                    </Text>
                  )}
                  {!item.break_rule_met && (
                    <Text style={[styles.tagText, { color: palette.danger }]}>Short break</Text>
                  )}
                </View>

                {item.correction_note && (
                  <Text style={[styles.noteText, { color: palette.primary }]}>
                    Note: {item.correction_note}
                  </Text>
                )}
              </View>
            );
          }}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 12,
    borderBottomWidth: 1,
  },
  title: { fontSize: 18, fontWeight: '600', letterSpacing: -0.2 },
  subtitle: { fontSize: 12, marginTop: 2 },
  segment: {
    flexDirection: 'row',
    borderRadius: 6,
    borderWidth: 1,
    padding: 2,
  },
  segBtn: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 4 },
  segText: { fontSize: 12, fontWeight: '600' },
  listPad: { padding: 16, gap: 10 },
  emptyContainer: { flexGrow: 1, justifyContent: 'center', padding: 24 },
  card: {
    borderRadius: 8,
    borderWidth: 1,
    padding: 14,
    gap: 6,
  },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  dateText: { fontSize: 14, fontWeight: '600', fontVariant: ['tabular-nums'] },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
  },
  dot: { width: 5, height: 5, borderRadius: 2.5 },
  badgeText: { fontSize: 11, fontWeight: '600', textTransform: 'capitalize' },
  metricsRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  timeRange: { fontSize: 12, fontWeight: '500', fontVariant: ['tabular-nums'] },
  hoursText: { fontSize: 14, fontWeight: '700', fontVariant: ['tabular-nums'] },
  tagsRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  subInfo: { fontSize: 12, fontWeight: '500', fontVariant: ['tabular-nums'] },
  tagText: { fontSize: 11, fontWeight: '600', fontVariant: ['tabular-nums'] },
  noteText: { fontSize: 12, fontWeight: '500', marginTop: 2 },
  loadMoreBtn: {
    borderWidth: 1,
    borderRadius: 6,
    paddingVertical: 10,
    alignItems: 'center',
    marginTop: 4,
  },
  loadMoreText: { fontSize: 12, fontWeight: '600' },
  centerBox: { alignItems: 'center', justifyContent: 'center', padding: 24, gap: 6 },
  emptyTitle: { fontSize: 15, fontWeight: '600', marginTop: 4 },
  emptySub: { fontSize: 12, textAlign: 'center', lineHeight: 17 },
  retryBtn: { marginTop: 8, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 6 },
  retryText: { fontSize: 12, fontWeight: '600' },
});
