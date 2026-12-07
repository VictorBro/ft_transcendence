import Image from 'next/image';
import { getTranslations } from 'next-intl/server';

import { Link } from '@/i18n/navigation';
import { currentUser } from '@/lib/session';

// The call to action reads from the session, so this page is never prerendered:
// a build-time snapshot would send a signed-in visitor to /signup.
export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const user = await currentUser();
  const t = await getTranslations('HomePage');

  return (
    <div className="flex flex-col gap-12">
      {/* Column-reverse below `lg`, so the logo leads and the headline follows
          it. That only works while the logo is small, so its large size is tied
          to the row below, not to `sm`: a landscape phone would otherwise open
          on nothing but logo. */}
      <section className="flex flex-col-reverse items-center gap-8 lg:flex-row lg:justify-between lg:gap-12">
        <div className="flex flex-col gap-4">
          <h1 className="max-w-3xl text-[44px] leading-[1.02] font-bold tracking-[-0.04em] text-balance sm:text-[56px] lg:mt-16 lg:text-[66px]">
            {t('headline')}
          </h1>
          <p className="mt-4 max-w-2xl text-lg leading-normal tracking-[-0.005em] text-ink-2">
            {t('intro')}
          </p>
          <Link
            href={user ? '/learn' : '/signup'}
            className="press mt-4 flex h-control-lg w-fit items-center rounded-full bg-accent px-[18px] text-[15px] font-medium text-on-accent shadow-filled focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent active:bg-accent-press"
          >
            {user ? t('continueLearning') : t('startNow')}
          </Link>
        </div>
        {/* 896 px: twice the widest slot (28rem), for sharp edges on a retina screen. */}
        <Image
          src="/logo.webp"
          alt={t('logoAlt')}
          width={896}
          height={896}
          className="h-auto w-64 shrink-0 lg:w-md"
          priority
        />
      </section>
    </div>
  );
}
