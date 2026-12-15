import type { ReactNode } from 'react';
import { getLocale, getTranslations } from 'next-intl/server';
import { SUPPORTED_LOCALES, type Locale } from '@ft/shared';

import { Link } from '@/i18n/navigation';
import { currentUser } from '@/lib/auth/session';
import { HeroDemo } from './hero-demo';
import './landing.css';

// The calls to action read from the session, so this page is never prerendered:
// a build-time snapshot would send a signed-in visitor to /signup.
export const dynamic = 'force-dynamic';

/*
 * The landing page, after the Verso mockup (docs-fr/design). Its own header
 * and footer are left out: the (main) shell already draws the glass header,
 * with the wordmark, the language and the account links, and the legal
 * footer, and a second set would stack two of each.
 */

const BUTTON =
  'inline-flex h-12 items-center justify-center gap-2 rounded-full px-6 text-base font-medium transition-transform duration-200 hover:-translate-y-px focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent';
const LABEL = 'm-0 text-xs font-medium tracking-[0.06em] text-accent uppercase';
const H2 =
  'm-0 mt-2.5 text-[34px] leading-[1.02] font-bold tracking-[-0.04em] text-balance sm:text-[44px] lg:text-[52px]';
const SUB = 'm-0 text-lg leading-normal text-ink-2';
const CARD = 'rounded-card bg-surface shadow-raised';

const br = () => <br />;
const b = (chunks: ReactNode) => <b>{chunks}</b>;

