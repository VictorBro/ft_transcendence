'use client';

import { useId, type ReactNode } from 'react';
import { useTranslations } from 'next-intl';

import { MenuGlyph } from '@/components/menu/menu-icon';
import { ThemeModeSwitch } from '@/components/menu/theme-mode-switch';
import { setThemePreference, useThemePreferences } from '@/lib/theme/theme-client';
import { ACCENTS, BACKGROUNDS, CARD_STYLES } from '@/lib/theme/theme';

/**
 * The choices, each a group of native radios as SegmentedControl draws
 * them: arrow keys move the choice, Tab enters and leaves the group, and a
 * screen reader announces each option by name. Every swatch and tile carries
 * its own data-accent or data-bg, so it previews that palette in the current
 * mode (app/globals.css) whatever the page itself uses.
 */
export function AppearancePanel() {
  const t = useTranslations('Appearance');
  const { accent, background, cards } = useThemePreferences();

  return (
    <div className="flex flex-col gap-8">
      <ThemeModeSwitch />

      <Choices
        legend={t('accent')}
        options={ACCENTS}
        value={accent}
        onChange={(next) => setThemePreference('accent', next)}
        className="grid-cols-3 sm:grid-cols-6"
        render={(option, checked) => (
          <>
            <span
              data-accent={option}
              className="flex size-10 items-center justify-center rounded-full bg-accent text-on-accent shadow-filled"
            >
              {checked ? <MenuGlyph name="check" className="size-5" /> : null}
            </span>
            <span className="text-[13px]">{t(`accents.${option}`)}</span>
          </>
        )}
      />

      <Choices
        legend={t('background')}
        options={BACKGROUNDS}
        value={background}
        onChange={(next) => setThemePreference('background', next)}
        className="grid-cols-2 sm:grid-cols-4"
        render={(option) => (
          <>
            <span
              data-bg={option}
              className="relative flex h-20 w-full items-end overflow-hidden rounded-[14px] bg-bg p-2 shadow-[inset_0_0_0_0.5px_var(--ring)]"
            >
              {option === 'gradient' ? (
                <span aria-hidden className="accent-glow absolute inset-0" />
              ) : null}
              <span className="relative flex w-full flex-col gap-1.5 rounded-[8px] bg-surface p-2 shadow-raised">
                <span className="h-1.5 w-3/4 rounded-full bg-ink/70" />
                <span className="h-1.5 w-1/3 rounded-full bg-accent" />
              </span>
            </span>
            <span className="text-[13px]">{t(`backgrounds.${option}`)}</span>
          </>
        )}
      />

      <Choices
        legend={t('cards')}
        options={CARD_STYLES}
        value={cards}
        onChange={(next) => setThemePreference('cards', next)}
        className="grid-cols-2 sm:grid-cols-4"
        render={(option) => (
          <>
            {/* Each tile previews its own style on the page's background and accent. */}
            <span
              data-cards={option}
              className="relative flex h-20 w-full items-end overflow-hidden rounded-[14px] bg-bg p-2 shadow-[inset_0_0_0_0.5px_var(--ring)]"
            >
              <span className="relative flex w-full flex-col gap-1.5 rounded-[8px] bg-surface p-2 shadow-raised">
                <span className="h-1.5 w-3/4 rounded-full bg-ink/70" />
                <span className="h-1.5 w-1/3 rounded-full bg-accent" />
              </span>
            </span>
            <span className="text-[13px]">{t(`cardStyles.${option}`)}</span>
          </>
        )}
      />
    </div>
  );
}

function Choices<T extends string>({
  legend,
  options,
  value,
  onChange,
  render,
  className,
}: {
  legend: string;
  options: readonly T[];
  value: T;
  onChange: (value: T) => void;
  /** What the option shows; its text, which must be there, is its name. */
  render: (option: T, checked: boolean) => ReactNode;
  className: string;
}) {
  const name = useId();

  return (
    <fieldset className="min-w-0">
      <legend className="mb-3 px-1 text-[13px] font-medium text-ink-2">{legend}</legend>
      <div className={`grid gap-2 ${className}`}>
        {options.map((option) => (
          <label
            key={option}
            className="flex min-w-0 cursor-pointer flex-col items-center gap-2 rounded-[18px] p-2 text-ink-2 transition-colors hover:bg-fill-1 has-checked:bg-fill-2 has-checked:font-medium has-checked:text-ink has-focus-visible:outline-2 has-focus-visible:outline-offset-1 has-focus-visible:outline-accent"
          >
            <input
              type="radio"
              name={name}
              value={option}
              checked={option === value}
              onChange={() => onChange(option)}
              className="sr-only"
            />
            {render(option, option === value)}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
