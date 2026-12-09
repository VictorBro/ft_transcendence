import { getFormatter, getTranslations } from 'next-intl/server';
import {
  LESSON_GROUPS,
  LESSON_KINDS,
  LESSON_MINUTES,
  LESSON_ROW_STATUSES,
  LESSON_SORTS,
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
} from '@ft/shared';

import { Link } from '@/i18n/navigation';
import { PRIMARY_BUTTON, SECONDARY_BUTTON } from '@/components/form';
import { Icon, KIND_STYLE, MUTED } from '@/components/icons';
import { groupRows, lessonsHref, pathBlocks, previousDay } from '@/lib/lesson-list';
import { lessonPath } from '@/lib/lessons';

import { FoldDetails } from './fold-details';

// The course home's look (today.tsx) and the form fields' (components/form.tsx).
const HEADING = `text-[13px] font-medium ${MUTED}`;
/*
 * From lg the filters are one panel of rows: a label column of fixed width,
 * then four equal cells. Nothing in it is sized by its words, so switching
 * the interface language changes the text and moves nothing.
 */
const PANEL_ROW = 'lg:flex lg:items-center lg:gap-4 lg:px-4 lg:py-3';
const PANEL_LABEL = 'hidden shrink-0 text-[13px] font-medium text-ink-2 lg:block lg:w-28';
const PANEL_CELLS = 'contents lg:grid lg:min-w-0 lg:flex-1 lg:grid-cols-4 lg:gap-2';
const TEXT_LINK =
  'inline-flex min-h-11 items-center text-sm font-medium text-accent underline-offset-4 hover:underline';
/** Warning and success as text on their soft fill: mixed with ink to read at 4.5:1. */
const WARNING_TEXT = 'text-[color-mix(in_oklab,var(--warning)_55%,var(--ink))]';
const SUCCESS_TEXT = 'text-[color-mix(in_oklab,var(--success)_60%,var(--ink))]';