export default async function HomePage() {
  const user = await currentUser();
  const locale = (await getLocale()) as Locale;
  const t = await getTranslations('HomePage');
  const kinds = await getTranslations('LessonKinds');
  const copies = await Promise.all(
    SUPPORTED_LOCALES.map(async (lang) => ({
      lang,
      t: await getTranslations({ locale: lang, namespace: 'HomePage' }),
      layout: await getTranslations({ locale: lang, namespace: 'Layout' }),
    })),
  );

  const start = user ? '/learn' : '/signup';

  return (
    <div className="landing flex flex-col">
      {/* Hero */}
      <section className="landing-hero flex flex-wrap content-center items-center gap-12 pb-14">
        {/* Every language's copy in one grid cell, the current one shown: the
          cell is as tall as the longest, so the block centres on the same
          height in all three and the headline never moves with the language. */}
        <div className="landing-hero-text grid min-w-0 flex-[1_1_480px] content-center">
          {copies.map(({ lang, t, layout }) => (
            <div
              key={lang}
              lang={lang}
              aria-hidden={lang === locale ? undefined : true}
              inert={lang !== locale}
              className={`col-start-1 row-start-1 flex flex-col gap-7 self-start ${lang === locale ? '' : 'invisible'}`}
            >
              <p className="m-0 inline-flex h-8 items-center gap-2 self-start rounded-full bg-surface pr-3.5 pl-1.5 text-[13px] font-medium shadow-[0_0_0_0.5px_var(--ring)]">
                <span className="rounded-full bg-accent-soft px-2 py-[3px] font-semibold text-accent-press">
                  {t('badgeNew')}
                </span>
                {t('badge')}
              </p>
              <h1 className="m-0 text-[44px] leading-[0.98] font-bold tracking-[-0.05em] text-balance sm:text-[60px] lg:text-[76px]">
                {t.rich('headline', {
                  accent: (chunks) => <span className="text-accent">{chunks}</span>,
                })}
              </h1>
              <p className={`${SUB} max-w-[520px] sm:text-xl`}>
                {t('intro', { product: layout('productName') })}
              </p>
              <div className="flex flex-wrap items-center gap-3">
                <Link
                  href={start}
                  className={`${BUTTON} landing-glow bg-accent text-on-accent active:bg-accent-press`}
                >
                  {user ? t('continueLearning') : t('startFree')}
                  <ArrowIcon />
                </Link>
                {/* The placement test is part of signing up, so it goes there too. */}
                {user === null && (
                  <Link href="/signup" className={`${BUTTON} bg-surface text-ink shadow-control`}>
                    {t('findLevel')}
                  </Link>
                )}
              </div>
              <div className="flex items-center gap-3.5 text-sm text-ink-2">
                <span aria-hidden className="flex shrink-0">
                  <LangDot className="bg-accent text-on-accent">EN</LangDot>
                  <LangDot className="-ml-2 bg-ink text-bg">FR</LangDot>
                  <LangDot className="-ml-2 bg-warning text-[#0b0b0c]">DE</LangDot>
                </span>
                {t('languages')}
              </div>
            </div>
          ))}
        </div>

        <div className="min-w-0 flex-[1_1_520px]">
          <HeroDemo
            labels={{
              group: t('demo.group'),
              answer: t('demo.answer'),
              correct: t('demo.correct'),
            }}
          >
            <div className="landing-float-1 absolute top-[70px] left-0 flex w-[250px] items-center gap-3.5 rounded-card bg-surface p-[18px] shadow-float">
              <div aria-hidden className="relative size-[60px] shrink-0">
                <svg viewBox="0 0 120 120" className="size-[60px]">
                  <circle
                    cx="60"
                    cy="60"
                    r="50"
                    fill="none"
                    stroke="var(--fill-2)"
                    strokeWidth="14"
                  />
                  <circle
                    cx="60"
                    cy="60"
                    r="50"
                    fill="none"
                    stroke="var(--accent)"
                    strokeWidth="14"
                    strokeLinecap="round"
                    strokeDasharray="209 314"
                    transform="rotate(-90 60 60)"
                  />
                </svg>
                <span className="absolute inset-0 grid place-items-center text-[15px] font-bold">
                  2/3
                </span>
              </div>
              <div>
                <p className="m-0 text-xs text-ink-2">{t('demo.today')}</p>
                <p className="m-0 mt-0.5 text-base font-bold tracking-[-0.02em]">
                  {t('demo.oneLeft')}
                </p>
              </div>
            </div>

            <div className="landing-float-3 absolute top-[356px] left-[30px] flex items-center gap-2.5 rounded-full bg-surface py-3 pr-4 pl-3 shadow-float">
              <span className="grid size-9 place-items-center rounded-full bg-warning-soft">
                <FlameIcon />
              </span>
              <span className="text-[15px] font-semibold">{t('demo.streak')}</span>
              <span className="rounded-full bg-accent px-2.5 py-1 text-[13px] font-semibold text-on-accent">
                {t('demo.xp')}
              </span>
            </div>
          </HeroDemo>
        </div>
      </section>

      {/* The method, on a band across the whole screen */}
      <section
        id="method"
        className="landing-band flex flex-col gap-10 py-16 sm:py-24 lg:gap-14 lg:py-28"
      >
        <SectionHead
          label={t('method.label')}
          title={t.rich('method.title', { br })}
          text={t('method.intro')}
        />
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(300px,100%),1fr))] gap-4">
          <Step number="01" title={t('method.step1Title')} text={t('method.step1Text')}>
            <div aria-hidden className="flex h-[92px] items-end gap-1.5">
              {(['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as const).map((level, i) => (
                <div
                  key={level}
                  style={{ height: 30 + i * 12 }}
                  className={`flex flex-1 items-end justify-center rounded-[10px] pb-1.5 text-[11px] font-semibold ${
                    i === 2
                      ? 'bg-accent text-on-accent'
                      : i < 2
                        ? 'bg-[color-mix(in_srgb,var(--accent)_18%,transparent)] text-accent-press'
                        : 'bg-surface text-ink-2 shadow-[0_0_0_0.5px_var(--ring)]'
                  }`}
                >
                  {level}
                </div>
              ))}
            </div>
          </Step>
          <Step number="02" title={t('method.step2Title')} text={t('method.step2Text')}>
            {/* The daily goals the app offers (DAILY_GOALS in @ft/shared). */}
            <div aria-hidden className="flex h-[92px] flex-wrap items-center gap-2">
              {[10, 30, 60].map((minutes) => (
                <span
                  key={minutes}
                  className={`rounded-full px-4 py-2.5 text-[15px] font-medium ${
                    minutes === 30
                      ? 'bg-ink text-bg'
                      : 'bg-surface shadow-[0_0_0_0.5px_var(--ring)]'
                  }`}
                >
                  {t('method.minutes', { minutes })}
                </span>
              ))}
            </div>
          </Step>
          <Step number="03" title={t('method.step3Title')} text={t('method.step3Text')} inverse>
            <div aria-hidden className="flex h-[92px] items-center">
              <span className="landing-inverse-accent inline-flex h-[52px] items-center gap-2.5 rounded-full px-[26px] text-[17px] font-medium">
                <svg viewBox="0 0 24 24" className="size-4" fill="currentColor">
                  <path d="M7 4.5v15l12-7.5z" />
                </svg>
                {t('method.step3Button')}
              </span>
            </div>
          </Step>
        </div>
      </section>

      {/* The four kinds of lessons */}
      <section id="lessons" className="flex flex-col gap-10 py-16 sm:py-24 lg:gap-12 lg:py-28">
        <div className="flex flex-col items-center gap-4 text-center">
          <p className={LABEL}>{t('lessons.label')}</p>
          <h2 className={`${H2} mt-0 max-w-[760px]`}>{t('lessons.title')}</h2>
        </div>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(240px,100%),1fr))] gap-4">
          {LESSON_KINDS.map((kind) => (
            <div key={kind.id} className={`${CARD} flex flex-col overflow-hidden`}>
              <div className={`grid h-36 place-items-center sm:h-[180px] ${kind.band}`}>
                <svg
                  aria-hidden
                  viewBox="0 0 24 24"
                  className="size-14"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d={kind.icon} />
                </svg>
              </div>
              <div className="flex flex-col gap-2 p-[22px]">
                <h3 className="m-0 text-xl font-bold tracking-[-0.02em]">{kinds(kind.id)}</h3>
                {/* A lesson title from the English course: course content, not UI. */}
                <p lang="en" className="m-0 text-sm leading-[1.45] text-ink-2">
                  {kind.example}
                </p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* The tutor */}
      <section id="tutor" className="pb-16 sm:pb-24 lg:pb-28">
        <div className="landing-inverse flex flex-wrap items-center gap-10 rounded-window p-7 sm:p-12 lg:gap-14 lg:rounded-[36px] lg:p-[72px]">
          <div className="flex min-w-0 flex-[1_1_400px] flex-col gap-5">
            <p className={`${LABEL} landing-inverse-label`}>{t('tutor.label')}</p>
            <h2 className={`${H2} mt-0`}>{t.rich('tutor.title', { br })}</h2>
            <p className="landing-inverse-2 m-0 text-lg leading-normal">{t('tutor.text')}</p>
          </div>
          <div className="flex min-w-0 flex-[1_1_440px] flex-col gap-3">
            <p className="landing-inverse-accent m-0 max-w-[80%] self-end rounded-[22px_22px_6px_22px] px-[18px] py-3.5 text-base leading-[1.45]">
              {t('tutor.question')}
            </p>
            <p className="landing-inverse-fill m-0 max-w-[86%] self-start rounded-[22px_22px_22px_6px] px-[18px] py-4 text-base leading-normal">
              {t.rich('tutor.answer', { b })}
            </p>
            <div
              aria-hidden
              className="landing-inverse-fill flex gap-[5px] self-start rounded-[22px] px-[18px] py-3.5"
            >
              <span className="size-[7px] rounded-full bg-current opacity-60" />
              <span className="size-[7px] rounded-full bg-current opacity-40" />
              <span className="size-[7px] rounded-full bg-current opacity-25" />
            </div>
          </div>
        </div>
      </section>

      {/* Progress */}
      <section
        id="progress"
        className="grid grid-cols-1 gap-4 pb-16 sm:pb-24 lg:grid-cols-3 lg:pb-28"
      >
        <div className="mb-6 lg:col-span-3 lg:mb-8">
          <SectionHead
            label={t('progress.label')}
            title={t('progress.title')}
            text={t('progress.text')}
          />
        </div>
        <div className={`${CARD} flex flex-col gap-5 p-6 sm:p-8 lg:col-span-2`}>
          <div className="flex items-baseline justify-between gap-4">
            <h3 className="m-0 text-xl font-bold">{t('progress.level')}</h3>
            <span className="text-sm text-ink-2">{t('progress.example')}</span>
          </div>
          {/* Twenty a row on a phone, where forty would be slivers. */}
          <div aria-hidden className="grid grid-cols-20 gap-1 sm:grid-cols-40">
            {Array.from({ length: 40 }, (_, i) => (
              <span
                key={i}
                className={`h-8 rounded-md sm:h-11 ${
                  i < 16 ? 'bg-success' : i < 19 ? 'bg-warning' : 'bg-fill-3'
                }`}
              />
            ))}
          </div>
          <p className="sr-only">{t('progress.ticks', { passed: 16, retry: 3, todo: 21 })}</p>
          <div aria-hidden className="flex flex-wrap gap-x-[22px] gap-y-2 text-sm text-ink-2">
            <Legend className="bg-success">{t('progress.passed')}</Legend>
            <Legend className="bg-warning">{t('progress.retry')}</Legend>
            <Legend className="bg-fill-3">{t('progress.todo')}</Legend>
          </div>
        </div>
        <div className={`${CARD} flex flex-col justify-between gap-5 p-6 sm:p-8`}>
          <div aria-hidden className="relative size-28">
            <svg viewBox="0 0 64 64" className="size-28">
              <circle cx="32" cy="32" r="27" fill="none" stroke="var(--fill-2)" strokeWidth="6" />
              <circle
                cx="32"
                cy="32"
                r="27"
                fill="none"
                stroke="var(--ink)"
                strokeWidth="6"
                strokeLinecap="round"
                strokeDasharray="136 170"
                transform="rotate(-90 32 32)"
              />
            </svg>
            <span className="absolute inset-0 grid place-items-center text-4xl font-bold">4</span>
          </div>
          <div>
            <h3 className="m-0 text-xl font-bold">{t('progress.rankTitle')}</h3>
            <p className={`${SUB} mt-1 text-[15px]`}>{t('progress.rankText')}</p>
          </div>
        </div>
        <Feature
          tint="bg-success-soft text-success"
          icon="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0zM7 6H4a3 3 0 0 0 3 4M17 6h3a3 3 0 0 1-3 4"
          title={t('progress.achievementsTitle')}
          text={t('progress.achievementsText')}
        />
        <Feature
          tint="bg-accent-soft text-accent"
          icon="M13 2L4 14h7l-1 8 9-12h-7z"
          title={t('progress.challengeTitle')}
          text={t('progress.challengeText')}
        />
        <Feature
          tint="bg-warning-soft text-[color-mix(in_oklab,var(--warning),var(--ink)_15%)]"
          icon="M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21c0-4 3-6 7-6s7 2 7 6M17 11a3 3 0 1 0 0-6M22 21c0-3-2-5-5-5"
          title={t('progress.friendsTitle')}
          text={t('progress.friendsText')}
        />
      </section>

      {/* The closing call to action */}
      <section className="pb-12">
        <div className="relative flex flex-col items-start gap-7 overflow-hidden rounded-window bg-accent px-6 py-12 text-on-accent sm:px-12 sm:py-20 lg:rounded-[36px] lg:px-[72px] lg:py-24">
          <svg
            aria-hidden
            viewBox="0 0 64 64"
            className="absolute -right-10 -bottom-20 size-[260px] opacity-95 sm:size-[460px] max-sm:-right-16 max-sm:-bottom-24"
          >
            <rect x="1" y="1" width="62" height="62" rx="20" fill="var(--accent)" />
            <rect x="5" y="5" width="54" height="54" rx="16" fill="var(--ink)" />
            <path
              d="M21 27l11 17 11-17"
              fill="none"
              stroke="var(--bg)"
              strokeWidth="5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <h2 className="relative m-0 max-w-[680px] text-[40px] leading-[0.98] font-bold tracking-[-0.05em] text-balance sm:text-[56px] lg:text-[72px]">
            {user ? t('cta.titleSignedIn') : t('cta.title')}
          </h2>
          <p className="relative m-0 max-w-[520px] text-lg text-[color-mix(in_srgb,var(--on-accent)_82%,transparent)] sm:text-[19px]">
            {user ? t('cta.textSignedIn') : t('cta.text')}
          </p>
          <div className="relative flex flex-wrap gap-3">
            <Link href={start} className={`${BUTTON} bg-on-accent text-accent`}>
              {user ? t('continueLearning') : t('cta.start')}
              <ArrowIcon />
            </Link>
            {user === null && (
              <Link
                href="/login"
                className={`${BUTTON} text-on-accent shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--on-accent)_45%,transparent)]`}
              >
                {t('cta.signIn')}
              </Link>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}

/** The four lesson kinds, each with its colour, icon and a real lesson title. */
const LESSON_KINDS = [
  {
    id: 'grammar',
    example: "Negative questions: Isn't it lovely?",
    icon: 'M4 7V5h16v2M9 19h6M12 5v14',
    band: 'bg-accent-soft text-accent',
  },
  {
    id: 'vocabulary',
    example: 'A bit, really, so, extremely',
    icon: 'M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3zM5 17a3 3 0 0 1 3-3h11',
    band: 'bg-success-soft text-success',
  },
  {
    id: 'functions',
    example: 'Keeping a conversation going',
    icon: 'M4 5h16v11H9l-5 4z',
    band: 'bg-warning-soft text-[color-mix(in_oklab,var(--warning),var(--ink)_15%)]',
  },
  {
    id: 'reading',
    example: 'Reading a chatty email from a friend abroad',
    icon: 'M7 3h7l5 5v13H7zM14 3v5h5M10 13h6M10 17h6',
    band: 'bg-fill-2 text-ink',
  },
] as const;

/** A section's label and h2 on the left, its intro on the right. */
function SectionHead({ label, title, text }: { label: string; title: ReactNode; text: string }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-5">
      <div>
        <p className={LABEL}>{label}</p>
        <h2 className={H2}>{title}</h2>
      </div>
      <p className={`${SUB} max-w-[420px]`}>{text}</p>
    </div>
  );
}

function Step({
  number,
  title,
  text,
  inverse = false,
  children,
}: {
  number: string;
  title: string;
  text: string;
  inverse?: boolean;
  children: ReactNode;
}) {
  return (
    <div
      className={`flex flex-col gap-5 rounded-window p-6 sm:min-h-[300px] sm:p-8 ${
        inverse ? 'landing-inverse' : 'bg-canvas'
      }`}
    >
      <span
        aria-hidden
        className={`font-mono text-sm font-medium ${inverse ? 'landing-inverse-3' : 'text-ink-3'}`}
      >
        {number}
      </span>
      {children}
      <h3 className="m-0 text-2xl font-bold tracking-[-0.02em]">{title}</h3>
      <p
        className={`m-0 text-[15px] leading-normal ${inverse ? 'landing-inverse-2' : 'text-ink-2'}`}
      >
        {text}
      </p>
    </div>
  );
}

function Feature({
  tint,
  icon,
  title,
  text,
}: {
  tint: string;
  icon: string;
  title: string;
  text: string;
}) {
  return (
    <div className={`${CARD} flex items-center gap-4 p-6 sm:p-7`}>
      <span className={`grid size-[52px] shrink-0 place-items-center rounded-[16px] ${tint}`}>
        <svg
          aria-hidden
          viewBox="0 0 24 24"
          className="size-[26px]"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d={icon} />
        </svg>
      </span>
      <div>
        <h3 className="m-0 text-[17px] font-bold">{title}</h3>
        <p className={`${SUB} text-sm`}>{text}</p>
      </div>
    </div>
  );
}

function LangDot({ className, children }: { className: string; children: ReactNode }) {
  return (
    <span
      className={`grid size-[30px] place-items-center rounded-full text-[10px] font-bold shadow-[0_0_0_2px_var(--canvas)] ${className}`}
    >
      {children}
    </span>
  );
}

function Legend({ className, children }: { className: string; children: ReactNode }) {
  return (
    <span className="flex items-center gap-[7px]">
      <span className={`size-2.5 rounded-full ${className}`} />
      {children}
    </span>
  );
}

function ArrowIcon() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      className="size-[18px]"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
    >
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  );
}

function FlameIcon() {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className="size-[19px]" fill="var(--warning)">
      <path d="M12 21c-3.9 0-7-2.8-7-6.5 0-2.6 1.6-4.4 3-5.8.4 1.6 1.3 2.6 2.5 3.1C10.2 8.6 12 5.5 14 3c.6 2.6 2.1 4.3 3.4 6 .9 1.2 1.6 2.6 1.6 4.5 0 4.1-3.1 7.5-7 7.5z" />
    </svg>
  );
}
