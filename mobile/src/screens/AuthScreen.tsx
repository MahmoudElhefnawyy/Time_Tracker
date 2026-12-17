import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { api } from '../lib/api';

type AuthMode = 'login' | 'register' | 'forgot';

export function AuthScreen() {
  const { signIn, register } = useAuth();
  const { palette, isDark, toggleTheme } = useTheme();

  const [mode, setMode] = useState<AuthMode>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setError(null);
    setInfoMessage(null);
  };

  const handleSubmit = async () => {
    setError(null);
    setInfoMessage(null);

    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setError('Please enter a valid email address.');
      return;
    }

    if (mode === 'register' && name.trim().length < 2) {
      setError('Please enter your full name (at least 2 characters).');
      return;
    }

    if (mode !== 'forgot' && password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'login') {
        await signIn(trimmedEmail, password);
      } else if (mode === 'register') {
        const msg = await register(name.trim(), trimmedEmail, password);
        if (msg) {
          setInfoMessage(msg);
          setMode('login');
        }
      } else {
        const res = await api.forgotPassword(trimmedEmail);
        setInfoMessage(res.message);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: palette.background }]}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.flex}
      >
        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.topRow}>
            <View style={styles.brandRow}>
              <View style={[styles.logoBox, { backgroundColor: palette.ink }]}>
                <Text style={[styles.logoText, { color: palette.inkText }]}>OK</Text>
              </View>
              <View>
                <Text style={[styles.title, { color: palette.text }]}>OrderKing Time</Text>
                <Text style={[styles.subtitle, { color: palette.textSecondary }]}>
                  {mode === 'login'
                    ? 'Employee Workforce Terminal'
                    : mode === 'register'
                      ? 'Create employee profile'
                      : 'Password recovery'}
                </Text>
              </View>
            </View>

            <Pressable
              onPress={toggleTheme}
              accessibilityLabel="Toggle theme"
              style={[
                styles.themeBtn,
                { backgroundColor: palette.card, borderColor: palette.border },
              ]}
            >
              <Ionicons
                name={isDark ? 'sunny-outline' : 'moon-outline'}
                size={16}
                color={palette.textSecondary}
              />
            </Pressable>
          </View>

          <View
            style={[
              styles.card,
              { backgroundColor: palette.card, borderColor: palette.border },
            ]}
          >
            {error && (
              <View
                style={[
                  styles.banner,
                  { backgroundColor: palette.dangerSoft, borderColor: palette.danger },
                ]}
              >
                <Ionicons name="alert-circle-outline" size={16} color={palette.danger} />
                <Text style={[styles.bannerText, { color: palette.danger }]}>{error}</Text>
              </View>
            )}

            {infoMessage && (
              <View
                style={[
                  styles.banner,
                  { backgroundColor: palette.successSoft, borderColor: palette.success },
                ]}
              >
                <Ionicons name="checkmark-circle-outline" size={16} color={palette.success} />
                <Text style={[styles.bannerText, { color: palette.success }]}>
                  {infoMessage}
                </Text>
              </View>
            )}

            {mode === 'register' && (
              <View style={styles.field}>
                <Text style={[styles.label, { color: palette.textSecondary }]}>Full Name</Text>
                <TextInput
                  value={name}
                  onChangeText={setName}
                  placeholder="Mahmoud Adel"
                  placeholderTextColor={palette.textMuted}
                  style={[
                    styles.input,
                    {
                      backgroundColor: palette.background,
                      borderColor: palette.border,
                      color: palette.text,
                    },
                  ]}
                />
              </View>
            )}

            <View style={styles.field}>
              <Text style={[styles.label, { color: palette.textSecondary }]}>Work Email</Text>
              <TextInput
                value={email}
                onChangeText={setEmail}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                placeholder="employee@orderking.dev"
                placeholderTextColor={palette.textMuted}
                style={[
                  styles.input,
                  {
                    backgroundColor: palette.background,
                    borderColor: palette.border,
                    color: palette.text,
                  },
                ]}
              />
            </View>

            {mode !== 'forgot' && (
              <View style={styles.field}>
                <Text style={[styles.label, { color: palette.textSecondary }]}>Password</Text>
                <TextInput
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry
                  placeholder="••••••••"
                  placeholderTextColor={palette.textMuted}
                  style={[
                    styles.input,
                    {
                      backgroundColor: palette.background,
                      borderColor: palette.border,
                      color: palette.text,
                    },
                  ]}
                />
              </View>
            )}

            <Pressable
              onPress={handleSubmit}
              disabled={submitting}
              style={({ pressed }) => [
                styles.primaryBtn,
                { backgroundColor: palette.ink, opacity: submitting || pressed ? 0.85 : 1 },
              ]}
            >
              {submitting ? (
                <ActivityIndicator color={palette.inkText} size="small" />
              ) : (
                <Text style={[styles.primaryBtnText, { color: palette.inkText }]}>
                  {mode === 'login'
                    ? 'Sign In'
                    : mode === 'register'
                      ? 'Create Account'
                      : 'Send Reset Link'}
                </Text>
              )}
            </Pressable>

            <View style={[styles.linksRow, { borderTopColor: palette.border }]}>
              {mode === 'login' ? (
                <>
                  <Pressable onPress={() => switchMode('register')}>
                    <Text style={[styles.linkText, { color: palette.primary }]}>
                      Create account
                    </Text>
                  </Pressable>
                  <Pressable onPress={() => switchMode('forgot')}>
                    <Text style={[styles.linkText, { color: palette.textSecondary }]}>
                      Forgot password?
                    </Text>
                  </Pressable>
                </>
              ) : (
                <Pressable onPress={() => switchMode('login')}>
                  <Text style={[styles.linkText, { color: palette.primary }]}>
                    Back to Sign In
                  </Text>
                </Pressable>
              )}
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  container: { flex: 1 },
  scroll: { flexGrow: 1, justifyContent: 'center', padding: 20, gap: 20 },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  logoBox: {
    width: 36,
    height: 36,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoText: { fontSize: 13, fontWeight: '700', letterSpacing: -0.3 },
  title: { fontSize: 18, fontWeight: '600', letterSpacing: -0.3 },
  subtitle: { fontSize: 12, marginTop: 1 },
  themeBtn: {
    width: 34,
    height: 34,
    borderRadius: 6,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  card: {
    borderRadius: 8,
    borderWidth: 1,
    padding: 18,
    gap: 14,
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    borderRadius: 6,
    borderWidth: 1,
  },
  bannerText: { flex: 1, fontSize: 12, fontWeight: '500' },
  field: { gap: 6 },
  label: { fontSize: 12, fontWeight: '500' },
  input: {
    height: 40,
    borderRadius: 6,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 14,
  },
  primaryBtn: {
    height: 42,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  primaryBtnText: { fontSize: 13, fontWeight: '600' },
  linksRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    paddingTop: 12,
    marginTop: 2,
  },
  linkText: { fontSize: 12, fontWeight: '500' },
});
