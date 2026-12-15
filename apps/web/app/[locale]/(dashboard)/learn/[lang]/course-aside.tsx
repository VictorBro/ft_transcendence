import type { ReactNode } from 'react';
import { getTranslations } from 'next-intl/server';
import {
  CHALLENGE_XP,
  LESSON_KINDS,
  type Challenge,
  type Language,
  type LessonKind,
  type Today,
  type Xp,
} from '@ft/shared';

import { Link } from '@/i18n/navigation';
import { Icon, MUTED, type IconName } from '@/components/common/icons';
import { ProgressRing } from '@/components/common/progress-ring';
import { achievementsPath } from '@/lib/gamification/achievements';

const CARD = 'rounded-card bg-surface shadow-raised';
const FOCUS = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent';

/**
 * The rank as a number in a ring that fills towards the next one, the XP
 * beside it, and a way to the achievements and their rules.
 */
export async function RankCard({ xp, lang }: { xp: Xp; lang: Language }) {
  const t = await getTranslations('Course');
  const g = await getTranslations('Gamification');

  return (
    <section aria-labelledby="rank-heading" className={`${CARD} flex items-center gap-4 p-4`}>
      <ProgressRing
        value={xp.total - xp.rankStart}
        max={xp.nextRankAt - xp.rankStart}
        label={g('rankBar')}
        size="size-16"
        stroke={9.5}
        color="text-ink"
      >
        <span className="text-[22px] font-bold tabular-nums">{xp.rank}</span>
      </ProgressRing>
      <div className="min-w-0 flex-1">
        <h2 id="rank-heading" className={`text-[13px] font-medium ${MUTED}`}>
          {t('rankTitle')}
        </h2>
        <p className="mt-0.5 text-xl font-bold tracking-[-0.02em] tabular-nums">
          <span className="sr-only">{g('rankRow', { rank: xp.rank })}, </span>
          {xp.total} <span className={`text-sm font-medium ${MUTED}`}>/ {xp.nextRankAt} XP</span>
        </p>
      </div>
      <Link
        href={achievementsPath(lang)}
        prefetch={false}
        aria-label={g('rules')}
        className={`press flex size-11 shrink-0 items-center justify-center rounded-full bg-fill-2 text-ink hover:bg-fill-3 lg:size-8 ${FOCUS}`}
      >
        <Icon name="chevronRight" className="size-4" strokeWidth={2} />
      </Link>
    </section>
  );
}

/**
 * The day's challenge, its rule beside a soft tile: green once done. A kind challenge
 * is a link to the lessons of that kind, grouped by status: a passed lesson
 * stays in the list, since redoing it meets the challenge too.
 */
export async function ChallengeCard({ challenge, lang }: { challenge: Challenge; lang: Language }) {
  const g = await getTranslations('Gamification');
  const kind = (LESSON_KINDS as readonly string[]).includes(challenge.code)
    ? (challenge.code as LessonKind)
    : null;
  const icon: IconName = kind ?? 'target';

  const body = (
    <>
      <span
        aria-hidden
        className={`flex size-11 shrink-0 items-center justify-center rounded-[14px] ${
          challenge.done ? 'bg-success-soft text-success' : 'bg-accent-soft text-accent'
        }`}
      >
        <Icon name={challenge.done ? 'check' : icon} className="size-[22px]" />
      </span>
      <span className="min-w-0 flex-1">
        <span className={`flex items-center gap-1.5 text-xs font-medium ${MUTED}`}>
          <span id="challenge-heading">{g('challengeHeading')}</span>
          {challenge.done ? (
            <span className="rounded-full bg-success-soft px-1.5 font-semibold text-success">
              {g('challengeDone')}
            </span>
          ) : null}
        </span>
        <span className="mt-0.5 block text-[15px] leading-snug font-semibold">
          {g(`challenges.${challenge.code}.rule`)}
        </span>
      </span>
      <span className="shrink-0 rounded-full bg-accent-soft px-2.5 py-1 text-[13px] font-semibold text-accent">
        {g('challengeXp', { xp: CHALLENGE_XP })}
      </span>
    </>
  );
  const box = `${CARD} flex items-center gap-3.5 p-4`;

  return (
    <section aria-labelledby="challenge-heading" data-done={challenge.done}>
      {kind === null ? (
        <div className={box}>{body}</div>
      ) : (
        <Link
          href={`/learn/${lang}/lessons?kind=${kind}&group=status`}
          prefetch={false}
          className={`${box} press ${FOCUS}`}
        >
          {body}
        </Link>
      )}
    </section>
  );
}

function Tile({
  icon,
  tile,
  value,
  unit,
  label,
}: {
  icon: IconName;
  tile: string;
  value: ReactNode;
  unit?: ReactNode;
  label: string;
}) {
  return (
    <li className="flex flex-col gap-1.5 rounded-[14px] bg-fill-1 p-3">
      <span className="flex items-center gap-2">
        <span
          aria-hidden
          className={`flex size-7 shrink-0 items-center justify-center rounded-[9px] ${tile}`}
        >
          <Icon name={icon} className="size-[15px]" strokeWidth={1.9} />
        </span>
        <span className="text-[22px] leading-none font-bold tracking-[-0.03em] tabular-nums">
          {value}
          {unit === undefined ? null : (
            <span className="text-sm font-medium text-ink/60">{unit}</span>
          )}
        </span>
      </span>
      <span className={`text-[13px] ${MUTED}`}>{label}</span>
    </li>
  );
}

/**
 * The level in four numbers: lessons attempted of the ready ones, passed of
 * those needed, the best streak in days, the lessons still to be written.
 */
export async function StatTiles({ today }: { today: Today }) {
  const t = await getTranslations('Course');
  const { progress, streak } = today;
  const empty = progress.total === 0;

  return (
    <ul aria-label={t('statsLabel')} className={`${CARD} grid grid-cols-2 gap-1.5 p-2`}>
      {empty ? null : (
        <>
          <Tile
            icon="target"
            tile="bg-accent-soft text-accent"
            value={progress.attempted}
            unit={`/${progress.total}`}
            label={t('statAttempted')}
          />
          <Tile
            icon="passed"
            tile="bg-success-soft text-success"
            value={progress.passed}
            unit={`/${progress.needed}`}
            label={t('statPassed')}
          />
        </>
      )}
      <Tile
        icon="flame"
        tile="bg-warning-soft text-warning"
        value={streak.best}
        unit={
          <>
            <span aria-hidden> {t('daysShort')}</span>
            <span className="sr-only"> {t('days', { count: streak.best })}</span>
          </>
        }
        label={t('statBestStreak')}
      />
      {progress.comingSoon > 0 ? (
        <Tile
          icon="clock"
          tile="bg-fill-2 text-ink/80"
          value={progress.comingSoon}
          label={t('statComingSoon')}
        />
      ) : null}
    </ul>
  );
}

/** The placement test, as a whole-card link at the foot of the column. */
export async function PlacementLink({ lang }: { lang: Language }) {
  const t = await getTranslations('Course');

  return (
    <Link
      href={`/learn/${lang}/placement`}
      className={`${CARD} group flex min-h-13 items-center gap-3 px-4 py-3 transition-shadow hover:shadow-float ${FOCUS}`}
    >
      <Icon name="target" className="size-5 shrink-0 text-accent" />
      <span className="flex-1 text-[15px] font-medium">{t('takePlacement')}</span>
      <Icon
        name="arrowRight"
        className="size-[18px] shrink-0 text-ink/50 transition-transform group-hover:translate-x-0.5"
        strokeWidth={2}
      />
    </Link>
  );
}
