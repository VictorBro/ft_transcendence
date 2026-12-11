import type { Metadata } from 'next';
import { getLocale, getTranslations } from 'next-intl/server';

import { requireUser } from '@/lib/auth/session';
import { Link } from '@/i18n/navigation';
import { Avatar } from '@/components/common/avatar';
import { TutorCheck } from '@/components/tutor/tutor-check';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('ProfilePage');

  return { title: t('title') };
}

// Renders one specific person's data, so it must never be prerendered or cached.
export const dynamic = 'force-dynamic';

export default async function ProfilePage() {
  const user = await requireUser();
  const locale = await getLocale();
  const t = await getTranslations('ProfilePage');
  const joinedDate = new Date(user.createdAt).toLocaleDateString(locale);

  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-10">
      <section className="flex items-start justify-between gap-4 max-sm:flex-col-reverse max-sm:items-center max-sm:text-center">
        <div className="flex min-w-0 flex-col gap-2 wrap-break-word max-sm:max-w-full">
          <h1 className="text-[34px] leading-[1.1] font-bold tracking-[-0.03em]">
            {user.displayName}
          </h1>
          <p className="text-sm text-slate-300">{user.email}</p>
          <p className="text-sm text-slate-400">{t('joined', { date: joinedDate })}</p>
          <Link
            href="/profile/edit"
            className="text-sm font-medium text-accent underline-offset-4 hover:underline"
          >
            {t('editProfile')}
          </Link>
        </div>
        <Avatar src={user.avatarUrl} name={user.displayName} size={128} />
      </section>

      <section className="flex flex-col gap-3 border-t border-slate-800 pt-8">
        <h2 className="text-lg font-medium">{t('security')}</h2>
        <p className="text-sm text-slate-300">{t('twoFactorPrompt')}</p>
        <Link
          href="/settings/2fa"
          className="text-sm font-medium text-accent underline-offset-4 hover:underline"
        >
          {t('twoFactorAuthentication')}
        </Link>
      </section>

      <section
        aria-labelledby="tutor-heading"
        className="flex flex-col gap-3 border-t border-slate-800 pt-8"
      >
        <h2 id="tutor-heading" className="text-lg font-medium">
          {t('tutor')}
        </h2>
        <p className="text-sm text-slate-300">{t('tutorPrompt')}</p>
        <TutorCheck />
      </section>
    </div>
  );
}
