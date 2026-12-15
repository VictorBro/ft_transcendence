'use client';

import { useLocale, useTranslations } from 'next-intl';
import { SUPPORTED_LOCALES, type Locale } from '@ft/shared';

import { usePathname, useRouter } from '@/i18n/navigation';
import { Flag } from '../common/flag';
import { SegmentedControl } from '../common/segmented-control';

/**
 * The interface language as three segments, the current one raised: all three
 * show at once, so the reader sees where they are and every other language is
 * one tap away. Each is named in its own language. In the visitor's header bar
 * the segments shrink to FR, EN, DE; in the account menu they take the flag
 * and the full name.
 *
 * Nothing links to the other locales now. Crawlers still find them: the
 * next-intl middleware in proxy.ts sends one hreflang Link header per route.
 */
export function LanguageSwitcher({ variant = 'bar' }: { variant?: 'bar' | 'menu' }) {
  const pathname = usePathname();
  const router = useRouter();
  const locale = useLocale() as Locale;
  const t = useTranslations('LanguageSwitcher');
  const menu = variant === 'menu';

  return (
    <SegmentedControl
      legend={t('label')}
      showLegend={menu}
      size={menu ? 'md' : 'sm'}
      value={locale}
      // replace, not push: back should not undo a language change.
      onChange={(next) => router.replace(pathname, { locale: next })}
      segments={SUPPORTED_LOCALES.map((option) => ({
        value: option,
        label: t(option),
        lang: option,
        ...(menu
          ? { icon: <Flag lang={option} className="h-2.5 w-[15px]" /> }
          : { short: option.toUpperCase() }),
      }))}
    />
  );
}
