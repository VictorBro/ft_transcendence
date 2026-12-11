import { getTranslations } from 'next-intl/server';

import { Link } from '@/i18n/navigation';
import { LanguageSwitcher } from './language-switcher';
import { MENU_ROW, MenuIcon, RowChevron } from './menu-icon';
import { ThemeModeSwitch } from './theme-mode-switch';

/**
 * The top of the account menu: the two switches a reader reaches for most,
 * language and light or dark, each one tap, then a row to the appearance page
 * for the accent colour and the background, which need room to preview.
 */
export async function MenuSettings() {
  const t = await getTranslations('Appearance');

  return (
    <>
      <div className="flex flex-col gap-3 px-1.5 pt-1.5 pb-2">
        <LanguageSwitcher variant="menu" />
        <ThemeModeSwitch />
      </div>
      <Link href="/settings/appearance" className={MENU_ROW}>
        <MenuIcon name="palette" />
        {t('title')}
        <RowChevron />
      </Link>
    </>
  );
}
