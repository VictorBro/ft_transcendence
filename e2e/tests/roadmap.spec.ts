import type { Page } from '@playwright/test';

import {
  type ConsoleViolation,
  formatViolations,
  isExpectedDocumentFailure,
  settle,
  watchConsole,
} from '../support/console-guard';
import {
  contentLessons,
  finishThroughApi,
  lessonPlan,
  pageIndex,
  playLesson,
  playToLastPage,
} from '../support/lesson-play';
import { inPathOrder } from '../support/lesson-blocks';
import { liveConnection } from '../support/live';
import { expect, ONBOARDED_COURSE, placeCourse, test } from '../support/session';

/**
 * The roadmap and lesson loop on real lessons (#96): a lesson played
 * through its pages, the daily goal met, the streak, and the lesson found
 * again in the list. Every case is on French A1, the onboarded course,
 * except reading's, on French A2 (#148), and plays with lesson-play.ts:
 * through the pages, or through the API where the case says so. The
 * console guard watches each whole case.
 *
 * Each case that plays signs up its own learner: it moves the day's goal
 * and the streak, which the shared onboarded account must keep for the
 * specs that read them (today.spec.ts, course.spec.ts). The one case that
 * only reads uses that account.
 */

const { lang: LANG, level: LEVEL } = ONBOARDED_COURSE;
const course = `/en/learn/${LANG}`;
const lessonPath = (id: string, suffix = '') => `${course}/lessons/${id}${suffix}`;
const list = (params = '') => `${course}/lessons${params}`;

/** The playable kinds of French A1: grammar (#146), vocabulary (#147), functions (#149). */
const KINDS = ['grammar', 'vocabulary', 'functions'] as const;
/** Reading (#148) plays on French A2: A1 has no reading lesson ready. */
const READING_LEVEL = 'A2';

/**
 * The playable French A1 lessons, fewest pages first: a page is a request
 * and a round trip, so the cases that play a lesson twice, or several
 * against the rate limit, take the shortest.
 */
const BY_LENGTH = KINDS.flatMap((kind) => contentLessons(LANG, LEVEL, kind))
  .map((id) => {
    const { pages } = lessonPlan(id);
    return { id, pages: pages.length, units: pages.flatMap((p) => p.units).length };
  })
  .sort((a, b) => a.pages - b.pages || a.units - b.units || a.id.localeCompare(b.id))
  .map(({ id }) => id);
const SHORTEST = BY_LENGTH[0]!;

interface Card {
  id: string;
  title: string;
  ready: boolean;
  status: string;
  score: number | null;
}

interface Today {
  target: number;
  met: boolean;
  done: Card[];
  proposed: Card[];
  streak: { current: number; best: number; today: boolean };
}

interface LessonPage {
  total: number;
  page: number;
  pageSize: number;
  items: Card[];
}

const readToday = async (page: Page): Promise<Today> => {
  const response = await page.request.get(`/api/courses/${LANG}/today`);
  expect(response.status()).toBe(200);
  return response.json();
};

/**
 * What the all lessons page lists: its open lessons, those not written yet
 * being out of the list, in the panel at its foot.
 */
const OPEN = 'status=todo,failed,done';

const readList = async (page: Page, params = ''): Promise<LessonPage> => {
  const response = await page.request.get(`/api/courses/${LANG}/lessons${params}`);
  expect(response.status()).toBe(200);
  return response.json();
};

const readCard = async (page: Page, id: string): Promise<Card> => {
  const response = await page.request.get(`/api/courses/${LANG}/lessons/${id}`);
  expect(response.status()).toBe(200);
  return response.json();
};

/**
 * Opens a signed in page and waits until it is quiet: its socket in its
 * room, its requests and prefetches done. Leaving a page while its socket
 * still connects logs a warning, and WebKit reports a cancelled prefetch as
 * a page error, so every visit in a guarded case goes through here.
 */
