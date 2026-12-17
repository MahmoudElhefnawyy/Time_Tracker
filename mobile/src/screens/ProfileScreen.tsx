import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { showAlert } from '../lib/alert';
import { api } from '../lib/api';
import { scheduleUpcomingShiftReminders } from '../lib/notifications';

export function ProfileScreen() {
  const { user, signOut, refreshUser } = useAuth();
  const { palette, isDark, toggleTheme } = useTheme();
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [schedulingNotifs, setSchedulingNotifs] = useState(false);

  const initials = (user?.name ?? 'User')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');

  const handlePickAvatar = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      showAlert('Permission Needed', 'Please allow photo library access to upload an avatar.');
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.75,
    });

    if (result.canceled || !result.assets[0]) return;
    const asset = result.assets[0];

    setUploadingAvatar(true);
    try {
      await api.uploadAvatar(asset.uri, asset.mimeType || 'image/jpeg');
      await refreshUser();
      showAlert('Updated', 'Your profile avatar has been uploaded to Supabase Storage.');
    } catch (err) {
      showAlert('Upload Failed', err instanceof Error ? err.message : 'Unable to upload avatar');
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleEnableShiftReminders = async () => {
    setSchedulingNotifs(true);
    try {
      const shiftsResp = await api.getMyShifts(new Date().toISOString());
      const count = await scheduleUpcomingShiftReminders(shiftsResp.data);
      showAlert(
        'Reminders Scheduled',
        count > 0
          ? `Scheduled 15-minute reminders for ${count} upcoming shift(s).`
          : 'Notifications checked. On native iOS/Android devices, reminders trigger 15m before future shifts.'
      );
    } catch (err) {
      showAlert('Error', err instanceof Error ? err.message : 'Could not schedule reminders');
    } finally {
      setSchedulingNotifs(false);
    }
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: palette.background }]} edges={['top']}>
      <View style={[styles.header, { borderBottomColor: palette.border }]}>
        <Text style={[styles.title, { color: palette.text }]}>Profile</Text>
        <Text style={[styles.subtitle, { color: palette.textSecondary }]}>
          Account details &amp; preferences
        </Text>
      </View>

      <ScrollView contentContainerStyle={styles.scroll}>
        <View
          style={[
            styles.profileCard,
            { backgroundColor: palette.card, borderColor: palette.border },
          ]}
        >
          <Pressable
            onPress={handlePickAvatar}
            disabled={uploadingAvatar}
            style={styles.avatarWrap}
          >
            {user?.avatar_url ? (
              <Image source={{ uri: user.avatar_url }} style={styles.avatarImg} />
            ) : (
              <View style={[styles.avatarFallback, { backgroundColor: palette.ink }]}>
                <Text style={[styles.avatarInitials, { color: palette.inkText }]}>{initials}</Text>
              </View>
            )}
            <View
              style={[
                styles.cameraBadge,
                { backgroundColor: palette.card, borderColor: palette.border },
              ]}
            >
              {uploadingAvatar ? (
                <ActivityIndicator size="small" color={palette.primary} />
              ) : (
                <Ionicons name="camera-outline" size={12} color={palette.text} />
              )}
            </View>
          </Pressable>

          <View style={styles.profileInfo}>
            <Text style={[styles.name, { color: palette.text }]}>{user?.name}</Text>
            <Text style={[styles.email, { color: palette.textSecondary }]}>{user?.email}</Text>
            <View style={styles.pillRow}>
              <View
                style={[
                  styles.pill,
                  { backgroundColor: palette.cardAlt, borderColor: palette.border },
                ]}
              >
                <Text style={[styles.pillText, { color: palette.text }]}>{user?.role}</Text>
              </View>
              <View
                style={[
                  styles.pill,
                  { backgroundColor: palette.cardAlt, borderColor: palette.border },
                ]}
              >
                <Text style={[styles.pillText, { color: palette.textSecondary }]}>
                  {user?.weekly_target_hours ?? 40}h / week
                </Text>
              </View>
            </View>
          </View>
        </View>

        <View
          style={[
            styles.settingsCard,
            { backgroundColor: palette.card, borderColor: palette.border },
          ]}
        >
          <View style={styles.settingRow}>
            <View style={styles.settingLeft}>
              <Ionicons
                name={isDark ? 'moon-outline' : 'sunny-outline'}
                size={18}
                color={palette.textSecondary}
              />
              <Text style={[styles.settingLabel, { color: palette.text }]}>Dark Mode</Text>
            </View>
            <Switch value={isDark} onValueChange={toggleTheme} />
          </View>

          <View style={[styles.divider, { backgroundColor: palette.border }]} />

          <Pressable
            onPress={handleEnableShiftReminders}
            disabled={schedulingNotifs}
            style={styles.settingRow}
          >
            <View style={styles.settingLeft}>
              <Ionicons
                name="notifications-outline"
                size={18}
                color={palette.textSecondary}
              />
              <View>
                <Text style={[styles.settingLabel, { color: palette.text }]}>
                  Shift &amp; Break Reminders
                </Text>
                <Text style={[styles.settingSub, { color: palette.textSecondary }]}>
                  Alert 15m before scheduled shifts
                </Text>
              </View>
            </View>
            {schedulingNotifs ? (
              <ActivityIndicator size="small" color={palette.primary} />
            ) : (
              <Ionicons name="chevron-forward" size={16} color={palette.textMuted} />
            )}
          </Pressable>
        </View>

        <Pressable
          onPress={signOut}
          style={({ pressed }) => [
            styles.logoutBtn,
            {
              backgroundColor: palette.card,
              borderColor: palette.border,
              opacity: pressed ? 0.85 : 1,
            },
          ]}
        >
          <Ionicons name="log-out-outline" size={18} color={palette.danger} />
          <Text style={[styles.logoutText, { color: palette.danger }]}>Sign Out</Text>
        </Pressable>
      </ScrollView>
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
  scroll: { padding: 16, gap: 12 },
  profileCard: {
    borderRadius: 8,
    borderWidth: 1,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  avatarWrap: { position: 'relative' },
  avatarImg: { width: 56, height: 56, borderRadius: 8 },
  avatarFallback: {
    width: 56,
    height: 56,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitials: { fontSize: 18, fontWeight: '700' },
  cameraBadge: {
    position: 'absolute',
    right: -4,
    bottom: -4,
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileInfo: { flex: 1, gap: 3 },
  name: { fontSize: 16, fontWeight: '600' },
  email: { fontSize: 12 },
  pillRow: { flexDirection: 'row', gap: 6, marginTop: 4 },
  pill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 4,
    borderWidth: 1,
  },
  pillText: {
    fontSize: 11,
    fontWeight: '500',
    textTransform: 'capitalize',
    fontVariant: ['tabular-nums'],
  },
  settingsCard: {
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 14,
  },
  settingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
  },
  settingLeft: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
  settingLabel: { fontSize: 13, fontWeight: '500' },
  settingSub: { fontSize: 11, marginTop: 1 },
  divider: { height: 1 },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 40,
    borderRadius: 6,
    borderWidth: 1,
  },
  logoutText: { fontSize: 13, fontWeight: '600' },
});
