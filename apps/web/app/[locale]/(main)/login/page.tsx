import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { LoginForm } from './login-form';

// generateMetadata rather than a static export: the browser tab is the one piece
// of a page that keeps rendering after the locale segment is resolved, so a
// literal here would label a French page in English.
export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('LoginPage');

  return { title: t('heading') };
}

export default async function LoginPage() {
  const t = await getTranslations('LoginPage');

  return (
    <div className="mx-auto flex w-full max-w-[420px] flex-col gap-6 rounded-window bg-surface p-6 shadow-raised sm:p-8">
      <h1 className="text-2xl leading-[1.2] font-[650] tracking-[-0.022em]">{t('heading')}</h1>
      <LoginForm />
    </div>
  );
}
