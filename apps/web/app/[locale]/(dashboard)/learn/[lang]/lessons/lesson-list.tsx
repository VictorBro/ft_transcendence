import { getFormatter, getTranslations } from 'next-intl/server';
import {
  LESSON_GROUPS,
  LESSON_KINDS,
  LESSON_MINUTES,
  LESSON_SORTS,
  LESSON_STATUSES,
  LESSON_VIEWS,
  LessonQuerySchema,
  rowStatus,
  SORT_DIRECTIONS,
  THEMES,
  TOPICS,
  type CourseDay,
  type Language,
  type LessonCard,
  type LessonCounts,
  type LessonKind,
  type LessonPage,
  type LessonQuery,
  type LessonRowStatus,
  type LessonStatus,
  type Level,
} from '@ft/shared';

import { Link } from '@/i18n/navigation';
import { PRIMARY_BUTTON, SECONDARY_BUTTON } from '@/components/common/form';
import { Icon, KindIcon, MUTED } from '@/components/common/icons';
import { groupRows, lessonsHref, pathBlocks, previousDay } from '@/lib/lesson/list';
import { lessonPath } from '@/lib/lesson/lessons';

import { FoldDetails } from './fold-details';

// The course home's look (today.tsx) and the form fields' (components/common/form.tsx).
const HEADING = `text-[13px] font-medium ${MUTED}`;
/** The small capitals over each block of the filters and over the lessons to resume. */
const EYEBROW = 'text-xs font-semibold tracking-[0.08em] text-ink/60 uppercase';
const TEXT_LINK =
  'inline-flex min-h-11 items-center text-sm font-medium text-accent underline-offset-4 hover:underline';
/** Success as text on its soft fill: mixed with ink to read at 4.5:1. */
const SUCCESS_TEXT = 'text-[color-mix(in_oklab,var(--success)_60%,var(--ink))]';
/** A field of the toolbar: a rounded box of one height, with the accent's ring on focus. */
const FIELD =
  'h-[46px] rounded-[14px] bg-surface shadow-raised transition-shadow focus-within:shadow-[inset_0_0_0_1px_var(--accent),0_0_0_4px_var(--accent-soft)]';
/** A choice of the filter panel: a row like the topics' and themes' buttons. */
const RAIL_FIELD =
  'min-h-11 w-full rounded-row bg-fill-2 transition-colors hover:bg-fill-3 focus-within:shadow-[inset_0_0_0_1px_var(--accent)]';

/** The class that sets --kind, which bg-kind, text-kind and kind-band read (globals.css). */
const KIND_CLASS: Record<LessonKind, string> = {
  grammar: 'kind-grammar',
  vocabulary: 'kind-vocabulary',
  functions: 'kind-functions',
  reading: 'kind-reading',
};

/** The pill of each status on a card: a started lesson takes its kind's colour. */
const STATUS_PILL: Record<LessonRowStatus, string> = {
  failed: 'bg-kind/15 text-kind',
  todo: 'bg-fill-2 text-ink/80',
  done: `bg-success-soft ${SUCCESS_TEXT}`,
  soon: 'text-ink/70',
};
const STATUS_DOT: Record<LessonRowStatus, string> = {
  failed: 'bg-warning',
  todo: 'bg-fill-3',
  done: 'bg-success',
  soon: 'border-[1.5px] border-dashed border-ink/40',
};

/** The view with no filter, in the same layout: where Reset and Clear filters go. */
const DEFAULTS = LessonQuerySchema.parse({});
export const clearedHref = (lang: Language, query: LessonQuery) =>
  lessonsHref(lang, { ...DEFAULTS, view: query.view });

/** The one status the Progress radios show checked, or '' for all the open lessons. */
export const progressValue = (query: LessonQuery): LessonStatus | '' =>
  query.status.length === 1 ? (query.status[0] as LessonStatus) : '';

/** A course day is a calendar date: formatted in UTC, it never moves by a day. */
async function dayFormatter(): Promise<(day: CourseDay) => string> {
  const format = await getFormatter();
  return (day) =>
    format.dateTime(new Date(`${day}T00:00:00Z`), { dateStyle: 'medium', timeZone: 'UTC' });
}

/** A kind's icon in its tinted square: `className` sizes the square, `icon` the drawing. */
function KindSquare({
  kind,
  className,
  icon,
}: {
  kind: LessonKind;
  className: string;
  icon: string;
}) {
  return (
    <span
      aria-hidden
      className={`${KIND_CLASS[kind]} flex shrink-0 items-center justify-center bg-kind/15 text-kind ${className}`}
    >
      <KindIcon kind={kind} className={icon} />
    </span>
  );
}

/** What the level holds, before any filter: per kind the open lessons and those still coming. */
export type LevelOverview = {
  level: Level;
  levelTotal: number;
  open: number;
  passed: number;
  soon: number;
  openByKind: Record<LessonKind, number>;
  soonByKind: Record<LessonKind, number>;
};

/**
 * The page's head: the way back to the course, the level, how many lessons
 * are open now, and the level's lessons as one bar cut by kind, which is
 * also the legend of the kinds' colours.
 */
