// Midnight Emerald tokens for inline styles in the loans screens — the same
// values as tailwind.config.js `theme.extend.colors` (used via className where
// a component accepts it; inline where it doesn't, e.g. PressableScale).
export const C = {
  canvas: '#0B0F0E',
  surface: '#14191A',
  overlay: '#1C2322',
  border: '#2A3331',
  ink: '#F4F7F5',
  ink2: '#A8B2AF',
  ink3: '#6B7672',
  accent: '#2BD98E',
  accentSoft: 'rgba(43,217,142,0.16)',
  onAccent: '#06251A',
  danger: '#FF5C6C',
  dangerSoft: 'rgba(255,92,108,0.16)',
  warning: '#F5B544',
  warningSoft: 'rgba(245,181,68,0.16)',
} as const;