/** The pill of each status on a card: its colour, and its words or score beside. */
const STATUS_PILL: Record<LessonRowStatus, string> = {
  failed: `bg-warning-soft ${WARNING_TEXT}`,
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

/** A course day is a calendar date: formatted in UTC, it never moves by a day. */
async function dayFormatter(): Promise<(day: CourseDay) => string> {
  const format = await getFormatter();
  return (day) =>
    format.dateTime(new Date(`${day}T00:00:00Z`), { dateStyle: 'medium', timeZone: 'UTC' });
}

/** One box: `count` is how many lessons the list would have with it (#223). */
type Choice = {
  value: string;
  label: string;
  count: number;
  dot?: string;
};

/**
 * One list filter as a row of chips, each a real checkbox laid over its pill:
 * the form sends the key once per box, which LessonQuerySchema reads like a
 * comma list. A checked chip turns ink.
 *
 * A box that would give 0 lessons is disabled, unless it is already checked:
 * it must stay uncheckable. Both come from the server render, so this works
 * without JavaScript, where a disabled box is never checked. With it, an older
 * view landing can disable a box the learner just checked: LiveForm reads the
 * boxes themselves, not FormData, so that box is still sent.
 */
function Chips({ name, checked, options }: { name: string; checked: string[]; options: Choice[] }) {
  return (
    <>
      {options.map((option) => {
        const isChecked = checked.includes(option.value);
        return (
          <label
            key={option.value}
            className="relative inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-1.5 rounded-full bg-surface px-3.5 text-[13px] font-medium whitespace-nowrap text-ink shadow-raised transition-colors select-none has-checked:bg-ink has-checked:text-bg has-checked:shadow-none has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent has-disabled:cursor-not-allowed has-disabled:opacity-45 lg:min-h-9 lg:min-w-0 lg:bg-fill-2 lg:shadow-none lg:hover:bg-fill-3 lg:has-checked:bg-ink lg:has-disabled:hover:bg-fill-2"
          >
            <input
              type="checkbox"
              name={name}
              value={option.value}
              defaultChecked={isChecked}
              disabled={option.count === 0 && !isChecked}
              className="absolute inset-0 m-0 cursor-pointer appearance-none rounded-full opacity-0 disabled:cursor-not-allowed"
            />
            {option.dot === undefined ? null : (
              <span aria-hidden className={`size-2 shrink-0 rounded-full ${option.dot}`} />
            )}
            <span className="lg:truncate">{option.label}</span>
            <span className="text-xs tabular-nums opacity-70 lg:ml-auto">{option.count}</span>
          </label>
        );
      })}
    </>
  );
}

/**
 * The status chips, then the kinds, each with its colour, all with how many
 * lessons the list would have with them. One row that wraps from sm, swiped on a phone.
 */
export async function FilterChips({ query, counts }: { query: LessonQuery; counts: LessonCounts }) {
  const t = await getTranslations('Lessons');
  const statuses = await getTranslations('LessonStatus');
  const kinds = await getTranslations('LessonKinds');

  return (
    // Relative: the legends are sr-only, so absolute, and must stay inside the row it scrolls.
    // From lg two rows of the filter panel, each named by a visible label.
    <div
      data-carousel
      className="relative -mx-3 flex items-center gap-2 overflow-x-auto px-3 py-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 lg:flex-col lg:items-stretch lg:gap-0 lg:py-0"
    >
      <fieldset className={`flex shrink-0 gap-2 sm:flex-wrap ${PANEL_ROW}`}>
        <legend className="sr-only">{t('status')}</legend>
        <span aria-hidden className={PANEL_LABEL}>
          {t('status')}
        </span>
        <div className={PANEL_CELLS}>
          <Chips
            name="status"
            checked={query.status}
            options={LESSON_ROW_STATUSES.map((status) => ({
              value: status,
              label: statuses(status),
              count: counts.status[status],
            }))}
          />
        </div>
      </fieldset>
      <span aria-hidden className="mx-1 h-5 w-px shrink-0 bg-hairline lg:hidden" />
      <fieldset
        className={`flex shrink-0 gap-2 sm:flex-wrap lg:border-t-[0.5px] lg:border-hairline ${PANEL_ROW}`}
      >
        <legend className="sr-only">{t('kind')}</legend>
        <span aria-hidden className={PANEL_LABEL}>
          {t('kind')}
        </span>
        <div className={PANEL_CELLS}>
          <Chips
            name="kind"
            checked={query.kind}
            options={LESSON_KINDS.map((kind: LessonKind) => ({
              value: kind,
              label: kinds(kind),
              count: counts.kind[kind],
              dot: KIND_STYLE[kind].dot,
            }))}
          />
        </div>
      </fieldset>
    </div>
  );
}

/**
 * The boxes of a fold. In the phone's sheet, chips like the others; from lg,
 * the rows of a menu, each with a box that fills with the accent when
 * checked and its count at the end.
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

/** A long list of chips, folded; open while one of its boxes is checked. */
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
    // From lg a menu: the summary is a button as wide as its cell, the boxes
    // open in a card under it, two cells wide (FoldDetails closes it on a
    // click outside or Escape).
    <FoldDetails checked={checked.length > 0} className="group/fold relative min-w-0">
      <summary
        className={`${HEADING} flex min-h-11 cursor-pointer list-none items-center gap-1.5 select-none lg:h-9 lg:min-h-0 lg:rounded-full lg:bg-fill-2 lg:pr-3 lg:pl-3.5 lg:text-ink lg:transition-colors lg:hover:bg-fill-3 lg:group-open/fold:bg-fill-3 [&::-webkit-details-marker]:hidden`}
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
      <fieldset className="flex flex-wrap gap-2 pt-2 pb-1 lg:absolute lg:top-[calc(100%+6px)] lg:left-0 lg:z-30 lg:grid lg:max-h-[min(60vh,26rem)] lg:w-[calc(200%+0.5rem)] lg:grid-cols-2 lg:gap-0.5 lg:overflow-y-auto lg:rounded-[18px] lg:bg-surface lg:p-1.5 lg:shadow-float">
        <legend className="sr-only">{title}</legend>
        <MenuChoices name={name} checked={checked} options={options} />
      </fieldset>
    </FoldDetails>
  );
}

/**
 * The topics and themes. From lg two folds under the chips. On a phone they
 * are a sheet over the page, opened by the #filters link: :target needs no
 * JavaScript, and LiveForm keeps the hash while the list updates.
 */