export async function LessonsOverview({
  lang,
  overview,
}: {
  lang: Language;
  overview: LevelOverview;
}) {
  const t = await getTranslations('Lessons');
  const kinds = await getTranslations('LessonKinds');
  const languageName = await getTranslations('Languages');
  const total = (kind: LessonKind) => overview.openByKind[kind] + overview.soonByKind[kind];
  const all = Math.max(
    1,
    LESSON_KINDS.reduce((sum, kind) => sum + total(kind), 0),
  );

  return (
    <section className="flex flex-wrap items-end justify-between gap-x-8 gap-y-5">
      <div className="flex flex-col gap-1.5">
        <Link
          href={`/learn/${lang}`}
          className="inline-flex min-h-11 items-center gap-1 self-start text-sm font-medium text-accent hover:text-accent-press lg:min-h-8"
        >
          <Icon name="arrowRight" className="size-4 rotate-180" strokeWidth={2} />
          {languageName(lang)}
        </Link>
        <h1 className="text-[36px] leading-none font-bold tracking-[-0.03em] sm:text-[48px]">
          {t('headingLevel', { level: overview.level })}
        </h1>
        <p className={`pt-1 text-[15px] ${MUTED}`}>
          {t.rich(overview.soon === 0 ? 'openOnly' : 'openNow', {
            open: overview.open,
            soon: overview.soon,
            b: (chunks) => <b className="font-semibold text-ink">{chunks}</b>,
          })}
        </p>
      </div>

      <div className="flex w-full flex-col gap-2.5 sm:max-w-[32.5rem] sm:flex-[0_1_32.5rem]">
        <p className={`flex justify-between gap-4 text-[13px] tabular-nums ${MUTED}`}>
          <span>{t('levelTotal', { count: overview.levelTotal, level: overview.level })}</span>
          <span>{t('levelPassed', { count: overview.passed })}</span>
        </p>
        <div aria-hidden className="flex h-2.5 gap-[3px] overflow-hidden rounded-full">
          {LESSON_KINDS.map((kind) => (
            <span
              key={kind}
              className={`${KIND_CLASS[kind]} bg-kind/85`}
              style={{ width: `${(total(kind) / all) * 100}%` }}
            />
          ))}
        </div>
        <ul
          aria-label={t('kindsLegend')}
          className="flex flex-wrap gap-x-4.5 gap-y-1 text-[13px] text-ink/80"
        >
          {LESSON_KINDS.map((kind) => (
            <li key={kind} className="flex items-center gap-1.5">
              <span aria-hidden className={`${KIND_CLASS[kind]} size-2 rounded-[3px] bg-kind`} />
              {kinds(kind)}
              <span className="text-ink/55 tabular-nums">{total(kind)}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/**
 * The lessons started and not passed yet, last finished first, as big cards
 * that say how far the learner got. Left out while there is none.
 */
export async function ResumeLessons({ cards, lang }: { cards: LessonCard[]; lang: Language }) {
  if (cards.length === 0) return null;
  const t = await getTranslations('Lessons');
  const kinds = await getTranslations('LessonKinds');

  return (
    <section aria-labelledby="resume-heading" className="flex flex-col gap-3">
      <h2 id="resume-heading" className={`${EYEBROW} text-[13px]`}>
        {t('resumeHeading')}
      </h2>
      <ul className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,320px),1fr))] gap-3.5">
        {cards.map((card) => (
          <li key={card.id} className="flex">
            <Link
              href={lessonPath(lang, card.id)}
              prefetch={false}
              className={`${KIND_CLASS[card.kind]} kind-fade flex w-full flex-wrap items-center gap-x-4.5 gap-y-3 rounded-card px-5 py-4.5 shadow-raised transition-[translate,box-shadow] hover:-translate-y-0.5 hover:shadow-float focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent`}
            >
              <KindSquare kind={card.kind} className="size-14 rounded-[16px]" icon="size-7" />
              <span className="flex min-w-0 flex-1 basis-40 flex-col gap-2">
                <span className="text-[12.5px] font-semibold text-kind">
                  {kinds(card.kind)} · {t('lessonNumber', { number: card.position })}
                </span>
                <span lang={lang} className="text-lg leading-tight font-bold">
                  {card.title}
                </span>
                <span aria-hidden className="h-1.5 overflow-hidden rounded-full bg-fill-2">
                  <span
                    className="block h-full rounded-full bg-kind"
                    style={{ width: `${Math.max(card.score ?? 0, 4)}%` }}
                  />
                </span>
              </span>
              <span className="shrink-0 rounded-[12px] bg-ink px-4 py-3 text-sm font-bold text-bg tabular-nums">
                {t('resume', { score: card.score ?? 0 })}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * The kinds as a 2 × 2 of tiles, each a real checkbox laid over its tile:
 * the form sends the key once per box, which LessonQuerySchema reads like a
 * comma list. A checked tile takes its kind's colour.
 *
 * `open` is how many lessons the list would have with that box (#223). A box
 * that would give 0 lessons is disabled, unless it is already checked: it
 * must stay uncheckable. Both come from the server render, so this works
 * without JavaScript. With it, an older view landing can disable a box the
 * learner just checked: LiveForm reads the boxes themselves, not FormData,
 * so that box is still sent.
 */
async function KindTiles({
  query,
  counts,
  totals,
}: {
  query: LessonQuery;
  counts: LessonCounts;
  totals: Record<LessonKind, number>;
}) {
  const t = await getTranslations('Lessons');
  const kinds = await getTranslations('LessonKinds');

  return (
    <fieldset className="min-w-0">
      <legend className={`${EYEBROW} mb-2.5`}>{t('lessonType')}</legend>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-2">
        {LESSON_KINDS.map((kind) => {
          const isChecked = query.kind.includes(kind);
          return (
            <label
              key={kind}
              className={`${KIND_CLASS[kind]} relative flex min-h-16 cursor-pointer items-center gap-2.5 rounded-[16px] bg-fill-1 p-2.5 shadow-[inset_0_0_0_1px_var(--hairline)] transition-[background-color,box-shadow] select-none hover:bg-fill-2 has-checked:kind-band has-checked:shadow-[inset_0_0_0_1.5px_var(--kind)] has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent has-disabled:cursor-not-allowed has-disabled:opacity-45 has-disabled:hover:bg-fill-1`}
            >
              <input
                type="checkbox"
                name="kind"
                value={kind}
                defaultChecked={isChecked}
                disabled={counts.kind[kind] === 0 && !isChecked}
                className="absolute inset-0 m-0 cursor-pointer appearance-none rounded-[16px] opacity-0 disabled:cursor-not-allowed"
              />
              <KindSquare kind={kind} className="size-8 rounded-[10px]" icon="size-[18px]" />
              <span className="flex min-w-0 flex-col gap-1">
                <span className="text-[13px] leading-tight font-semibold hyphens-auto">
                  {kinds(kind)}
                </span>
                <span className="text-xs text-ink/60 tabular-nums">
                  {t('kindOpen', { open: counts.kind[kind], total: totals[kind] })}
                </span>
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

/**
 * Where the learner is in each lesson, as radios: all the open lessons, or
 * one status. Each says how many lessons the list would have with it (#223),
 * and one at 0 is disabled unless it is the one checked.
 */
async function ProgressRadios({ query, counts }: { query: LessonQuery; counts: LessonCounts }) {
  const t = await getTranslations('Lessons');
  const checked = progressValue(query);
  const options: { value: LessonStatus | ''; label: string; count: number }[] = [
    {
      value: '',
      label: t('progressAll'),
      count: LESSON_STATUSES.reduce((sum, status) => sum + counts.status[status], 0),
    },
    ...LESSON_STATUSES.map((status) => ({
      value: status,
      label: t(`progressLabels.${status}`),
      count: counts.status[status],
    })),
  ];

  return (
    <fieldset className="min-w-0">
      <legend className={`${EYEBROW} mb-2`}>{t('progress')}</legend>
      <div className="grid grid-cols-2 gap-1 sm:grid-cols-4 lg:grid-cols-1">
        {options.map((option) => {
          const isChecked = checked === option.value;
          return (
            <label
              key={option.value}
              className="group/radio relative flex min-h-10 cursor-pointer items-center gap-3 rounded-row px-3 text-[14.5px] font-medium text-ink/75 transition-colors select-none hover:bg-fill-1 has-checked:bg-fill-2 has-checked:text-ink has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent has-disabled:cursor-not-allowed has-disabled:opacity-45 has-disabled:hover:bg-transparent"
            >
              <input
                type="radio"
                name="status"
                value={option.value}
                defaultChecked={isChecked}
                disabled={option.count === 0 && !isChecked}
                className="absolute inset-0 m-0 cursor-pointer appearance-none rounded-row opacity-0 disabled:cursor-not-allowed"
              />
              <span
                aria-hidden
                className="grid size-4 shrink-0 place-items-center rounded-full shadow-[inset_0_0_0_2px_var(--ring)] group-has-checked/radio:shadow-[inset_0_0_0_2px_var(--accent)]"
              >
                <span className="size-1.5 rounded-full group-has-checked/radio:bg-accent" />
              </span>
              <span className="min-w-0 flex-1 truncate">{option.label}</span>
              <span className="text-[13px] text-ink/55 tabular-nums">{option.count}</span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

/**
 * The filters: the kinds as tiles, the progress as radios, then the topics
 * and themes. From lg a panel beside the lessons; on a phone above them, the
 * topics and themes waiting in the Filters sheet.
 */
export async function FilterRail({
  lang,
  query,
  counts,
  totals,
}: {
  lang: Language;
  query: LessonQuery;
  counts: LessonCounts;
  totals: Record<LessonKind, number>;
}) {
  const t = await getTranslations('Lessons');

  return (
    // From lg it stays put under the header while the lessons scroll by,
    // sticky in the page's pane. The pane's top padding (--shell-top, the bar
    // and 20px) already counts toward `top`, so 8px more leaves 28px under
    // the bar: the gap between the panel and the lessons (gap-7). At most the
    // window less the bar and what follows the lessons, so it never runs
    // under the bar at the end of the list: taller, on a short window, it
    // scrolls inside, with no bar.
    <div className="flex min-w-0 flex-col gap-5 lg:sticky lg:top-2 lg:max-h-[calc(100dvh-var(--shell-top)-5.5rem)] lg:gap-5 lg:overflow-y-auto lg:overscroll-contain lg:rounded-[22px] lg:bg-surface lg:p-5 lg:shadow-raised lg:scrollbar-none">
      <div className="flex items-center justify-between max-lg:hidden">
        <p className="text-base font-bold">{t('filters')}</p>
        <Link href={clearedHref(lang, query)} className={`${TEXT_LINK} lg:min-h-9`}>
          {t('reset')}
        </Link>
      </div>
      <KindTiles query={query} counts={counts} totals={totals} />
      <ProgressRadios query={query} counts={counts} />
      <LessonFilters query={query} counts={counts} />
    </div>
  );
}

/** One box of a fold: `count` is how many lessons the list would have with it (#223). */
type Choice = {
  value: string;
  label: string;
  count: number;
};

/**
 * The boxes of a fold. In the phone's sheet, chips; from lg, the rows of a
 * menu, each with a box that fills with the accent when checked and its
 * count at the end. A box at 0 is disabled unless checked, as the tiles are.
 */
function MenuChoices({
  name,
  checked,
  options,
}: {
  name: string;
  checked: string[];
  options: Choice[];
}) {
  return (
    <>
      {options.map((option) => {
        const isChecked = checked.includes(option.value);
        return (
          <label
            key={option.value}
            className="group/opt relative inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-2 rounded-full bg-surface px-3.5 text-[13px] font-medium whitespace-nowrap text-ink shadow-raised transition-colors select-none has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent has-disabled:cursor-not-allowed has-disabled:opacity-40 max-lg:has-checked:bg-ink max-lg:has-checked:text-bg max-lg:has-checked:shadow-none lg:flex lg:min-h-9 lg:min-w-0 lg:rounded-[10px] lg:bg-transparent lg:px-2.5 lg:shadow-none lg:hover:bg-fill-2 lg:has-disabled:hover:bg-transparent"
          >
            <input
              type="checkbox"
              name={name}
              value={option.value}
              defaultChecked={isChecked}
              disabled={option.count === 0 && !isChecked}
              className="absolute inset-0 m-0 cursor-pointer appearance-none rounded-full opacity-0 disabled:cursor-not-allowed"
            />
            <span
              aria-hidden
              className="hidden size-4 shrink-0 place-items-center rounded-[5px] text-on-accent shadow-[inset_0_0_0_1.5px_var(--ring)] group-has-checked/opt:bg-accent group-has-checked/opt:shadow-none lg:grid"
            >
              <Icon
                name="check"
                className="size-3 opacity-0 group-has-checked/opt:opacity-100"
                strokeWidth={3}
              />
            </span>
            <span className="lg:truncate">{option.label}</span>
            <span className="text-xs tabular-nums opacity-70 lg:ml-auto">{option.count}</span>
          </label>
        );
      })}
    </>
  );
}

/** A long list of boxes, folded: in the phone's sheet a fold, from lg a menu. */
function Fold({
  title,
  name,
  checked,
  options,
}: {
  title: string;
  name: string;
  checked: string[];
  options: Choice[];
}) {
  return (
    // From lg a menu: the summary is a button as wide as the panel, the boxes
    // open in a card under it, over the lessons (FoldDetails closes it on a
    // click outside or Escape).
    <FoldDetails checked={checked.length > 0} className="group/fold relative min-w-0">
      <summary
        className={`${HEADING} flex min-h-11 cursor-pointer list-none items-center gap-1.5 select-none lg:rounded-row lg:bg-fill-2 lg:px-3.5 lg:text-[14.5px] lg:font-normal lg:text-ink lg:transition-colors lg:hover:bg-fill-3 lg:group-open/fold:bg-fill-3 [&::-webkit-details-marker]:hidden`}
      >
        <span className="lg:truncate">{title}</span>
        {checked.length > 0 ? (
          <span className="rounded-full bg-ink px-1.5 text-xs font-semibold text-bg tabular-nums">
            {checked.length}
          </span>
        ) : null}
        <Icon
          name="chevronDown"
          className="size-4 shrink-0 transition-transform group-open/fold:rotate-180 motion-reduce:transition-none lg:ml-auto lg:text-ink-2"
          strokeWidth={2.2}
        />
      </summary>
      {/* Open in the panel, under its button: a menu over the lessons would
          be cut off by the panel, which scrolls on a short window. */}
      <fieldset className="flex flex-wrap gap-2 pt-2 pb-1 lg:mt-1.5 lg:grid lg:max-h-64 lg:grid-cols-1 lg:gap-0.5 lg:overflow-y-auto lg:overscroll-contain lg:rounded-[14px] lg:bg-fill-1 lg:p-1">
        <legend className="sr-only">{title}</legend>
        <MenuChoices name={name} checked={checked} options={options} />
      </fieldset>
    </FoldDetails>
  );
}

/**
 * The topics and themes. From lg the last block of the filter panel, two
 * menus. On a phone they are a sheet over the page, opened by the #filters
 * link: :target needs no JavaScript, and LiveForm keeps the hash while the
 * list updates.
 */
async function LessonFilters({ query, counts }: { query: LessonQuery; counts: LessonCounts }) {
  const t = await getTranslations('Lessons');
  const topics = await getTranslations('Topics');
  const themes = await getTranslations('Themes');
  const options = <T extends string>(
    values: readonly T[],
    label: (value: T) => string,
    count: Record<T, number>,
  ) => values.map((value) => ({ value, label: label(value), count: count[value] }));

  return (
    <aside
      id="filters"
      aria-label={t('filters')}
      className="max-lg:hidden max-lg:target:fixed max-lg:target:inset-0 max-lg:target:z-[60] max-lg:target:flex max-lg:target:flex-col max-lg:target:justify-end max-lg:target:bg-black/35"
    >
      <p aria-hidden className={`${EYEBROW} mb-2 max-lg:hidden`}>
        {t('refine')}
      </p>
      <div className="flex flex-col gap-3 max-lg:max-h-[85dvh] max-lg:overflow-y-auto max-lg:overscroll-contain max-lg:rounded-t-window max-lg:bg-surface max-lg:px-5 max-lg:pt-5 max-lg:pb-[calc(20px+var(--sab))] max-lg:shadow-float lg:gap-2">
        <div className="flex items-center justify-between lg:hidden">
          <h2 className="text-lg font-semibold">{t('filters')}</h2>
          <a href="#" className={TEXT_LINK}>
            {t('close')}
          </a>
        </div>

        <Fold
          title={t('topics')}
          name="topic"
          checked={query.topic}
          options={options(TOPICS, (x) => topics(x), counts.topic)}
        />
        <Fold
          title={t('themes')}
          name="theme"
          checked={query.theme}
          options={options(THEMES, (x) => themes(x), counts.theme)}
        />
        <Select
          label={t('group')}
          className={`${RAIL_FIELD} pr-9 pl-3.5 lg:text-[14.5px]`}
          name="group"
          value={query.group}
          options={LESSON_GROUPS.map((group) => ({ value: group, label: t(`groups.${group}`) }))}
        />

        {/* A submit, so the sheet applies its boxes without JavaScript; with it, LiveForm only closes the sheet.
            "?": a GET form keeps the page's #filters, which would leave the sheet open. */}
        <div className="flex flex-col lg:hidden">
          <button type="submit" formAction="?" data-close-sheet className={PRIMARY_BUTTON}>
            {t('showResults')}
          </button>
        </div>
      </div>
    </aside>
  );
}

/**
 * A choice as one box: its name, then its value, then a chevron of ours (the
 * browser's is dropped: each browser drew it elsewhere). The toolbar's has a
 * fixed width from sm, wide enough for the longest label in any language,
 * so the row holds still when the language changes; the select fills what
 * is left and truncates past it.
 */
function Select({
  label,
  name,
  value,
  options,
  className,
}: {
  label: string;
  name: string;
  value: string;
  options: { value: string; label: string }[];
  /** Its box: shape, fill and width. */
  className: string;
}) {
  return (
    <label
      className={`relative flex min-w-0 cursor-pointer items-center gap-2 text-sm ${className}`}
    >
      <span className="shrink-0 text-[13px] text-ink-2">{label}</span>
      {/* Not keyed on its value: a new node would drop the focus. LiveForm moves its default. */}
      <select
        name={name}
        defaultValue={value}
        className="h-full min-w-0 flex-1 cursor-pointer appearance-none truncate bg-transparent font-medium text-ink outline-none"
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      <Icon
        name="chevronDown"
        className="pointer-events-none absolute top-1/2 right-3.5 size-4 -translate-y-1/2 text-ink-2"
        strokeWidth={2.2}
      />
    </label>
  );
}

/** Grid or list, as two radios drawn as one segmented control. */
async function ViewToggle({ query }: { query: LessonQuery }) {
  const t = await getTranslations('Lessons');
  const label = { grid: t('viewGrid'), list: t('viewList') } as const;

  return (
    <fieldset className="flex h-[46px] shrink-0 gap-0.5 rounded-[14px] bg-surface p-1 shadow-raised">
      <legend className="sr-only">{t('view')}</legend>
      {LESSON_VIEWS.map((view) => (
        <label
          key={view}
          className="relative grid w-11 cursor-pointer place-items-center rounded-[10px] text-ink/60 transition-colors hover:text-ink has-checked:bg-fill-3 has-checked:text-ink has-focus-visible:outline-2 has-focus-visible:outline-offset-1 has-focus-visible:outline-accent"
        >
          <input
            type="radio"
            name="view"
            value={view}
            defaultChecked={query.view === view}
            className="absolute inset-0 m-0 cursor-pointer appearance-none rounded-[10px] opacity-0"
          />
          <Icon name={view} className="size-[18px]" />
          <span className="sr-only">{label[view]}</span>
        </label>
      ))}
    </fieldset>
  );
}

/**
 * One row, as in the design: the search, one sort (its key and direction
 * together) and the view; on a phone the Filters button too. The group is
 * in the filter panel.
 */
export async function LessonToolbar({ query }: { query: LessonQuery }) {
  const t = await getTranslations('Lessons');
  const folded = query.topic.length + query.theme.length;
  const orders = LESSON_SORTS.flatMap((sort) =>
    SORT_DIRECTIONS.map((dir) => ({
      value: `${sort}:${dir}`,
      label: t(`orders.${sort}.${dir}`),
    })),
  );

  return (
    <div className="flex flex-wrap items-center gap-2.5">
      <label className={`${FIELD} flex min-w-0 flex-[1_1_14rem] items-center gap-2.5 px-3.5`}>
        <Icon name="search" className="size-[18px] shrink-0 text-ink/60" strokeWidth={2} />
        <span className="sr-only">{t('search')}</span>
        <input
          type="search"
          name="q"
          defaultValue={query.q}
          placeholder={t('searchPlaceholder')}
          className="min-w-0 flex-1 bg-transparent text-[15px] text-ink outline-none placeholder:text-ink/55"
        />
      </label>
      <Select
        label={t('sort')}
        className={`${FIELD} pr-9 pl-3.5 max-sm:flex-1 sm:w-[16.5rem]`}
        name="order"
        value={`${query.sort}:${query.dir}`}
        options={orders}
      />
      <ViewToggle query={query} />
      <div className="lg:hidden">
        <a href="#filters" className={`${SECONDARY_BUTTON} min-h-11`}>
          {folded === 0 ? t('filters') : t('filtersCount', { count: folded })}
        </a>
      </div>
      {/* Only without JavaScript: with it, LiveForm applies every change. */}
      <noscript>
        <button type="submit" className={PRIMARY_BUTTON}>
          {t('apply')}
        </button>
      </noscript>
    </div>
  );
}

/**
 * How many lessons, then the active filters as chips, each a link to the
 * same view without it, so they work without JavaScript, then Clear filters
 * (left to the empty state when nothing matches).
 */
export async function ActiveFilters({
  lang,
  query,
  total,
}: {
  lang: Language;
  query: LessonQuery;
  total: number;
}) {
  const t = await getTranslations('Lessons');
  const kinds = await getTranslations('LessonKinds');
  const topics = await getTranslations('Topics');
  const themes = await getTranslations('Themes');
  const without = (patch: Partial<LessonQuery>) =>
    lessonsHref(lang, { ...query, ...patch, page: 1 });
  const chips = [
    ...(query.q === '' ? [] : [{ label: `“${query.q}”`, href: without({ q: '' }) }]),
    ...query.status.map((value) => ({
      label: t(`progressLabels.${value as LessonStatus}`),
      href: without({ status: query.status.filter((v) => v !== value) }),
    })),
    ...query.kind.map((value) => ({
      label: kinds(value),
      href: without({ kind: query.kind.filter((v) => v !== value) }),
    })),
    ...query.topic.map((value) => ({
      label: topics(value),
      href: without({ topic: query.topic.filter((v) => v !== value) }),
    })),
    ...query.theme.map((value) => ({
      label: themes(value),
      href: without({ theme: query.theme.filter((v) => v !== value) }),
    })),
  ];

  return (
    <div className="flex min-h-11 flex-wrap items-center gap-x-3 gap-y-2">
      <p role="status" className="text-[15px] font-bold tabular-nums">
        {t('count', { count: total })}
      </p>
      {chips.length === 0 ? null : (
        <ul aria-label={t('activeFilters')} className="flex flex-wrap items-center gap-2">
          {chips.map((chip) => (
            <li key={chip.href}>
              <Link
                href={chip.href}
                aria-label={t('removeFilter', { label: chip.label })}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-fill-2 pr-2.5 pl-3 text-[13px] font-medium text-ink transition-colors hover:bg-fill-3 lg:min-h-8"
              >
                {chip.label}
                <Icon name="close" className="size-3.5 text-ink/60" strokeWidth={2.5} />
              </Link>
            </li>
          ))}
          {total === 0 ? null : (
            <li>
              <Link href={clearedHref(lang, query)} className={`${TEXT_LINK} lg:min-h-8`}>
                {t('clear')}
              </Link>
            </li>
          )}
        </ul>
      )}
    </div>
  );
}

/** Nothing matches: say so, and offer the way back to every open lesson. */
export async function NoLessons({ lang, query }: { lang: Language; query: LessonQuery }) {
  const t = await getTranslations('Lessons');

  return (
    <div className="flex flex-col items-center gap-3 rounded-card bg-surface px-6 py-10 text-center shadow-raised">
      <p className="text-base font-semibold">{t('empty')}</p>
      <p className={`text-sm ${MUTED}`}>{t('emptyHint')}</p>
      <Link href={clearedHref(lang, query)} className={`${PRIMARY_BUTTON} mt-1`}>
        {t('clear')}
      </Link>
    </div>
  );
}

/** A card's status: its words, or its best score once it has one, the words then for screen readers. */
async function StatusPill({ card }: { card: LessonCard }) {
  const t = await getTranslations('Lessons');
  const statuses = await getTranslations('LessonStatus');
  const status = rowStatus(card);
  const scored = card.ready && card.score !== null;

  return (
    <span
      className={`shrink-0 rounded-chip px-2 py-1 text-xs font-semibold tabular-nums ${STATUS_PILL[status]}`}
    >
      {scored ? (
        <>
          <span className="sr-only">
            {statuses(status)}, {t('bestScore')}:{' '}
          </span>
          {card.score}%
        </>
      ) : (
        statuses(status)
      )}
    </span>
  );
}

const CARD_LINK =
  'transition-[translate,box-shadow] hover:-translate-y-0.5 hover:shadow-float focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent';

/**
 * One lesson as a card: its kind as a coloured band with its icon and the
 * lesson's number, the title in the course language, then the kind and the
 * time beside its status, and a thin bar of its best score once started.
 * Ready, the whole card links to the lesson page (#146); not ready, it is a
 * faded card with no link.
 */
async function LessonTile({ card, lang }: { card: LessonCard; lang: Language }) {
  const course = await getTranslations('Course');
  const kinds = await getTranslations('LessonKinds');

  const content = (
    <>
      <span className="kind-band flex items-center justify-between px-3.5 py-3">
        <KindSquare kind={card.kind} className="size-[38px] rounded-[11px]" icon="size-[21px]" />
        <span className="text-[13px] font-semibold text-kind tabular-nums">
          {String(card.position).padStart(2, '0')}
        </span>
      </span>
      <span className="flex flex-1 flex-col gap-3 px-4 pt-3.5 pb-4">
        <span lang={lang} className="line-clamp-3 flex-1 text-base leading-[1.3] font-semibold">
          {card.title}
        </span>
        <span className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5">
          <span className={`text-[12.5px] ${MUTED}`}>
            {kinds(card.kind)} · {course('lessonMinutes', { minutes: LESSON_MINUTES })}
          </span>
          <StatusPill card={card} />
        </span>
      </span>
      {card.ready && card.score !== null ? (
        <span
          aria-hidden
          className="absolute bottom-0 left-0 h-[3px] bg-kind"
          style={{ width: `${Math.max(card.score, 4)}%` }}
        />
      ) : null}
    </>
  );
  const tile = `${KIND_CLASS[card.kind]} relative flex min-h-48 w-full flex-col overflow-hidden rounded-[18px] bg-surface shadow-raised`;

  return (
    <li data-lesson={card.id} className="flex">
      {card.ready ? (
        // No prefetch: a card the learner only sees is not a lesson opened.
        <Link href={lessonPath(lang, card.id)} prefetch={false} className={`${tile} ${CARD_LINK}`}>
          {content}
        </Link>
      ) : (
        <div className={`${tile} opacity-60`}>{content}</div>
      )}
    </li>
  );
}

/** The same lesson as one row of the list: number, icon, title, kind, time and status. */
async function LessonLine({ card, lang }: { card: LessonCard; lang: Language }) {
  const course = await getTranslations('Course');
  const kinds = await getTranslations('LessonKinds');

  const content = (
    <>
      <span className="w-7 shrink-0 text-[13px] text-ink/55 tabular-nums">
        {String(card.position).padStart(2, '0')}
      </span>
      <KindSquare kind={card.kind} className="size-[34px] rounded-[10px]" icon="size-[18px]" />
      <span lang={lang} className="min-w-0 flex-1 truncate text-[15px] font-semibold">
        {card.title}
      </span>
      <span className={`w-40 shrink-0 truncate text-[13px] max-md:hidden ${MUTED}`}>
        {kinds(card.kind)}
      </span>
      <span className={`w-16 shrink-0 text-[13px] max-sm:hidden ${MUTED}`}>
        {course('lessonMinutes', { minutes: LESSON_MINUTES })}
      </span>
      <span className="flex w-28 shrink-0 justify-end max-sm:w-auto">
        <StatusPill card={card} />
      </span>
    </>
  );
  const line = `${KIND_CLASS[card.kind]} flex min-h-14 w-full items-center gap-4 px-4 py-2.5`;

  return (
    <li data-lesson={card.id} className="flex">
      {card.ready ? (
        <Link
          href={lessonPath(lang, card.id)}
          prefetch={false}
          className={`${line} transition-colors hover:bg-fill-1 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent`}
        >
          {content}
        </Link>
      ) : (
        <div className={`${line} opacity-60`}>{content}</div>
      )}
    </li>
  );
}

/**
 * The lessons in blocks, each under its heading, as cards or as rows. The
 * default view (no group, lesson order) splits the page in what to do now
 * and what is done. A chosen group follows the API's order: a heading goes
 * before the first lesson of the page and wherever the group changes. A
 * chosen sort with no group keeps its order, in one block.
 */
export async function LessonRows({
  page,
  lang,
  query,
}: {
  page: LessonPage;
  lang: Language;
  query: LessonQuery;
}) {
  const formatDay = await dayFormatter();
  const t = await getTranslations('Lessons');
  const statuses = await getTranslations('LessonStatus');
  const kinds = await getTranslations('LessonKinds');
  const { group } = query;
  const path = group === 'none' && query.sort === 'position';
  const runs = path ? pathBlocks(page.items) : groupRows(page.items, group);
  // For day, the key is a course day, or todo and soon for rows with none.
  const header = (key: string) => {
    if (path) return t(`blocks.${key as 'now' | 'done' | 'soon'}`);
    if (group === 'status' || key === 'todo' || key === 'soon') return statuses(key);
    if (group === 'kind') return kinds(key);
    if (key === page.day) return t('today');
    if (key === previousDay(page.day)) return t('yesterday');
    return formatDay(key);
  };
  // The status's dot before a block of the default view or a status group.
  const dot = (key: string): string | null => {
    if (path) return STATUS_DOT[key === 'now' ? 'todo' : (key as 'done' | 'soon')];
    return group === 'status' ? STATUS_DOT[key as LessonRowStatus] : null;
  };
  const list = query.view === 'list';

  return (
    // Fades while LiveForm's transition renders the next view.
    <div className="flex flex-col gap-6 transition-opacity group-data-pending:opacity-50 motion-reduce:transition-none">
      {runs.map((run) => (
        <section key={run.key} className="flex flex-col gap-3">
          {!path && group === 'none' ? null : (
            <h2 className={`${HEADING} flex items-center gap-1.5`}>
              {dot(run.key) === null ? null : (
                <span aria-hidden className={`size-2 rounded-full ${dot(run.key)}`} />
              )}
              {header(run.key)}
            </h2>
          )}
          {list ? (
            <ol className="flex flex-col divide-y-[0.5px] divide-hairline overflow-hidden rounded-[18px] bg-surface shadow-raised">
              {run.cards.map((card) => (
                <LessonLine key={card.id} card={card} lang={lang} />
              ))}
            </ol>
          ) : (
            <ol className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,164px),1fr))] gap-3.5 sm:grid-cols-[repeat(auto-fill,minmax(220px,1fr))]">
              {run.cards.map((card) => (
                <LessonTile key={card.id} card={card} lang={lang} />
              ))}
            </ol>
          )}
        </section>
      ))}
    </div>
  );
}

/** Numbered page links that keep every other param, with previous, next and the range shown. */
export async function LessonPager({
  page,
  lang,
  query,
}: {
  page: LessonPage;
  lang: Language;
  query: LessonQuery;
}) {
  const t = await getTranslations('Lessons');
  const last = Math.max(1, Math.ceil(page.total / page.pageSize));
  const from = (page.page - 1) * page.pageSize + 1;
  const to = from + page.items.length - 1;
  const href = (number: number) => lessonsHref(lang, { ...query, page: number });
  const box =
    'inline-flex min-h-11 min-w-11 items-center justify-center rounded-full px-3 text-sm font-medium transition-colors';
  const step = (number: number, label: string) =>
    number < 1 || number > last ? (
      <span className={`${box} text-ink/35`}>{label}</span>
    ) : (
      <Link href={href(number)} className={`${box} text-ink hover:bg-fill-2`}>
        {label}
      </Link>
    );

  return (
    <nav aria-label={t('pages')} className="flex flex-wrap items-center justify-between gap-3 pt-2">
      <p className={`text-sm ${MUTED}`}>{t('range', { from, to, total: page.total })}</p>
      {last > 1 ? (
        <div className="flex flex-wrap items-center gap-1">
          {step(page.page - 1, t('previous'))}
          {Array.from({ length: last }, (_, i) => i + 1).map((number) =>
            number === page.page ? (
              <span
                key={number}
                aria-current="page"
                className={`${box} bg-ink font-semibold text-bg`}
              >
                {number}
              </span>
            ) : (
              <Link
                key={number}
                href={href(number)}
                className={`${box} text-ink/70 hover:bg-fill-2 hover:text-ink`}
              >
                {number}
              </Link>
            ),
          )}
          {step(page.page + 1, t('next'))}
        </div>
      ) : null}
    </nav>
  );
}

/**
 * The lessons not written yet, out of the list: one panel at its foot that
 * says how many, and opens on how many of each kind. A details element, so
 * it opens without JavaScript.
 */
export async function ComingSoon({
  total,
  byKind,
}: {
  total: number;
  byKind: Record<LessonKind, number>;
}) {
  if (total === 0) return null;
  const t = await getTranslations('Lessons');
  const kinds = await getTranslations('LessonKinds');

  return (
    <details className="group/soon mt-2 rounded-[22px] bg-surface px-5.5 py-5 shadow-raised">
      <summary className="flex cursor-pointer list-none flex-wrap items-center gap-3.5 [&::-webkit-details-marker]:hidden">
        <span
          aria-hidden
          className="grid size-10 shrink-0 place-items-center rounded-[12px] bg-fill-2 text-ink/60"
        >
          <Icon name="lock" className="size-5" />
        </span>
        <span className="flex min-w-[13.75rem] flex-1 flex-col gap-0.5">
          <span className="text-base font-bold">{t('soonTitle', { count: total })}</span>
          <span className={`text-[13.5px] ${MUTED}`}>{t('soonText')}</span>
        </span>
        <span className="rounded-row bg-fill-2 px-4 py-2.5 text-sm font-semibold transition-colors hover:bg-fill-3">
          <span className="group-open/soon:hidden">{t('soonShow')}</span>
          <span className="hidden group-open/soon:inline">{t('soonHide')}</span>
        </span>
      </summary>
      <ul className="mt-4 grid grid-cols-[repeat(auto-fit,minmax(11rem,1fr))] gap-2.5">
        {LESSON_KINDS.map((kind) => (
          <li key={kind} className="flex items-center gap-3 rounded-[14px] bg-fill-1 px-3.5 py-3">
            <KindSquare
              kind={kind}
              className="size-[34px] rounded-[10px] opacity-70"
              icon="size-[18px]"
            />
            <span className="flex flex-col gap-0.5">
              <b className="text-lg leading-none tabular-nums">{byKind[kind]}</b>
              <span className={`text-[12.5px] ${MUTED}`}>{kinds(kind)}</span>
            </span>
          </li>
        ))}
      </ul>
    </details>
  );
}
