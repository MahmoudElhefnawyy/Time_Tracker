import { Ionicons } from '@expo/vector-icons';
import React, { useCallback, useEffect, useState } from 'react';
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
import { formatDateShort, formatTimeShort } from '../lib/format';
import type { Shift } from '../types/models';

export function ShiftsScreen() {
  const { palette } = useTheme();
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadShifts = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);

    try {
      const todayStart = new Date();
      todayStart.setHours(0, 0, 0, 0);
      const res = await api.getMyShifts(todayStart.toISOString());
      setShifts(res.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load shifts');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadShifts(false);
  }, [loadShifts]);

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: palette.background }]} edges={['top']}>
      <View style={[styles.header, { borderBottomColor: palette.border }]}>
        <Text style={[styles.title, { color: palette.text }]}>Upcoming Shifts</Text>
        <Text style={[styles.subtitle, { color: palette.textSecondary }]}>
          Planned shift windows &amp; assigned locations
        </Text>
      </View>

      {loading ? (
        <View style={styles.listPad}>
          <SkeletonBox height={80} borderRadius={8} />
          <SkeletonBox height={80} borderRadius={8} />
          <SkeletonBox height={80} borderRadius={8} />
        </View>
      ) : error ? (
        <View style={styles.centerBox}>
          <Ionicons name="alert-circle-outline" size={28} color={palette.danger} />
          <Text style={[styles.emptyTitle, { color: palette.text }]}>Could not load shifts</Text>
          <Text style={[styles.emptySub, { color: palette.textSecondary }]}>{error}</Text>
          <Pressable
            onPress={() => loadShifts(false)}
            style={[styles.retryBtn, { backgroundColor: palette.ink }]}
          >
            <Text style={[styles.retryText, { color: palette.inkText }]}>Retry</Text>
          </Pressable>
        </View>
      ) : (
        <FlatList
          data={shifts}
          keyExtractor={(item) => item.id}
          contentContainerStyle={shifts.length === 0 ? styles.emptyContainer : styles.listPad}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => loadShifts(true)}
              tintColor={palette.primary}
            />
          }
          ListEmptyComponent={
            <View style={styles.centerBox}>
              <Ionicons name="calendar-clear-outline" size={32} color={palette.textMuted} />
              <Text style={[styles.emptyTitle, { color: palette.text }]}>
                No upcoming shifts
              </Text>
              <Text style={[styles.emptySub, { color: palette.textSecondary }]}>
                Your manager hasn&apos;t scheduled upcoming shifts yet. Pull down to refresh.
              </Text>
            </View>
          }
          renderItem={({ item }) => {
            const cancelled = item.status === 'cancelled';
            return (
              <View
                style={[
                  styles.card,
                  {
                    backgroundColor: palette.card,
                    borderColor: palette.border,
                    opacity: cancelled ? 0.65 : 1,
                  },
                ]}
              >
                <View style={styles.cardTop}>
                  <Text style={[styles.dateText, { color: palette.text }]}>
                    {formatDateShort(item.planned_start)}
                  </Text>
                  <View
                    style={[
                      styles.badge,
                      {
                        borderColor: palette.border,
                        backgroundColor: cancelled ? palette.dangerSoft : palette.primarySoft,
                      },
                    ]}
                  >
                    <View
                      style={[
                        styles.dot,
                        { backgroundColor: cancelled ? palette.danger : palette.primary },
                      ]}
                    />
                    <Text
                      style={[
                        styles.badgeText,
                        { color: cancelled ? palette.danger : palette.primary },
                      ]}
                    >
                      {cancelled ? 'Cancelled' : 'Scheduled'}
                    </Text>
                  </View>
                </View>

                <View style={styles.metaRow}>
                  <Text style={[styles.timeText, { color: palette.text }]}>
                    {formatTimeShort(item.planned_start)} – {formatTimeShort(item.planned_end)}
                  </Text>
                  <Text style={[styles.sep, { color: palette.textMuted }]}>·</Text>
                  <Ionicons name="location-outline" size={14} color={palette.textSecondary} />
                  <Text style={[styles.locationText, { color: palette.textSecondary }]}>
                    {item.location}
                  </Text>
                </View>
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
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 12,
    borderBottomWidth: 1,
  },
  title: { fontSize: 18, fontWeight: '600', letterSpacing: -0.2 },
  subtitle: { fontSize: 12, marginTop: 2 },
  listPad: { padding: 16, gap: 10 },
  emptyContainer: { flexGrow: 1, justifyContent: 'center', padding: 24 },
  card: {
    borderRadius: 8,
    borderWidth: 1,
    padding: 14,
    gap: 8,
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
  badgeText: { fontSize: 11, fontWeight: '600' },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  timeText: { fontSize: 13, fontWeight: '500', fontVariant: ['tabular-nums'] },
  sep: { fontSize: 13 },
  locationText: { fontSize: 12, fontWeight: '500' },
  centerBox: { alignItems: 'center', justifyContent: 'center', padding: 24, gap: 6 },
  emptyTitle: { fontSize: 15, fontWeight: '600', marginTop: 4 },
  emptySub: { fontSize: 12, textAlign: 'center', lineHeight: 17 },
  retryBtn: { marginTop: 8, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 6 },
  retryText: { fontSize: 12, fontWeight: '600' },
});
