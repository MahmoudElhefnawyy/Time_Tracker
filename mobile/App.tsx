import { Ionicons } from '@expo/vector-icons';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { DarkTheme, DefaultTheme, NavigationContainer } from '@react-navigation/native';
import { StatusBar } from 'expo-status-bar';
import React from 'react';
import { ActivityIndicator, Platform, StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider, useAuth } from './src/contexts/AuthContext';
import { ThemeProvider, useTheme } from './src/contexts/ThemeContext';
import { AuthScreen } from './src/screens/AuthScreen';
import { ClockScreen } from './src/screens/ClockScreen';
import { HistoryScreen } from './src/screens/HistoryScreen';
import { ProfileScreen } from './src/screens/ProfileScreen';
import { ShiftsScreen } from './src/screens/ShiftsScreen';

const Tab = createBottomTabNavigator();

function RootNavigator() {
  const { user, loading } = useAuth();
  const { palette, isDark } = useTheme();

  const content = (() => {
    if (loading) {
      return (
        <View
          style={{
            flex: 1,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: palette.background,
          }}
        >
          <ActivityIndicator size="small" color={palette.primary} />
        </View>
      );
    }

    if (!user) {
      return <AuthScreen />;
    }

    const navTheme = isDark
      ? {
          ...DarkTheme,
          colors: {
            ...DarkTheme.colors,
            background: palette.background,
            card: palette.tabBar,
            border: palette.border,
            primary: palette.primary,
            text: palette.text,
          },
        }
      : {
          ...DefaultTheme,
          colors: {
            ...DefaultTheme.colors,
            background: palette.background,
            card: palette.tabBar,
            border: palette.border,
            primary: palette.primary,
            text: palette.text,
          },
        };

    return (
      <NavigationContainer theme={navTheme}>
        <Tab.Navigator
          screenOptions={({ route }) => ({
            headerShown: false,
            tabBarActiveTintColor: palette.primary,
            tabBarInactiveTintColor: palette.textMuted,
            tabBarStyle: {
              backgroundColor: palette.tabBar,
              borderTopColor: palette.border,
              borderTopWidth: 1,
              height: 58,
              paddingBottom: 6,
              paddingTop: 6,
            },
            tabBarLabelStyle: {
              fontSize: 11,
              fontWeight: '600',
            },
            tabBarIcon: ({ color, focused }) => {
              const map: Record<string, keyof typeof Ionicons.glyphMap> = {
                Clock: focused ? 'time' : 'time-outline',
                Shifts: focused ? 'calendar' : 'calendar-outline',
                History: focused ? 'list' : 'list-outline',
                Profile: focused ? 'person' : 'person-outline',
              };
              return <Ionicons name={map[route.name] ?? 'ellipse'} size={20} color={color} />;
            },
          })}
        >
          <Tab.Screen name="Clock" component={ClockScreen} />
          <Tab.Screen name="Shifts" component={ShiftsScreen} />
          <Tab.Screen name="History" component={HistoryScreen} />
          <Tab.Screen name="Profile" component={ProfileScreen} />
        </Tab.Navigator>
      </NavigationContainer>
    );
  })();

  if (Platform.OS === 'web') {
    return (
      <View style={[styles.webOuter, { backgroundColor: palette.outerCanvas }]}>
        <View
          style={[
            styles.webPhoneShell,
            { backgroundColor: palette.background, borderColor: palette.border },
          ]}
        >
          {content}
        </View>
      </View>
    );
  }

  return content;
}

export default function App() {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <AuthProvider>
          <StatusBar style="auto" />
          <RootNavigator />
        </AuthProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  webOuter: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  webPhoneShell: {
    flex: 1,
    width: '100%',
    maxWidth: 440,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    overflow: 'hidden',
  },
});
