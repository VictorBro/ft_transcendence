import {
  test as base,
  expect,
  type Browser,
  type BrowserContext,
  type Locator,
  type Page,
  type TestInfo,
} from '@playwright/test';

import {
  logInSlot,
  signUpSlot,
  signUpRequest,
  type SlotOptions,
  WORKER_SIGNUP_TIMEOUT_MS,
} from './signup-budget';

/**
 * Signing in, for the specs that need an account but are not testing signup.
 *
 * One account per worker, not per test and not per file: each signup writes a
 * row and runs argon2, and POST /auth/signup is limited per address, 20 a
 * minute by default. Every browser in the run shares that address, so the whole run
 * shares one budget, and a run needs more accounts than that. signUpSlot()
 * queues each signup until the budget has room, so every signup the suite does
 * not need is time the run spends waiting rather than a 429.
 *
 * Exposed as fixtures rather than helpers so teardown is Playwright's problem.
 * A context closed by hand at the end of a test leaks whenever an assertion
 * above it throws, which is exactly when the run is already going badly.
 */

/** Shared by the signup helper below and by auth.spec.ts, which signs in with it. */
export const PASSWORD = 'Correct-Horse-9';

export interface Identity {
  email: string;
  displayName: string;
}

/**
 * A timestamp plus a small random suffix collides often enough across this many
 * parallel tests to fail signup on a reused email. A UUID does not. displayName
 * is capped at 32 characters, so only the first UUID segment is used there; the
 * full UUID is fine in the email local part.
 *
 * The `browser-` prefix is what `make test-e2e` matches to delete these rows
 * afterwards. Keep it in step with E2E_EMAIL_PREFIX in the Makefile.
 */
export const identity = (): Identity => {
  const stamp = crypto.randomUUID();
  return { email: `browser-${stamp}@example.com`, displayName: `browser${stamp.split('-')[0]}` };
};

/**
 * Signs up through the API, which leaves the session cookie in the page's
 * context. The form has its own tests in auth.spec.ts; everywhere else it is
 * setup, and a slow machine pays seconds per account for it.
 */
export const signUp = async (
  page: Page,
  fields: Identity = identity(),
  slot?: SlotOptions,
): Promise<void> => {
  const created = await signUpRequest(
    () =>
      page.request.post('/api/auth/signup', {
        data: { ...fields, password: PASSWORD },
      }),
    slot,
  );
  expect(created.status()).toBe(201);
};

export interface CourseFields {
  lang: string;
  level: string;
  dailyGoal: number;
}

/**
 * Starts a course through the API, with no level, as step one of onboarding
 * does. Courses are never deleted, so a second call for the same language gets
 * a 409; both are a usable start, anything else means setup broke.
 */
export const enrol = async (page: Page, lang: string, dailyGoal: number): Promise<void> => {
  const created = await page.request.post('/api/courses', { data: { lang, dailyGoal } });
  expect([201, 409]).toContain(created.status());
};

/**
 * A course the guards let through: started, then given a level. The goal is
 * pinned too, since a course left over from an earlier test would otherwise
 * decide it. Every write also makes `lang` the account's activeLang, so the
 * order of two calls decides where /learn lands without a cookie.
 */
export const placeCourse = async (page: Page, course: CourseFields): Promise<void> => {
  await enrol(page, course.lang, course.dailyGoal);

  const goal = await page.request.patch(`/api/courses/${course.lang}`, {
    data: { dailyGoal: course.dailyGoal },
  });
  expect(goal.status()).toBe(200);

  const level = await page.request.patch(`/api/courses/${course.lang}/level`, {
    data: { level: course.level },
  });
  expect(level.status()).toBe(200);
};

/** The level the API holds for one of the account's courses. */
export const courseLevel = async (page: Page, lang: string): Promise<string | null> => {
  const { courses } = await (await page.request.get('/api/courses')).json();
  return courses.find((course: { lang: string }) => course.lang === lang).level;
};

/**
 * What every onboarded account studies: French A1, the demo level, whose first
 * lessons are ready. routes.ts opens its course home.
 */
export const ONBOARDED_COURSE = { lang: 'fr', level: 'A1', dailyGoal: 30 } as const;

