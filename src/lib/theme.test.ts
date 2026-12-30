import { describe, expect, it } from 'vitest';
import {
  OCEAN_SUNSET_PALETTE,
  THEME_NAMES,
  getNextThemeMode,
  resolveThemeName,
} from './theme';

describe('Ocean Sunset theme helpers', () => {
  it('exposes the exact Coolors Ocean Sunset palette and DaisyUI theme names', () => {
    expect(OCEAN_SUNSET_PALETTE).toEqual([
      '#004777',
      '#a30000',
      '#ff7700',
      '#efd28d',
      '#00afb5',
    ]);
    expect(THEME_NAMES.dark).toBe('ocean-sunset-dark');
    expect(THEME_NAMES.light).toBe('ocean-sunset-light');
  });

  it('toggles between dark and light modes cleanly', () => {
    expect(getNextThemeMode('dark')).toBe('light');
    expect(getNextThemeMode('light')).toBe('dark');
    expect(resolveThemeName('dark')).toBe('ocean-sunset-dark');
    expect(resolveThemeName('light')).toBe('ocean-sunset-light');
  });
});
