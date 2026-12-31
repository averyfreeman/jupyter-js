/**
 * Ocean Sunset light/dark DaisyUI theme palette, switching helpers, and `localStorage` persistence.
 *
 * @module
 */

/** Supported UI color theme modes. */
export type ThemeMode = 'dark' | 'light';

/** Core five-color Ocean Sunset visualization palette (`#004777`, `#a30000`, `#ff7700`, `#efd28d`, `#00afb5`). */
export const OCEAN_SUNSET_PALETTE = [
  '#004777',
  '#a30000',
  '#ff7700',
  '#efd28d',
  '#00afb5',
] as const;

/** Mapping from {@link ThemeMode} to custom DaisyUI `data-theme` names defined in `src/index.css`. */
export const THEME_NAMES: Record<ThemeMode, string> = {
  dark: 'ocean-sunset-dark',
  light: 'ocean-sunset-light',
};

const STORAGE_KEY = 'jupyter-js-theme';

/**
 * Resolves the DaisyUI `data-theme` identifier for a given {@link ThemeMode}.
 *
 * @param mode - Light or dark mode.
 * @returns DaisyUI theme name.
 */
export function resolveThemeName(mode: ThemeMode): string {
  return THEME_NAMES[mode];
}

/**
 * Returns the opposite {@link ThemeMode} for toggling between light and dark themes.
 *
 * @param current - Active theme mode.
 * @returns Next theme mode.
 */
export function getNextThemeMode(current: ThemeMode): ThemeMode {
  return current === 'dark' ? 'light' : 'dark';
}

/**
 * Reads the persisted theme mode from `localStorage`, defaulting to `'dark'` when unset or in SSR.
 *
 * @returns Initial {@link ThemeMode}.
 */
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

/**
 * Applies `mode` to `document.documentElement[data-theme]` and persists it in `localStorage`.
 *
 * @param mode - Target theme mode.
 */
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