async function visit(page: Page, url: string): Promise<void> {
  // The player is full screen, with no header and so no socket: nothing to wait for.
  const live = new URL(url, 'https://x').pathname.endsWith('/play') ? null : liveConnection(page);
  await page.goto(url);
  await live;
  await settle(page);
}

/** Starts a lesson from its page, as a learner does. */
async function start(page: Page, id: string): Promise<void> {
  await visit(page, lessonPath(id));
  await page.getByRole('button', { name: 'Start the lesson' }).click();
  await page.waitForURL(/\/play$/);
}

/** Plays the lesson open in the player to its results, `share` of the units right. */
async function playToResults(page: Page, id: string, share = 1): Promise<void> {
  await playLesson(page, lessonPlan(id), { share });
  await expect(page.getByRole('heading', { name: 'Your results' })).toBeVisible();
  // The results replace the player in the same tab: let their requests finish first.
  // The player has no header, so the results mount the header's links and
  // prefetch them; settle() alone returns at once there (the document's
  // networkidle was reached long before), and WebKit reports a prefetch the
  // next goto cancels as a page error.
  await networkQuiet(page);
  await settle(page);
}

/**
 * Resolves once no request has started or ended for QUIET_MS, or after
 * MAX_MS whatever is still open: a client-side navigation's own requests.
 */