export async function LessonFilters({
  query,
  counts,
}: {
  query: LessonQuery;
  counts: LessonCounts;
}) {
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
      className={`max-lg:hidden max-lg:target:fixed max-lg:target:inset-0 max-lg:target:z-[60] max-lg:target:flex max-lg:target:flex-col max-lg:target:justify-end max-lg:target:bg-black/35 lg:border-t-[0.5px] lg:border-hairline ${PANEL_ROW}`}
    >
      <span aria-hidden className={PANEL_LABEL}>
        {t('refine')}
      </span>
      <div className="flex flex-col gap-3 max-lg:max-h-[85dvh] max-lg:overflow-y-auto max-lg:overscroll-contain max-lg:rounded-t-window max-lg:bg-surface max-lg:px-5 max-lg:pt-5 max-lg:pb-[calc(20px+var(--sab))] max-lg:shadow-float lg:grid lg:min-w-0 lg:flex-1 lg:grid-cols-4 lg:gap-2">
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

/** The search, as a pill: what is typed applies after a pause. */
export async function LessonSearch({ query }: { query: LessonQuery }) {
  const t = await getTranslations('Lessons');

  return (
    <label className="flex h-11 w-full min-w-0 items-center gap-2 rounded-full bg-surface px-4 shadow-raised focus-within:shadow-[inset_0_0_0_1px_var(--accent),0_0_0_4px_var(--accent-soft)] sm:w-85">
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
  );
}

/**
 * A choice of the toolbar as one pill: its name, then its value, then a
 * chevron of ours (the browser's is dropped: each browser drew it
 * elsewhere). From sm each pill has a fixed width, wide enough for the
 * longest label in any language, so the row holds still when the language
 * changes; the select fills what is left and truncates past it.
 */
function Select({
  label,
  name,
  value,
  options,
  width,
}: {
  label: string;
  name: string;
  value: string;
  options: { value: string; label: string }[];
  /** The pill's width from sm, as a Tailwind class. */
  width: string;
}) {
  return (
    <label
      className={`relative flex h-11 min-w-0 cursor-pointer items-center gap-2 rounded-full bg-surface pr-9 pl-4 text-sm shadow-raised transition-shadow focus-within:shadow-[inset_0_0_0_1px_var(--accent),0_0_0_4px_var(--accent-soft)] lg:h-10 ${width}`}
    >
      {/* The selects say enough on a phone, where the row is short of room. */}
      <span className="shrink-0 text-[13px] text-ink-2 max-sm:sr-only">{label}</span>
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

/** How many lessons, the phone's Filters button, then the sort, its direction and the group. */
export async function LessonToolbar({ query, total }: { query: LessonQuery; total: number }) {
  const t = await getTranslations('Lessons');
  const options = <T extends string>(values: readonly T[], label: (value: T) => string) =>
    values.map((value) => ({ value, label: label(value) }));
  const folded = query.topic.length + query.theme.length;

  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
      <p role="status" className="mr-auto text-[15px] font-semibold tabular-nums">
        {t('count', { count: total })}
      </p>
      <div className="lg:hidden">
        <a href="#filters" className={`${SECONDARY_BUTTON} min-h-11`}>
          {folded === 0 ? t('filters') : t('filtersCount', { count: folded })}
        </a>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Select
          label={t('sort')}
          width="sm:w-[17.5rem]"
          name="sort"
          value={query.sort}
          options={options(LESSON_SORTS, (sort) => t(`sorts.${sort}`))}
        />
        <Select
          label={t('dir')}
          width="sm:w-[13.5rem]"
          name="dir"
          value={query.dir}
          options={options(SORT_DIRECTIONS, (dir) => t(`dirs.${dir}`))}
        />
        <Select
          label={t('group')}
          width="sm:w-[13.5rem]"
          name="group"
          value={query.group}
          options={options(LESSON_GROUPS, (group) => t(`groups.${group}`))}
        />
        {/* Only without JavaScript: with it, LiveForm applies every change. */}
        <noscript>
          <button type="submit" className={PRIMARY_BUTTON}>
            {t('apply')}
          </button>
        </noscript>
      </div>
    </div>
  );
}

/**
 * The active filters as chips, each a link to the same view without it, so
 * they work without JavaScript, then Clear filters.
 */
export async function ActiveFilters({ lang, query }: { lang: Language; query: LessonQuery }) {
  const t = await getTranslations('Lessons');
  const statuses = await getTranslations('LessonStatus');
  const kinds = await getTranslations('LessonKinds');
  const topics = await getTranslations('Topics');
  const themes = await getTranslations('Themes');
  const without = (patch: Partial<LessonQuery>) =>
    lessonsHref(lang, { ...query, ...patch, page: 1 });
  const chips = [
    ...(query.q === '' ? [] : [{ label: `“${query.q}”`, href: without({ q: '' }) }]),
    ...query.status.map((value) => ({
      label: statuses(value),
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
  if (chips.length === 0) return null;

  return (
    <ul aria-label={t('activeFilters')} className="flex flex-wrap items-center gap-2">
      {chips.map((chip) => (
        <li key={chip.href}>
          <Link
            href={chip.href}
            aria-label={t('removeFilter', { label: chip.label })}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-fill-2 pr-2.5 pl-3 text-xs font-medium text-ink transition-colors hover:bg-fill-3 lg:min-h-8"
          >
            {chip.label}
            <Icon name="close" className="size-3.5 text-ink/60" strokeWidth={2.5} />
          </Link>
        </li>
      ))}
      <li>
        <Link href={`/learn/${lang}/lessons`} className={TEXT_LINK}>
          {t('clear')}
        </Link>
      </li>
    </ul>
  );
}

/**
 * One lesson as a card: its kind as a coloured band with the lesson's
 * number, the title in the course language, then the kind and the time
 * beside its status, or its best score once it has one. Ready, the whole card
 * links to the lesson page (#146). Not ready, it is a faded dashed outline,
 * Coming soon, with no score and no link.
 */
async function LessonTile({ card, lang }: { card: LessonCard; lang: Language }) {
  const t = await getTranslations('Lessons');
  const course = await getTranslations('Course');
  const statuses = await getTranslations('LessonStatus');
  const kinds = await getTranslations('LessonKinds');
  const status = rowStatus(card);
  const scored = card.ready && card.score !== null;

  const content = (
    <>
      <span className={`flex h-18 items-center justify-between px-4 ${KIND_STYLE[card.kind].tile}`}>
        <Icon name={card.kind} className="size-[26px]" />
        <span className="text-[13px] font-semibold tabular-nums opacity-80">
          {String(card.position).padStart(2, '0')}
        </span>
      </span>
      <span className="flex flex-1 flex-col gap-2.5 px-4 pt-3.5 pb-4">
        <span lang={lang} className="line-clamp-3 flex-1 text-[15px] leading-[1.3] font-semibold">
          {card.title}
        </span>
        <span
          className={`flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5 text-xs ${MUTED}`}
        >
          <span>
            {kinds(card.kind)} · {course('lessonMinutes', { minutes: LESSON_MINUTES })}
          </span>
          <span
            className={`shrink-0 rounded-full px-2 py-[3px] font-semibold tabular-nums ${STATUS_PILL[status]}`}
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
        </span>
      </span>
    </>
  );
  const tile = 'flex min-h-44 w-full flex-col overflow-hidden rounded-card';

  return (
    <li data-lesson={card.id} className="flex">
      {card.ready ? (
        // No prefetch: a card the learner only sees is not a lesson opened.
        <Link
          href={lessonPath(lang, card.id)}
          prefetch={false}
          className={`${tile} bg-surface shadow-raised transition-[translate,box-shadow] hover:-translate-y-0.5 hover:shadow-float focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent`}
        >
          {content}
        </Link>
      ) : (
        <div className={`${tile} opacity-60 shadow-[inset_0_0_0_1.5px_var(--hairline)]`}>
          {content}
        </div>
      )}
    </li>
  );
}

/**
 * The cards in blocks, each under its heading. The default view (no group,
 * lesson order) splits the page in what to do now, what is done and what is
 * coming. A chosen group follows the API's order: a heading goes before the
 * first card of the page and wherever the group changes. A chosen sort with
 * no group keeps its order, in one grid.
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
          <ol className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,164px),1fr))] gap-3 sm:grid-cols-[repeat(auto-fill,minmax(220px,1fr))]">
            {run.cards.map((card) => (
              <LessonTile key={card.id} card={card} lang={lang} />
            ))}
          </ol>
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