/**
 * The one course tests may add to the onboarded account, shared so no spec
 * drifts.
 */
export const SECOND_COURSE = { lang: 'de', level: 'A1', dailyGoal: 10 } as const;

type StorageState = Awaited<ReturnType<BrowserContext['storageState']>>;

export interface Account {
  /** For specs that assert on the account nav. */
  displayName: string;
  storageState: StorageState;
}

/**
 * The longest name the schema allows, and the worst case for a layout: names
 * are letters, digits, dots, underscores and hyphens, so 32 characters can
 * arrive with nothing to break on. Unique per call, because signup is.
 */
const longestDisplayName = (): string =>
  `browser${crypto.randomUUID().replace(/-/g, '').slice(0, 25)}`;

/** The id of the account signed in on this page. */
export const idOf = async (page: Page): Promise<string> =>
  ((await (await page.request.get('/api/auth/me')).json()) as { id: string }).id;

/** Signs up in a throwaway context, runs `setUp` as that user, keeps the cookies. */
const newAccount = async (
  browser: Browser,
  setUp: (page: Page) => Promise<void> = async () => {},
  fields: Identity = identity(),
): Promise<Account> => {
  const context = await browser.newContext();
  const page = await context.newPage();

  // Only ever called from a worker fixture, which has a timeout of its own.
  await signUp(page, fields, { extendTestTimeout: false });
  await setUp(page);
  const storageState = await context.storageState();
  await context.close();

  return { displayName: fields.displayName, storageState };
};

/** A page in a fresh context restored from the account, closed however the test ends. */
const pageFor = async (
  browser: Browser,
  account: Account,
  use: (page: Page) => Promise<void>,
): Promise<void> => {
  const context = await browser.newContext({ storageState: account.storageState });
  await use(await context.newPage());
  // Teardown runs whether the test passed or threw, which hand-written
  // close() calls after the assertions do not.
  await context.close();
};

/**
 * Calls a test on the onboarded account may make to each route the budget
 * below watches, with a margin. GET /api/courses: its own, and one per render
 * of a dashboard page, which reads the courses for the nav (measured at 6 at
 * most over a full Chromium run). GET /api/courses/:lang/lessons: four per
 * render of the all lessons page (the list, the level, coming soon, to
 * resume), and one per readPage of lessons.spec.ts: a test that changes the
 * view eight times makes over thirty.
 */
const READS_PER_TEST = {
  '/api/courses': 20,
  [`/api/courses/${ONBOARDED_COURSE.lang}/lessons`]: 50,
};

/**
 * Waits for the next rate-limit window when the onboarded account has too few
 * reads left for one more test, on any route it watches.
 *
 * The API allows 100 requests a minute per account and per route, and the
 * account is worker-scoped: every test the worker runs draws on the same
 * budget. GET /api/courses runs out first, since the web server reads it on
 * every render of a dashboard page, prefetches included; the lessons route
 * next, when lessons.spec.ts holds the worker, every filter of it a render. A
 * 429 there fails the render, and the page shows its error screen with no way
 * for the test to send the call again. The API says what is left on each
 * answer, renders included, so this reads it rather than counting.
 */
const waitForReadBudget = async (page: Page, testInfo: TestInfo): Promise<void> => {
  const waits = await Promise.all(
    Object.entries(READS_PER_TEST).map(async ([route, reads]) => {
      const response = await page.request.get(route);
      const headers = response.headers();
      return response.status() === 429
        ? Number(headers['retry-after'] ?? 60)
        : Number(headers['x-ratelimit-remaining']) < reads
          ? Number(headers['x-ratelimit-reset'])
          : 0;
    }),
  );
  const seconds = Math.max(...waits.filter((wait) => wait > 0), 0);
  if (!(seconds > 0)) return;
  // One second over, so the window has turned when the test starts.
  const waitMs = (seconds + 1) * 1000;
  testInfo.setTimeout(testInfo.timeout + waitMs);
  await new Promise((resolve) => setTimeout(resolve, waitMs));
};

