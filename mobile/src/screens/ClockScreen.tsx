import { Ionicons } from '@expo/vector-icons';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { SkeletonBox } from '../components/SkeletonBox';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { showAlert } from '../lib/alert';
import { api } from '../lib/api';
import { formatMinutesAsHours, formatTimeShort, formatTimerSeconds } from '../lib/format';
import { scheduleBreakReminder } from '../lib/notifications';
import type { BreakRule, Shift, TimeEntry } from '../types/models';

export function ClockScreen() {
  const { user } = useAuth();
  const { palette } = useTheme();

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [actionLoading, setActionLoading] = useState(false);

  const [activeEntry, setActiveEntry] = useState<TimeEntry | null>(null);
  const [todayEntry, setTodayEntry] = useState<TimeEntry | null>(null);
  const [todayShift, setTodayShift] = useState<Shift | null>(null);
  const [breakRules, setBreakRules] = useState<BreakRule[]>([]);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const loadData = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);

    try {
      const todayStart = new Date();
      todayStart.setHours(0, 0, 0, 0);
      const todayEnd = new Date(todayStart.getTime() + 86400000);

      const [entriesResp, shiftsResp, rulesResp] = await Promise.all([
        api.getMyEntries(1, 10),
        api.getMyShifts(todayStart.toISOString(), todayEnd.toISOString()),
        api.getBreakRules(),
      ]);

      const open = entriesResp.data.find((e) => e.clock_out === null) ?? null;
      const todayKey = new Date().toISOString().slice(0, 10);
      const latestToday =
        open ??
        entriesResp.data.find((e) => e.clock_in.slice(0, 10) === todayKey) ??
        null;

      setActiveEntry(open);
      setTodayEntry(latestToday);
      setTodayShift(shiftsResp.data.find((s) => s.status === 'scheduled') ?? null);
      setBreakRules(rulesResp.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load clock data');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadData(false);
  }, [loadData]);

  const openBreak = (activeEntry?.breaks ?? []).find((b) => b.end_at === null) ?? null;

  const elapsedWorkSeconds = activeEntry
    ? Math.max(0, Math.floor((nowMs - new Date(activeEntry.clock_in).getTime()) / 1000))
    : 0;

  const completedBreakSeconds = (activeEntry?.breaks ?? [])
    .filter((b) => b.end_at !== null)
    .reduce((sum, b) => {
      return (
        sum +
        Math.max(
          0,
          Math.floor((new Date(b.end_at!).getTime() - new Date(b.start_at).getTime()) / 1000)
        )
      );
    }, 0);

  const openBreakSeconds = openBreak
    ? Math.max(0, Math.floor((nowMs - new Date(openBreak.start_at).getTime()) / 1000))
    : 0;

  const totalBreakMinutes = Math.floor((completedBreakSeconds + openBreakSeconds) / 60);
  const netWorkMinutes = Math.max(
    0,
    Math.floor((elapsedWorkSeconds - (completedBreakSeconds + openBreakSeconds)) / 60)
  );

  const primaryRule = breakRules[0] ?? {
    id: 'default',
    min_work_minutes: 360,
    required_break_minutes: 30,
    description: '30 min required after 6 h',
    is_active: true,
  };

  const showLiveBreakWarning =
    activeEntry !== null &&
    netWorkMinutes >= primaryRule.min_work_minutes &&
    totalBreakMinutes < primaryRule.required_break_minutes;

  const handleClockIn = async () => {
    setActionLoading(true);
    try {
      await api.clockIn(todayShift?.id);
      await scheduleBreakReminder(primaryRule.min_work_minutes).catch(() => {});
      await loadData(true);
    } catch (err) {
      showAlert('Clock In Failed', err instanceof Error ? err.message : 'Please try again');
    } finally {
      setActionLoading(false);
    }
  };

  const handleClockOut = async () => {
    setActionLoading(true);
    try {
      const res = await api.clockOut();
      if (!res.break_evaluation.met && res.break_evaluation.warning) {
        showAlert('Break Rule Warning', res.break_evaluation.warning);
      }
      await loadData(true);
    } catch (err) {
      showAlert('Clock Out Failed', err instanceof Error ? err.message : 'Please try again');
    } finally {
      setActionLoading(false);
    }
  };

  const handleToggleBreak = async () => {
    if (!activeEntry) return;
    setActionLoading(true);
    try {
      if (openBreak) {
        await api.endBreak(openBreak.id);
      } else {
        await api.startBreak(activeEntry.id);
      }
      await loadData(true);
    } catch (err) {
      showAlert('Break Action Failed', err instanceof Error ? err.message : 'Please try again');
    } finally {
      setActionLoading(false);
    }
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: palette.background }]} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => loadData(true)}
            tintColor={palette.primary}
          />
        }
      >
        {/* Compact Header */}
        <View style={styles.headerRow}>
          <View>
            <Text style={[styles.userName, { color: palette.text }]}>
              {user?.name ?? 'Team Member'}
            </Text>
            <Text style={[styles.greeting, { color: palette.textSecondary }]}>
              Time Clock · Pull down to sync
            </Text>
          </View>
          <View
            style={[
              styles.statusPill,
              {
                borderColor: palette.border,
                backgroundColor: activeEntry
                  ? openBreak
                    ? palette.warningSoft
                    : palette.successSoft
                  : palette.card,
              },
            ]}
          >
            <View
              style={[
                styles.dot,
                {
                  backgroundColor: activeEntry
                    ? openBreak
                      ? palette.warning
                      : palette.success
                    : palette.textMuted,
                },
              ]}
            />
            <Text
              style={[
                styles.statusPillText,
                {
                  color: activeEntry
                    ? openBreak
                      ? palette.warning
                      : palette.success
                    : palette.textSecondary,
                },
              ]}
            >
              {activeEntry ? (openBreak ? 'On Break' : 'Clocked In') : 'Off Duty'}
            </Text>
          </View>
        </View>

        {loading ? (
          <View style={styles.skeletonStack}>
            <SkeletonBox height={190} borderRadius={8} />
            <SkeletonBox height={88} borderRadius={8} />
            <SkeletonBox height={76} borderRadius={8} />
          </View>
        ) : error ? (
          <View
            style={[
              styles.errorCard,
              { backgroundColor: palette.card, borderColor: palette.border },
            ]}
          >
            <Ionicons name="cloud-offline-outline" size={26} color={palette.danger} />
            <Text style={[styles.errorTitle, { color: palette.text }]}>Connection Issue</Text>
            <Text style={[styles.errorSub, { color: palette.textSecondary }]}>{error}</Text>
            <Pressable
              onPress={() => loadData(false)}
              style={[styles.retryBtn, { backgroundColor: palette.ink }]}
            >
              <Text style={[styles.retryBtnText, { color: palette.inkText }]}>Retry</Text>
            </Pressable>
          </View>
        ) : (
          <>
            {/* Live Clock Panel */}
            <View
              style={[
                styles.clockCard,
                { backgroundColor: palette.card, borderColor: palette.border },
              ]}
            >
              <Text style={[styles.timerLabel, { color: palette.textMuted }]}>
                {activeEntry ? 'ELAPSED SHIFT TIME' : 'SHIFT TIMER'}
              </Text>
              <Text style={[styles.timerValue, { color: palette.text }]}>
                {activeEntry ? formatTimerSeconds(elapsedWorkSeconds) : '00:00:00'}
              </Text>

              {openBreak && (
                <View
                  style={[
                    styles.breakTimerPill,
                    { backgroundColor: palette.warningSoft, borderColor: palette.warning },
                  ]}
                >
                  <View style={[styles.dot, { backgroundColor: palette.warning }]} />
                  <Text style={[styles.breakTimerText, { color: palette.warning }]}>
                    Break running: {formatTimerSeconds(openBreakSeconds)}
                  </Text>
                </View>
              )}

              <Pressable
                onPress={activeEntry ? handleClockOut : handleClockIn}
                disabled={actionLoading}
                style={({ pressed }) => [
                  styles.mainClockBtn,
                  {
                    backgroundColor: activeEntry ? palette.danger : palette.primary,
                    opacity: actionLoading || pressed ? 0.88 : 1,
                  },
                ]}
              >
                {actionLoading ? (
                  <ActivityIndicator color="#FFFFFF" size="small" />
                ) : (
                  <>
                    <Ionicons
                      name={activeEntry ? 'stop-circle-outline' : 'play-circle-outline'}
                      size={20}
                      color="#FFFFFF"
                    />
                    <Text style={styles.mainClockBtnText}>
                      {activeEntry ? 'Clock Out' : 'Clock In'}
                    </Text>
                  </>
                )}
              </Pressable>

              {activeEntry && (
                <Pressable
                  onPress={handleToggleBreak}
                  disabled={actionLoading}
                  style={({ pressed }) => [
                    styles.breakBtn,
                    {
                      backgroundColor: openBreak ? palette.warningSoft : palette.background,
                      borderColor: openBreak ? palette.warning : palette.border,
                      opacity: pressed ? 0.85 : 1,
                    },
                  ]}
                >
                  <Ionicons
                    name={openBreak ? 'play-outline' : 'cafe-outline'}
                    size={16}
                    color={openBreak ? palette.warning : palette.text}
                  />
                  <Text
                    style={[
                      styles.breakBtnText,
                      { color: openBreak ? palette.warning : palette.text },
                    ]}
                  >
                    {openBreak ? 'End Break' : 'Start Break'}
                  </Text>
                </Pressable>
              )}
            </View>

            {/* Break rule warning banner */}
            {(showLiveBreakWarning ||
              (todayEntry && !todayEntry.break_rule_met && todayEntry.break_warning)) && (
              <View
                style={[
                  styles.warningBanner,
                  { backgroundColor: palette.warningSoft, borderColor: palette.warning },
                ]}
              >
                <Ionicons name="warning-outline" size={18} color={palette.warning} />
                <Text style={[styles.warningText, { color: palette.warning }]}>
                  {showLiveBreakWarning
                    ? `Break policy warning: ${primaryRule.required_break_minutes} min break required after ${(primaryRule.min_work_minutes / 60).toFixed(0)}h (${totalBreakMinutes} min taken).`
                    : todayEntry?.break_warning}
                </Text>
              </View>
            )}

            {/* Joined Planned vs. Actual Metric Strip */}
            <View
              style={[
                styles.compareStrip,
                { backgroundColor: palette.card, borderColor: palette.border },
              ]}
            >
              <View style={styles.compareCell}>
                <Text style={[styles.compareLabel, { color: palette.textMuted }]}>
                  PLANNED TODAY
                </Text>
                {todayShift ? (
                  <>
                    <Text style={[styles.compareMain, { color: palette.text }]}>
                      {formatTimeShort(todayShift.planned_start)} –{' '}
                      {formatTimeShort(todayShift.planned_end)}
                    </Text>
                    <Text style={[styles.compareSub, { color: palette.textSecondary }]}>
                      {todayShift.location}
                    </Text>
                  </>
                ) : (
                  <>
                    <Text style={[styles.compareMain, { color: palette.textMuted }]}>
                      No shift
                    </Text>
                    <Text style={[styles.compareSub, { color: palette.textMuted }]}>
                      Unscheduled
                    </Text>
                  </>
                )}
              </View>

              <View style={[styles.verticalDivider, { backgroundColor: palette.border }]} />

              <View style={styles.compareCell}>
                <Text style={[styles.compareLabel, { color: palette.textMuted }]}>
                  ACTUAL TODAY
                </Text>
                {todayEntry ? (
                  <>
                    <Text style={[styles.compareMain, { color: palette.text }]}>
                      {formatTimeShort(todayEntry.clock_in)} –{' '}
                      {todayEntry.clock_out ? formatTimeShort(todayEntry.clock_out) : 'Now'}
                    </Text>
                    <Text style={[styles.compareSub, { color: palette.textSecondary }]}>
                      {activeEntry
                        ? `Net ${formatMinutesAsHours(netWorkMinutes)} · Brk ${totalBreakMinutes}m`
                        : `Worked ${formatMinutesAsHours(todayEntry.worked_minutes)}`}
                    </Text>
                  </>
                ) : (
                  <>
                    <Text style={[styles.compareMain, { color: palette.textMuted }]}>
                      Not started
                    </Text>
                    <Text style={[styles.compareSub, { color: palette.textMuted }]}>
                      Tap Clock In
                    </Text>
                  </>
                )}
              </View>
            </View>

            {/* Break Policy Card */}
            <View
              style={[
                styles.rulesCard,
                { backgroundColor: palette.card, borderColor: palette.border },
              ]}
            >
              <View style={styles.rulesTop}>
                <Text style={[styles.rulesTitle, { color: palette.text }]}>Break Policy</Text>
                <Text style={[styles.rulesMeta, { color: palette.textSecondary }]}>
                  {totalBreakMinutes}m taken today
                </Text>
              </View>
              <Text style={[styles.rulesBody, { color: palette.textSecondary }]}>
                {primaryRule.description ??
                  `${primaryRule.required_break_minutes} min break required after ${(primaryRule.min_work_minutes / 60).toFixed(0)} hours of work.`}
              </Text>
            </View>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scroll: { padding: 16, gap: 12, paddingBottom: 28 },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 2,
  },
  userName: { fontSize: 18, fontWeight: '600', letterSpacing: -0.2 },
  greeting: { fontSize: 12, marginTop: 1 },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6,
    borderWidth: 1,
  },
  dot: { width: 6, height: 6, borderRadius: 3 },
  statusPillText: { fontSize: 11, fontWeight: '600' },
  skeletonStack: { gap: 12 },
  clockCard: {
    borderRadius: 8,
    borderWidth: 1,
    padding: 18,
    alignItems: 'center',
    gap: 10,
  },
  timerLabel: { fontSize: 11, fontWeight: '600', letterSpacing: 0.6 },
  timerValue: {
    fontSize: 38,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    letterSpacing: 0.5,
  },
  breakTimerPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
  },
  breakTimerText: { fontSize: 12, fontWeight: '600', fontVariant: ['tabular-nums'] },
  mainClockBtn: {
    width: '100%',
    height: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: 6,
    marginTop: 4,
  },
  mainClockBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '600' },
  breakBtn: {
    width: '100%',
    height: 38,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: 6,
    borderWidth: 1,
  },
  breakBtnText: { fontSize: 13, fontWeight: '600' },
  warningBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderRadius: 8,
    borderWidth: 1,
  },
  warningText: { flex: 1, fontSize: 12, fontWeight: '500', lineHeight: 17 },
  compareStrip: {
    flexDirection: 'row',
    borderRadius: 8,
    borderWidth: 1,
    overflow: 'hidden',
  },
  compareCell: {
    flex: 1,
    padding: 12,
    gap: 3,
  },
  verticalDivider: { width: 1 },
  compareLabel: { fontSize: 10, fontWeight: '600', letterSpacing: 0.5 },
  compareMain: {
    fontSize: 14,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
    marginTop: 2,
  },
  compareSub: { fontSize: 12, fontVariant: ['tabular-nums'] },
  rulesCard: {
    borderRadius: 8,
    borderWidth: 1,
    padding: 14,
    gap: 4,
  },
  rulesTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  rulesTitle: { fontSize: 13, fontWeight: '600' },
  rulesBody: { fontSize: 12, lineHeight: 17 },
  rulesMeta: { fontSize: 11, fontWeight: '500', fontVariant: ['tabular-nums'] },
  errorCard: {
    borderRadius: 8,
    borderWidth: 1,
    padding: 24,
    alignItems: 'center',
    gap: 8,
  },
  errorTitle: { fontSize: 15, fontWeight: '600' },
  errorSub: { fontSize: 12, textAlign: 'center' },
  retryBtn: {
    marginTop: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 6,
  },
  retryText: { fontSize: 12, fontWeight: '600' },
  retryBtnText: { fontSize: 12, fontWeight: '600' },
});
