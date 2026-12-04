export type ThemeId =
  | 'default'
  | 'royal-azure'
  | 'ocean-breeze'
  | 'royal-amethyst'
  | 'emerald-grove'
  | 'sunset-amber';

export interface ThemeDefinition {
  id: ThemeId;
  name: string;
  description: string;
  isDark: boolean;
  /** 5-color swatch strip: [deep, primary, soft, tint, surface] */
  palette: [string, string, string, string, string];
  swatches: {
    background: string;
    card: string;
    primary: string;
    accent: string;
  };
}

export const THEME_REGISTRY: ReadonlyArray<ThemeDefinition> = [
  {
    id: 'default',
    name: 'Default',
    description: 'Original OmniClaim theme',
    isDark: false,
    palette: ['#0f2d6b', '#2563eb', '#60a5fa', '#dbeafe', '#f1f5f9'],
    swatches: { background: '#ffffff', card: '#ffffff', primary: '#2563eb', accent: '#dbeafe' },
  },
  {
    id: 'royal-azure',
    name: 'Royal Azure',
    description: 'Professional and trustworthy',
    isDark: false,
    palette: ['#1e3a8a', '#1d4ed8', '#4f46e5', '#e0e7ff', '#f5f7ff'],
    swatches: { background: '#ffffff', card: '#ffffff', primary: '#1d4ed8', accent: '#e0e7ff' },
  },
  {
    id: 'ocean-breeze',
    name: 'Ocean Breeze',
    description: 'Fresh and modern',
    isDark: false,
    palette: ['#115e59', '#0d9488', '#2dd4bf', '#ccfbf1', '#f0fdfa'],
    swatches: { background: '#ffffff', card: '#ffffff', primary: '#0d9488', accent: '#ccfbf1' },
  },
  {
    id: 'royal-amethyst',
    name: 'Royal Amethyst',
    description: 'Modern and premium',
    isDark: false,
    palette: ['#5b21b6', '#7c3aed', '#a78bfa', '#ede9fe', '#f5f3ff'],
    swatches: { background: '#ffffff', card: '#ffffff', primary: '#7c3aed', accent: '#ede9fe' },
  },
  {
    id: 'emerald-grove',
    name: 'Emerald Grove',
    description: 'Calm and focused',
    isDark: false,
    palette: ['#166534', '#15803d', '#4ade80', '#dcfce7', '#f0fdf4'],
    swatches: { background: '#ffffff', card: '#ffffff', primary: '#15803d', accent: '#dcfce7' },
  },
  {
    id: 'sunset-amber',
    name: 'Sunset Amber',
    description: 'Energetic and warm',
    isDark: false,
    palette: ['#9a3412', '#c2410c', '#f59e0b', '#fef3c7', '#fffbeb'],
    swatches: { background: '#ffffff', card: '#ffffff', primary: '#c2410c', accent: '#fef3c7' },
  },
];

export const DEFAULT_THEME_ID: ThemeId = 'default';

const LEGACY_THEME_MAP: Record<string, ThemeId> = {
  light: 'default',
  corporate: 'royal-azure',
  emerald: 'emerald-grove',
  midnight: 'royal-amethyst',
  dark: 'default',
  contrast: 'default',
};

export function isValidThemeId(val: unknown): val is ThemeId {
  return typeof val === 'string' && THEME_REGISTRY.some((t) => t.id === val);
}

export function resolveThemeId(val: unknown): ThemeId {
  if (isValidThemeId(val)) return val;
  if (typeof val === 'string' && LEGACY_THEME_MAP[val]) return LEGACY_THEME_MAP[val];
  return DEFAULT_THEME_ID;
}

export function applyThemeToDocument(themeId: ThemeId) {
  if (typeof document === 'undefined') return;
  const resolved = resolveThemeId(themeId);
  const root = document.documentElement;
  root.classList.remove('dark');
  root.setAttribute('data-theme', resolved);
}