/**
 * The accounts are worker-scoped: created once, reused by every test that
 * worker runs. The pages are plain pages in a fresh context restored from one,
 * so tests stay isolated from each other while sharing the one signup. A fresh
 * context also starts without the ft.lang cookie, so /learn falls back to
 * activeLang until the test opens a course.
 *
 * Two of them, because the guards split the app in two. `account` never gets a
 * course: it is the learner every guard sends to onboarding, and a test that
 * started a course on it would break that for every later test in the worker.
 * `onboardedAccount` has ONBOARDED_COURSE placed, so the course home and
 * everything behind it render. Tests add at most SECOND_COURSE, always placed:
 * specs rely on it having no unplaced course and no English one. It also has
 * the longest display name allowed, so layout.spec.ts can gate phone widths on
 * it rather than pay one more signup per worker against the signup limit.
 */
export const test = base.extend<
  {
    signedIn: Page;
    onboarded: Page;
    freshLearner: Page;
    ids: { onboarded: string; signedIn: string };
  },
  { account: Account; onboardedAccount: Account }
>({
  account: [
    async ({ browser }, use) => {
      await use(await newAccount(browser));
    },
    { scope: 'worker', timeout: WORKER_SIGNUP_TIMEOUT_MS },
  ],

  onboardedAccount: [
    async ({ browser }, use) => {
      await use(
        await newAccount(browser, (page) => placeCourse(page, ONBOARDED_COURSE), {
          ...identity(),
          displayName: longestDisplayName(),
        }),
      );
    },
    { scope: 'worker', timeout: WORKER_SIGNUP_TIMEOUT_MS },
  ],

  signedIn: async ({ browser, account }, use) => {
    await pageFor(browser, account, use);
  },

  onboarded: async ({ browser, onboardedAccount }, use, testInfo) => {
    await pageFor(browser, onboardedAccount, async (page) => {
      await waitForReadBudget(page, testInfo);
      await use(page);
    });
  },

  /**
   * An account nobody else has touched. Creating a course cannot be undone, so
   * a test that needs a course without a level, or a specific set of courses,
   * would leave a shared account unusable for later tests. It pays the signup
   * cost the shared accounts exist to avoid, so use it only where a pristine
   * learner is the point.
   */
  freshLearner: async ({ browser }, use) => {
    const context = await browser.newContext();
    const page = await context.newPage();

    await signUp(page);
    await use(page);
    await context.close();
  },

  /**
   * The two accounts' ids, and the pair as friends for one test, through the
   * API: the buttons are friends.spec.ts's to cover. The friendship ends
   * however the test does, since the worker's next test expects the pair not
   * to be friends. Unchecked, so a test may end it first.
   */
  ids: async ({ onboarded, signedIn }, use) => {
    const [onboardedId, signedInId] = await Promise.all([idOf(onboarded), idOf(signedIn)]);
    const asked = await onboarded.request.post(`/api/friends/requests/${signedInId}`);
    expect(asked.ok()).toBe(true);
    const accepted = await signedIn.request.post(`/api/friends/requests/${onboardedId}/accept`);
    expect(accepted.ok()).toBe(true);
    await use({ onboarded: onboardedId, signedIn: signedInId });
    await onboarded.request.delete(`/api/friends/${signedInId}`);
  },
});

/** One level of the course page's Level radio group, A1 to C2. */
export const levelChoice = (page: Page, level: string): Locator =>
  page.getByRole('radiogroup', { name: 'Level' }).getByRole('radio', { name: level, exact: true });

/** One goal of the course page's Daily goal radio group, by its minutes. */
export const goalChoice = (page: Page, minutes: number | string): Locator =>
  page
    .getByRole('radiogroup', { name: 'Daily goal' })
    .getByRole('radio', { name: `${minutes} min`, exact: true });

/**
 * Picks a level in the course page's Level radios, up to its Save button. A
 * pick made before React has hydrated the radios is lost, which WebKit hits on
 * a fresh load, and picking the same value again fires no change. So it picks
 * another level first and retries until the button shows.
 */
export const pickLevel = async (page: Page, level: string): Promise<void> => {
  const save = page.getByRole('button', { name: 'Save' });

  await expect(async () => {
    await levelChoice(page, level === 'A1' ? 'A2' : 'A1').check();
    await levelChoice(page, level).check();
    await expect(save).toBeVisible({ timeout: 1_000 });
  }).toPass({ timeout: 10_000 });
};

export { expect, logInSlot, signUpSlot };
