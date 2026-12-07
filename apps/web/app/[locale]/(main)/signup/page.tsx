import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { SignUpForm } from './signup-form';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('SignUpPage');

  return { title: t('heading') };
}

export default async function SignUpPage() {
  const t = await getTranslations('SignUpPage');

  return (
    <div className="mx-auto flex w-full max-w-[420px] flex-col gap-6 rounded-window bg-surface p-6 shadow-raised sm:p-8">
      <h1 className="text-2xl leading-[1.2] font-[650] tracking-[-0.022em]">{t('heading')}</h1>
      <SignUpForm />
    </div>
  );
}
