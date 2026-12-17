import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import type { Shift } from '../types/models';

if (Platform.OS !== 'web') {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowAlert: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
      shouldShowBanner: true,
      shouldShowList: true,
    }),
  });
}

export async function requestNotificationPermission(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  const { status: existing } = await Notifications.getPermissionsAsync();
  if (existing === 'granted') return true;
  const { status } = await Notifications.requestPermissionsAsync();
  return status === 'granted';
}

export async function scheduleBreakReminder(minWorkMinutes: number): Promise<void> {
  if (Platform.OS === 'web') return;
  const granted = await requestNotificationPermission();
  if (!granted) return;

  await Notifications.cancelAllScheduledNotificationsAsync();
  await Notifications.scheduleNotificationAsync({
    content: {
      title: 'Break Reminder',
      body: `You have worked ${(minWorkMinutes / 60).toFixed(1).replace(/\.0$/, '')} hours. Remember to take your required break!`,
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
      seconds: Math.max(60, minWorkMinutes * 60),
      repeats: false,
    },
  });
}

export async function scheduleUpcomingShiftReminders(shifts: Shift[]): Promise<number> {
  if (Platform.OS === 'web') return 0;
  const granted = await requestNotificationPermission();
  if (!granted) return 0;

  let scheduled = 0;
  const now = Date.now();
  for (const shift of shifts) {
    if (shift.status !== 'scheduled') continue;
    const reminderTime = new Date(shift.planned_start).getTime() - 15 * 60 * 1000;
    if (reminderTime > now) {
      await Notifications.scheduleNotificationAsync({
        content: {
          title: 'Upcoming Shift in 15 Minutes',
          body: `Shift at ${shift.location} starts soon. Don't forget to clock in!`,
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: new Date(reminderTime),
        },
      });
      scheduled++;
    }
  }
  return scheduled;
}
