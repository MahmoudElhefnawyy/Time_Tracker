import React, { createContext, useContext, useState } from 'react';
import { useColorScheme } from 'react-native';
import { type AppPalette, darkPalette, lightPalette } from '../theme/colors';

interface ThemeContextValue {
  palette: AppPalette;
  isDark: boolean;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const system = useColorScheme();
  const [override, setOverride] = useState<'light' | 'dark' | null>(null);
  const mode = override ?? (system === 'dark' ? 'dark' : 'light');
  const palette = mode === 'dark' ? darkPalette : lightPalette;

  const toggleTheme = () => {
    setOverride(mode === 'dark' ? 'light' : 'dark');
  };

  return (
    <ThemeContext.Provider value={{ palette, isDark: mode === 'dark', toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used within ThemeProvider');
  return ctx;
}
