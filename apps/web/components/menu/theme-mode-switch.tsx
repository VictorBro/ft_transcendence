'use client';

import { useTranslations } from 'next-intl';

import { setThemePreference, useThemePreferences } from '@/lib/theme/theme-client';
import { THEME_MODES } from '@/lib/theme/theme';
import { MenuGlyph } from './menu-icon';
import { SegmentedControl } from '../common/segmented-control';

/** Light, dark or the system's, as three segments: the menu's quick switch. */
export function ThemeModeSwitch() {
  const t = useTranslations('Appearance');
  const { mode } = useThemePreferences();

  return (
    <SegmentedControl
      legend={t('mode')}
      showLegend
      value={mode}
      onChange={(next) => setThemePreference('mode', next)}
      segments={THEME_MODES.map((option) => ({
        value: option,
        label: t(`modes.${option}`),
        icon: <MenuGlyph name={option} className="size-4" />,
      }))}
    />
  );
}
