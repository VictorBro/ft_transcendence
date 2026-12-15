import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { AppearancePanel } from './appearance-panel';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Appearance');

  return { title: t('title') };
}

/**
 * Light or dark, the accent colour and the background. Open to visitors too:
 * the choices belong to the device (lib/theme/theme.ts), not to an account.
 */
export default async function AppearancePage() {
  const t = await getTranslations('Appearance');

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-8">
      <div className="flex flex-col gap-2">
        <h1 className="text-[34px] leading-[1.1] font-bold tracking-[-0.03em]">{t('title')}</h1>
        <p className="text-sm text-ink-2">{t('intro')}</p>
      </div>
      <AppearancePanel />
    </div>
  );
}
