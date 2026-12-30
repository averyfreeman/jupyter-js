export type ThemeMode = 'dark' | 'light';

export const OCEAN_SUNSET_PALETTE = [
  '#004777',
  '#a30000',
  '#ff7700',
  '#efd28d',
  '#00afb5',
] as const;

export const THEME_NAMES: Record<ThemeMode, string> = {
  dark: 'ocean-sunset-dark',
  light: 'ocean-sunset-light',
};

const STORAGE_KEY = 'jupyter-js-theme';

export function resolveThemeName(mode: ThemeMode): string {
  return THEME_NAMES[mode];
}

export function getNextThemeMode(current: ThemeMode): ThemeMode {
  return current === 'dark' ? 'light' : 'dark';
}

export function getInitialTheme(): ThemeMode {
  if (typeof window === 'undefined') return 'dark';
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved === 'light' || saved === 'dark') return saved;
  } catch {
    // ignore storage errors
  }
  return 'dark';
}

export function applyTheme(mode: ThemeMode): void {
  if (typeof document !== 'undefined') {
    document.documentElement.setAttribute('data-theme', resolveThemeName(mode));
  }
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY, mode);
    } catch {
      // ignore storage errors
    }
  }
}
