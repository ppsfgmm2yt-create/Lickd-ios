/**
 * Design tokens for consistent spacing, typography, colors.
 */

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
} as const;

export const radius = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
} as const;

export const typography = {
  title: { fontSize: 24, fontWeight: '700' as const },
  section: { fontSize: 18, fontWeight: '700' as const },
  body: { fontSize: 16, fontWeight: '500' as const },
  bodySmall: { fontSize: 14, fontWeight: '500' as const },
  caption: { fontSize: 12, fontWeight: '500' as const },
} as const;

export const colors = {
  bg: '#0a0a0a',
  card: '#1a1a1a',
  border: '#222',
  text: '#fff',
  textMuted: '#888',
  textDim: '#666',
  primary: '#22c55e',
  error: '#ef4444',
  warning: '#f59e0b',
  accent: '#a855f7',
} as const;
