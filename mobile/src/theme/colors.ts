export interface AppPalette {
  mode: 'light' | 'dark';
  outerCanvas: string;
  background: string;
  card: string;
  cardAlt: string;
  border: string;
  text: string;
  textSecondary: string;
  textMuted: string;
  ink: string;
  inkText: string;
  primary: string;
  primarySoft: string;
  success: string;
  successSoft: string;
  warning: string;
  warningSoft: string;
  danger: string;
  dangerSoft: string;
  tabBar: string;
}

export const lightPalette: AppPalette = {
  mode: 'light',
  outerCanvas: '#F4F4F5',
  background: '#FAFAFA',
  card: '#FFFFFF',
  cardAlt: '#F4F4F5',
  border: '#E4E4E7',
  text: '#09090B',
  textSecondary: '#52525B',
  textMuted: '#71717A',
  ink: '#18181B',
  inkText: '#FFFFFF',
  primary: '#2563EB',
  primarySoft: '#EFF6FF',
  success: '#059669',
  successSoft: '#ECFDF5',
  warning: '#D97706',
  warningSoft: '#FFFBEB',
  danger: '#DC2626',
  dangerSoft: '#FEF2F2',
  tabBar: '#FFFFFF',
};

export const darkPalette: AppPalette = {
  mode: 'dark',
  outerCanvas: '#050507',
  background: '#09090B',
  card: '#111114',
  cardAlt: '#18181B',
  border: '#27272A',
  text: '#FAFAFA',
  textSecondary: '#A1A1AA',
  textMuted: '#71717A',
  ink: '#FAFAFA',
  inkText: '#09090B',
  primary: '#3B82F6',
  primarySoft: '#172554',
  success: '#10B981',
  successSoft: '#052E16',
  warning: '#F59E0B',
  warningSoft: '#451A03',
  danger: '#EF4444',
  dangerSoft: '#450A0A',
  tabBar: '#111114',
};