async function networkQuiet(page: Page, QUIET_MS = 500, MAX_MS = 5_000): Promise<void> {
  const open = new Set<unknown>();
  let last = Date.now();
  const started = (request: unknown) => {
    open.add(request);
    last = Date.now();
  };
  const ended = (request: unknown) => {
    open.delete(request);
    last = Date.now();
  };
  page.on('request', started);
  page.on('requestfinished', ended);
  page.on('requestfailed', ended);
  const deadline = Date.now() + MAX_MS;
  try {
    while (Date.now() < deadline && (open.size > 0 || Date.now() - last < QUIET_MS)) {
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
  } finally {
    page.off('request', started);
    page.off('requestfinished', ended);
    page.off('requestfailed', ended);
  }
}

const expectSilent = (violations: ConsoleViolation[]) =>
  expect(violations, formatViolations(violations)).toEqual([]);

/** The Today card of the course page. */
const todayCard = (page: Page) => page.getByRole('region', { name: 'Today' });

/** A row of the all lessons list. */
const row = (page: Page, id: string) => page.locator(`[data-lesson="${id}"]`);

/** The all lessons page of the unfiltered list that holds `id`, by the API. */
async function listPageOf(page: Page, id: string): Promise<number> {
  for (let n = 1; ; n += 1) {
    const { items, total, pageSize } = await readList(page, `?${OPEN}&page=${n}`);
    if (items.some((card) => card.id === id)) return n;
    if (n * pageSize >= total) throw new Error(`${id} is on no page of the list`);
  }
}

test.describe('the roadmap and lesson loop', () => {
  // A play through the pages is some thirty requests.
  test.describe.configure({ timeout: 240_000 });

  test('goal 10: the proposed lesson meets the goal and starts the streak', async ({
    freshLearner: page,
  }) => {
    const violations = watchConsole(page);
    await placeCourse(page, { lang: LANG, level: LEVEL, dailyGoal: 10 });
    const [proposed] = (await readToday(page)).proposed;
    expect(proposed, 'a proposed lesson').toBeDefined();

    // From the course page: its Start opens the lesson page.
    await visit(page, course);
    await expect(page.getByText('No streak yet')).toBeAttached();
    await todayCard(page).getByRole('link', { name: 'Start' }).click();
    await expect(page).toHaveURL(new RegExp(`${lessonPath(proposed!.id)}$`));
    await expect(page.getByRole('heading', { level: 1, name: proposed!.title })).toBeVisible();
    await expect(page.getByText('Not started', { exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Back to course' })).toHaveAttribute(
      'href',
      course,
    );
    await settle(page);

    await page.getByRole('button', { name: 'Start the lesson' }).click();
    await page.waitForURL(/\/play$/);
    await playToResults(page, proposed!.id);
    await expect(page.getByText('Daily goal reached')).toBeVisible();

    await visit(page, course);
    await expect(todayCard(page).getByText('Daily goal reached')).toBeVisible();
    await expect(page.getByText('1 day streak')).toBeAttached();
    expectSilent(violations);
  });

  test('goal 30: a lesson with no right answer still counts for the day', async ({
    freshLearner: page,
  }) => {
    const violations = watchConsole(page);
    await placeCourse(page, { lang: LANG, level: LEVEL, dailyGoal: 30 });
    const [proposed] = (await readToday(page)).proposed;
    expect(proposed, 'a proposed lesson').toBeDefined();

    await start(page, proposed!.id);
    await playToResults(page, proposed!.id, 0);

    await visit(page, course);
    const card = todayCard(page);
    const ring = card.getByRole('progressbar', { name: 'Daily goal' });
    await expect(ring).toHaveAttribute('aria-valuenow', '1');
    await expect(ring).toHaveAttribute('aria-valuemax', '3');
    await expect(card.getByRole('listitem').filter({ hasText: proposed!.title })).toContainText(
      /Not passed yet, \d+%/,
    );
    await expect(page.getByText('No streak yet')).toBeAttached();
    expectSilent(violations);
  });

  // The count only: a streak read at goal 60 could cross midnight.
  test('goal 60: the course page aims at six lessons', async ({ freshLearner: page }) => {
    const violations = watchConsole(page);
    await placeCourse(page, { lang: LANG, level: LEVEL, dailyGoal: 60 });

    await visit(page, course);

    // Six to do: the next one in the card, the three after it as cards below.
    const card = todayCard(page);
    const ring = card.getByRole('progressbar', { name: 'Daily goal' });
    await expect(ring).toHaveAttribute('aria-valuenow', '0');
    await expect(ring).toHaveAttribute('aria-valuemax', '6');
    await expect(card.getByRole('link', { name: 'Start' })).toHaveCount(1);
    await expect(page.getByRole('region', { name: 'Then' }).getByRole('listitem')).toHaveCount(3);
    expectSilent(violations);
  });

  /**
   * Two contexts, one account: the course row's lock (goal.ts) makes the two
   * finishes take turns, so the day is met by exactly one of them. Goal 30 is
   * three lessons: one finished first, then the two whose last pages race.
   */
  test('two tabs finishing at the same time meet the goal once', async ({
    freshLearner: page,
    browser,
  }) => {
    const violations = watchConsole(page);
    await placeCourse(page, { lang: LANG, level: LEVEL, dailyGoal: 30 });
    // Any lesson counts for the day: the three shortest, so the API's 100
    // requests a minute per learner leave room for the reads after them.
    const [first, second, third] = BY_LENGTH;
    expect(third, 'three playable lessons').toBeDefined();
    await finishThroughApi(page.request, LANG, first!);

    const other = await browser.newContext({ storageState: await page.context().storageState() });
    try {
      const sendOne = await playToLastPage(page.request, LANG, second!);
      const sendOther = await playToLastPage(other.request, LANG, third!);
      const finished = await Promise.all([sendOne(), sendOther()]);

      const met = finished.map((attempt) => attempt.results!.finish.goalJustMet);
      expect(met.filter(Boolean), 'the goal met by one of the two').toHaveLength(1);
    } finally {
      await other.close();
    }

    const today = await readToday(page);
    expect(today.done).toHaveLength(3);
    expect(today.met).toBe(true);
    expect(today.streak.current).toBe(1);

    await visit(page, course);
    await expect(todayCard(page).getByText('Daily goal reached')).toBeVisible();
    await expect(page.getByText('1 day streak')).toBeAttached();
    expectSilent(violations);
  });

  test('a retake the same day raises the best score to the new score', async ({
    freshLearner: page,
  }) => {
    // Two plays: on top of the timeout, which already holds the signup's wait.
    test.setTimeout(test.info().timeout + 120_000);
    const violations = watchConsole(page);
    await placeCourse(page, { lang: LANG, level: LEVEL, dailyGoal: 10 });

    await start(page, SHORTEST);
    await playToResults(page, SHORTEST, 0.5);
    const { score: half } = await readCard(page, SHORTEST);
    expect(half, 'a score below 100 with half the answers right').toBeLessThan(100);
    await visit(page, lessonPath(SHORTEST));
    await expect(page.getByText(`Best score: ${half}%`)).toBeVisible();

    // Retake from the results: it asks first, then starts again at the first page.
    await visit(page, lessonPath(SHORTEST, '/results'));
    await page.getByRole('button', { name: 'Retake the lesson' }).click();
    await page.getByRole('button', { name: 'Retake', exact: true }).click();
    await page.waitForURL(/\/play$/);
    await expect(page.locator('[data-page-index="0"]')).toBeVisible();
    await playToResults(page, SHORTEST);
    await expect(page.getByText('Score: 100 / 100')).toBeVisible();

    expect((await readCard(page, SHORTEST)).score).toBe(100);
    await visit(page, lessonPath(SHORTEST));
    await expect(page.getByText('Best score: 100%')).toBeVisible();
    expectSilent(violations);
  });

  test('the all lessons page: the Passed filter, page 2 by URL, and no JavaScript', async ({
    freshLearner: page,
    browser,
  }) => {
    const violations = watchConsole(page);
    await placeCourse(page, { lang: LANG, level: LEVEL, dailyGoal: 10 });
    await start(page, SHORTEST);
    await playToResults(page, SHORTEST);

    // Passed: the one lesson passed, and only it.
    await visit(page, list());
    await page.getByRole('radio', { name: /^Passed \d+$/ }).check();
    await expect(page).toHaveURL(/\/lessons\?status=done$/);
    await expect(page.locator('[data-lesson]')).toHaveCount(1);
    await expect(row(page, SHORTEST)).toContainText('Passed');
    await settle(page);

    // Page 2 of the unfiltered list, straight from its URL: French A1 has
    // more lessons written than one page holds.
    const second = await readList(page, `?${OPEN}&page=2`);
    if (second.total > second.pageSize) {
      await visit(page, list('?page=2'));
      const pager = page.getByRole('navigation', { name: 'Pages' });
      await expect(pager.locator('[aria-current="page"]')).toHaveText('2');
      await expect(page.locator('[data-lesson]')).toHaveCount(second.items.length);
      // The page in its blocks: what to do first, then passed.
      await expect(page.locator('[data-lesson]').first()).toHaveAttribute(
        'data-lesson',
        inPathOrder(second.items)[0]!.id,
      );
    }
    expectSilent(violations);

    // Without JavaScript, the list still renders, the passed lesson on its page.
    const n = await listPageOf(page, SHORTEST);
    const held = await readList(page, `?${OPEN}&page=${n}`);
    const context = await browser.newContext({
      storageState: await page.context().storageState(),
      javaScriptEnabled: false,
    });
    try {
      const noScript = await context.newPage();
      await noScript.goto(list(`?page=${n}`));
      await expect(noScript.locator('[data-lesson]')).toHaveCount(held.items.length);
      await expect(row(noScript, SHORTEST)).toContainText('Passed');
    } finally {
      await context.close();
    }
  });

  test('a lesson not ready is out of the list, counted as coming soon, and its URL is the 404 page', async ({
    onboarded: page,
  }) => {
    // The first lesson of the level without its files: #25 of French A1 today.
    const soonList = await readList(page, '?status=soon');
    const soon = soonList.items.find((card) => !card.ready);
    expect(soon, 'a Coming soon lesson').toBeDefined();
    const violations = watchConsole(page);

    await visit(page, list());
    await expect(row(page, soon!.id)).toHaveCount(0);
    await expect(page.locator('details').filter({ hasText: 'coming soon' })).toContainText(
      `${soonList.total} lesson`,
    );

    expectSilent(violations);

    // In a tab of its own: leaving the list would cancel the links it prefetches
    // late, and WebKit logs each one as an error ("due to access control checks").
    const missing = await page.context().newPage();
    const missed = watchConsole(missing);
    const response = await missing.goto(lessonPath(soon!.id));
    expect(response?.status()).toBe(404);
    await expect(missing.getByRole('heading', { level: 1, name: 'Page not found' })).toBeVisible();
    await settle(missing);
    // The document's own 404 is the status above working, not the page breaking.
    expectSilent(
      missed.filter((violation) => !isExpectedDocumentFailure(violation, missing.url(), 404)),
    );
    await missing.close();
  });

  for (const kind of KINDS) {
    test(`a ${kind} lesson plays to its results, then its row is Passed`, async ({
      freshLearner: page,
    }) => {
      const [id] = contentLessons(LANG, LEVEL, kind);
      expect(id, `a French ${LEVEL} ${kind} lesson`).toBeDefined();
      const violations = watchConsole(page);
      await placeCourse(page, { lang: LANG, level: LEVEL, dailyGoal: 10 });

      await start(page, id!);
      await playToResults(page, id!);
      await expect(page.getByText('Score: 100 / 100')).toBeVisible();

      await visit(page, list(`?page=${await listPageOf(page, id!)}`));
      await expect(row(page, id!)).toContainText('Passed');
      await expect(row(page, id!)).not.toContainText('Not passed yet');
      expectSilent(violations);
    });
  }

  // Reading (#148) on French A2: French A1 has no reading lesson ready.
  test('a reading lesson plays to its results, its skim timing out, then its row is Passed', async ({
    freshLearner: page,
  }) => {
    const [id] = contentLessons(LANG, READING_LEVEL, 'reading');
    expect(id, `a French ${READING_LEVEL} reading lesson`).toBeDefined();
    const plan = lessonPlan(id!);
    const violations = watchConsole(page);
    // The skim countdown is the browser's: the clock jumps to its end instead of waiting it out.
    await page.clock.install();
    await placeCourse(page, { lang: LANG, level: READING_LEVEL, dailyGoal: 10 });

    // The lesson page: the key word count, and not the situation, which
    // answers the skim question ("… to tell her readers about her three days
    // in Marseille" before "Why does Camille write this post?").
    await visit(page, lessonPath(id!));
    const brief = plan.brief as { situation: { en: string }; keywords: unknown[] };
    await expect(
      page.getByText(`${brief.keywords.length} key words`, { exact: true }),
    ).toBeVisible();
    await expect(page.locator('main')).not.toContainText(brief.situation.en);
    await page.getByRole('button', { name: 'Start the lesson' }).click();
    await page.waitForURL(/\/play$/);

    await playLesson(page, plan, { skim: 'timeout' });
    await expect(page.getByRole('heading', { name: 'Your results' })).toBeVisible();
    await settle(page);
    await expect(page.getByText('Score: 100 / 100')).toBeVisible();

    await visit(page, list(`?page=${await listPageOf(page, id!)}`));
    await expect(row(page, id!)).toContainText('Passed');
    expectSilent(violations);
  });

  // The skim page across reloads (#148): the countdown never grows, I've
  // finished reading moves the focus to the question, and once the
  // document is put away a reload never shows it again, not even before
  // hydration. Real time: the countdown is long enough to read it twice.
  test('a skim page keeps its time and keeps its document away through reloads', async ({
    freshLearner: page,
  }) => {
    const [id] = contentLessons(LANG, READING_LEVEL, 'reading');
    expect(id, `a French ${READING_LEVEL} reading lesson`).toBeDefined();
    const plan = lessonPlan(id!);
    const skim = plan.pages.findIndex((p) =>
      p.items.some((item) => item.type === 'reading_skim_choice'),
    );
    expect(skim, 'a skim page').toBeGreaterThanOrEqual(0);
    const violations = watchConsole(page);
    await placeCourse(page, { lang: LANG, level: READING_LEVEL, dailyGoal: 10 });
    await start(page, id!);
    await playLesson(page, plan, { stop: (index) => index === skim });

    const finished = page.getByRole('button', { name: "I've finished reading" });
    const question = page.getByRole('heading', { name: 'Answer from memory' });
    const reading = page.locator('[data-skim="reading"]');
    const left = async () => {
      const [m, s] = (await page.getByTestId('skim-time-left').innerText()).split(':').map(Number);
      return m! * 60 + s!;
    };

    // Mid-countdown: a reload gives no time back. The time read first is at
    // most the whole countdown; once it has gone down, a countdown that
    // started again on the reload would show more than that.
    await expect(finished).toBeVisible();
    const first = await left();
    await expect.poll(left).toBeLessThan(first);
    const before = await left();
    await visit(page, page.url());
    await expect(finished).toBeVisible();
    const after = await left();
    expect(after).toBeLessThanOrEqual(before);
    expect(after).toBeLessThan(first);
    expect(await pageIndex(page)).toBe(skim);

    // I've finished reading: the document goes, the question opens with the focus.
    await finished.click();
    await expect(reading).toHaveCount(0);
    await expect(question).toBeFocused();

    // A reload keeps the document away, and the server's HTML never draws it.
    const html = await (await page.request.get(page.url())).text();
    expect(html).toContain('data-skim="reading"');
    expect(html).not.toContain('class="reading-document"');
    await visit(page, page.url());
    await expect(question).toBeVisible();
    await expect(reading).toHaveCount(0);
    await expect(page.locator('.reading-document')).toHaveCount(0);
    await expect(
      page.locator('.lesson-task-footer').getByRole('button', { name: 'Check' }),
    ).toBeEnabled();
    expectSilent(violations);
  });

  // The document beside the questions from 634 px of the task card (#148).
  // At 834 px, an iPad, .lesson-main is display: contents and has no box to
  // query: the card is the container, so the document stays beside them, as
  // on the screens. A phone stacks it above.
  test('a reading document sits beside its questions on a tablet and above them on a phone', async ({
    freshLearner: page,
  }) => {
    const [id] = contentLessons(LANG, READING_LEVEL, 'reading');
    expect(id, `a French ${READING_LEVEL} reading lesson`).toBeDefined();
    const plan = lessonPlan(id!);
    const open = plan.pages.findIndex((p) =>
      p.items.some((item) => item.type === 'reading_document' && item.view === 'open'),
    );
    expect(open, 'a page with the document open').toBeGreaterThanOrEqual(0);
    const violations = watchConsole(page);
    await placeCourse(page, { lang: LANG, level: READING_LEVEL, dailyGoal: 10 });
    await start(page, id!);
    await playLesson(page, plan, { stop: (index) => index === open });

    const documentBox = () => page.locator('.reading-doc-slot.is-side').boundingBox();
    const questionBox = () =>
      page.locator('.lesson-items > :not(.reading-doc-slot)').first().boundingBox();

    await page.setViewportSize({ width: 834, height: 1112 });
    await expect
      .poll(async () => {
        const [doc, question] = [await documentBox(), await questionBox()];
        return doc !== null && question !== null && doc.x + doc.width <= question.x;
      }, 'the document left of the questions at 834 px')
      .toBe(true);

    await page.setViewportSize({ width: 390, height: 844 });
    await expect
      .poll(async () => {
        const [doc, question] = [await documentBox(), await questionBox()];
        return doc !== null && question !== null && doc.y + doc.height <= question.y;
      }, 'the document above the questions at 390 px')
      .toBe(true);
    expectSilent(violations);
  });
});
