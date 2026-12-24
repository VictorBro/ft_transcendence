import type { Page } from '@playwright/test';

import { inPathOrder } from '../support/lesson-blocks';
import { finishThroughApi } from '../support/lesson-play';
import {
  enrol,
  expect,
  ONBOARDED_COURSE,
  placeCourse,
  SECOND_COURSE,
  test,
} from '../support/session';

/**
 * The all lessons page (#87). What each view should show is read from
 * GET /api/courses/:lang/lessons with the same params, never from the seed,
 * so new content does not break the assertions.
 */

interface Card {
  id: string;
  title: string;
  summary: string;
  kind: string;
  ready: boolean;
  status: string;
}

interface LessonPage {
  levelTotal: number;
  total: number;
  page: number;
  pageSize: number;
  items: Card[];
  counts: Record<'status' | 'kind' | 'topic' | 'theme', Record<string, number>>;
}

const LANG = ONBOARDED_COURSE.lang;
const KIND_LABELS: Record<string, string> = {
  grammar: 'Grammar',
  vocabulary: 'Vocabulary',
  functions: 'Everyday phrases',
  reading: 'Reading',
};
const list = (params = '', locale = 'en', lang: string = LANG) =>
  `/${locale}/learn/${lang}/lessons${params}`;

const readPage = async (page: Page, params = '', lang: string = LANG): Promise<LessonPage> => {
  const response = await page.request.get(`/api/courses/${lang}/lessons${params}`);
  expect(response.status()).toBe(200);
  return response.json();
};

/**
 * The params the page sends the API: the lessons not written yet are out of
 * the list (in the panel at its foot), so with no status it asks for every
 * open one.
 */
const open = (params = '') =>
  params === '' ? '?status=todo,failed,done' : `${params}&status=todo,failed,done`;

/**
 * The pager shows from one page of open lessons on, and no level has that
 * many written yet: a test of the pager is skipped until one has, not failed.
 */
const skipUnlessPaged = async (page: Page) => {
  const { total, pageSize } = await readPage(page, open());
  test.skip(total <= pageSize, `needs over ${pageSize} open lessons in the level, it has ${total}`);
};

const rows = (page: Page) => page.locator('[data-lesson]');
/**
 * A third filter for the tests of the form: the level has only two kinds
 * written (Grammar and Everyday phrases), and a kind at 0 is disabled.
 */
const notStarted = (page: Page) => page.getByRole('radio', { name: /^Not started \d+$/ });
const rowIds = (page: Page) =>
  rows(page).evaluateAll((items) => items.map((item) => item.getAttribute('data-lesson')));

/**
 * Holds the server's answer to each navigation of the page, prefetches aside,
 * so a test can act while a change is still on its way.
 */
const slowNavigations = (page: Page, ms: number) =>
  page.route(
    (url) => url.pathname.endsWith('/lessons'),
    async (route) => {
      const headers = route.request().headers();
      if (headers['rsc'] === '1' && !headers['next-router-prefetch']) {
        await new Promise((resolve) => setTimeout(resolve, ms));
      }
      await route.continue();
    },
  );

/**
 * One box of the phone's Filters sheet, which holds the topics and themes
 * (the kinds and the progress are on the page): the first of the fold with
 * lessons (or the nth), by its value and its label. Opens the fold, which
 * starts closed.
 */
const sheetBox = async (page: Page, fold: 'Topics' | 'Themes', nth = 0) => {
  const sheet = page.locator('#filters');
  const summary = sheet.locator('summary', { hasText: fold });
  if ((await summary.locator('xpath=..').getAttribute('open')) === null) await summary.click();
  const first = sheet
    .getByRole('group', { name: fold })
    .getByRole('checkbox', { disabled: false })
    .nth(nth);
  const value = (await first.getAttribute('value'))!;
  const label = (await first.evaluate((box) => (box as HTMLInputElement).labels![0]!.innerText))
    .replace(/\s*\d+$/, '')
    .trim();
  return { box: sheet.locator(`input[value="${value}"]`), value, label };
};

test.describe('the all lessons page', () => {
  test('a direct load renders exactly the view in its URL', async ({ freshLearner: page }) => {
    // Three grammar lessons failed one after the other, so the view has rows
    // and its sort and direction have an order to get right.
    await placeCourse(page, ONBOARDED_COURSE);
    const failed = (await readPage(page, '?kind=grammar')).items
      .filter((card) => card.ready)
      .slice(0, 3);
    expect(failed, 'three ready grammar lessons').toHaveLength(3);
    for (const card of failed) await finishThroughApi(page.request, LANG, card.id, { share: 0 });
    const params = '?status=failed&kind=grammar&sort=finishedAt&dir=desc';
    const expected = await readPage(page, params);
    expect(expected.items.map((card) => card.id)).toEqual(failed.map((card) => card.id).reverse());

    await page.goto(list(params));

    await expect(page.getByRole('radio', { name: /^In progress \d+$/ })).toBeChecked();
    await expect(page.getByRole('checkbox', { name: 'Grammar' })).toBeChecked();
    // The count is part of the radio's name (#223): "Passed 3".
    await expect(page.getByRole('radio', { name: /^Passed \d+$/ })).not.toBeChecked();
    // The sort and its direction are one select.
    await expect(page.getByRole('combobox', { name: 'Sort' })).toHaveValue('finishedAt:desc');
    expect(await rowIds(page)).toEqual(expected.items.map((card) => card.id));
  });

  test('the lessons not written yet are out of the list, counted in the panel at its foot', async ({
    onboarded,
  }) => {
    const soon = await readPage(onboarded, '?status=soon');
    const expected = await readPage(onboarded, open());

    // status=soon is no filter of the page any more: it shows the open lessons.
    await onboarded.goto(list('?status=soon'));

    expect(await rowIds(onboarded)).toEqual(inPathOrder(expected.items).map((card) => card.id));
    await expect(rows(onboarded).filter({ hasText: 'Coming soon' })).toHaveCount(0);
    const panel = onboarded.locator('details').filter({ hasText: 'coming soon' });
    // Once every lesson of the level is written, there is nothing to announce.
    if (soon.total === 0) {
      await expect(panel).toHaveCount(0);
      return;
    }
    await expect(panel).toContainText(`${soon.total} lesson`);
    await panel.getByText('See breakdown').click();
    for (const [kind, label] of Object.entries(KIND_LABELS)) {
      await expect(panel.getByRole('listitem').filter({ hasText: label })).toContainText(
        String(soon.counts.kind[kind]),
      );
    }
  });

  test('pages of 20 over the whole level, with a working pager', async ({ onboarded }) => {
    // Over the open lessons: those not written yet are out of the list.
    await skipUnlessPaged(onboarded);
    const { total: levelTotal, pageSize } = await readPage(onboarded, open());
    const pages = Math.ceil(levelTotal / pageSize);

    await onboarded.goto(list());
    const pager = onboarded.getByRole('navigation', { name: 'Pages' });

    await expect(rows(onboarded)).toHaveCount(pageSize);
    await expect(pager.getByText(`1 to ${pageSize} of ${levelTotal}`)).toBeVisible();
    await expect(pager.getByRole('link', { name: `${pages}`, exact: true })).toBeVisible();

    await pager.getByRole('link', { name: 'Next' }).click();

    await expect(onboarded).toHaveURL(/\/lessons\?page=2$/);
    await expect(pager.locator('[aria-current="page"]')).toHaveText('2');
    await expect(
      pager.getByText(`${pageSize + 1} to ${Math.min(2 * pageSize, levelTotal)} of ${levelTotal}`),
    ).toBeVisible();
  });

  test('a ready row links to its lesson page', async ({ onboarded }) => {
    const ready = (await readPage(onboarded, open())).items.find((card) => card.ready);
    expect(ready, 'a ready lesson on page 1').toBeDefined();

    await onboarded.goto(list());

    await expect(
      onboarded.locator(`[data-lesson="${ready!.id}"]`).getByRole('link'),
    ).toHaveAttribute('href', `/en/learn/${LANG}/lessons/${ready!.id}`);
  });

  test('a hand-edited URL renders the default view', async ({ onboarded }) => {
    const expected = await readPage(onboarded, open());

    await onboarded.goto(list('?sort=foo&page=0'));

    await expect(onboarded.getByRole('combobox', { name: 'Sort' })).toHaveValue('position:asc');
    expect(await rowIds(onboarded)).toEqual(inPathOrder(expected.items).map((card) => card.id));
  });

  test('groups put a header wherever the group changes', async ({ onboarded }) => {
    const { items } = await readPage(onboarded, open('?group=kind'));
    const kinds = items.map((card) => card.kind).filter((kind, i, all) => all[i - 1] !== kind);

    await onboarded.goto(list('?group=kind'));

    await expect(
      onboarded.getByRole('region', { name: 'Lessons' }).getByRole('heading', { level: 2 }),
    ).toHaveText(kinds.map((kind) => KIND_LABELS[kind]!));
  });

  test('a box applies as soon as it is checked, and its chip takes it off', async ({
    onboarded,
  }) => {
    const expected = await readPage(onboarded, open('?kind=grammar'));

    await onboarded.goto(list());
    await onboarded.getByRole('checkbox', { name: 'Grammar' }).check();

    await expect(onboarded).toHaveURL(/\/lessons\?kind=grammar$/);
    await expect
      .poll(() => rowIds(onboarded))
      .toEqual(inPathOrder(expected.items).map((card) => card.id));

    await onboarded.getByRole('link', { name: 'Remove Grammar' }).click();

    await expect(onboarded).toHaveURL(/\/lessons$/);
    await expect(onboarded.getByRole('checkbox', { name: 'Grammar' })).not.toBeChecked();
  });

  test('a chip back to a view the form sent earlier still unticks its box', async ({
    onboarded,
  }) => {
    await onboarded.goto(list());
    await onboarded.getByRole('checkbox', { name: 'Grammar' }).check();
    await expect(onboarded).toHaveURL(/\/lessons\?kind=grammar$/);
    await onboarded.getByRole('checkbox', { name: 'Everyday phrases' }).check();
    await expect(onboarded).toHaveURL(/\/lessons\?kind=grammar%2Cfunctions$/);

    // Back to ?kind=grammar, which the form itself sent a moment ago.
    await onboarded.getByRole('link', { name: 'Remove Everyday phrases' }).click();

    await expect(onboarded).toHaveURL(/\/lessons\?kind=grammar$/);
    await expect(onboarded.getByRole('checkbox', { name: 'Everyday phrases' })).not.toBeChecked();
    // The next change sends the form as it is: the removed filter stays off.
    await notStarted(onboarded).check();
    await expect(onboarded).toHaveURL(/\/lessons\?status=todo&kind=grammar$/);
  });

  test('a chip back to a view the form sent but never showed still unticks its box', async ({
    onboarded,
  }) => {
    await onboarded.goto(list());
    await slowNavigations(onboarded, 400);
    // Everyday phrases goes out before Grammar lands: Next drops the Grammar push.
    await onboarded.getByRole('checkbox', { name: 'Grammar' }).check();
    await onboarded.waitForTimeout(100);
    await onboarded.getByRole('checkbox', { name: 'Everyday phrases' }).check();
    await expect(onboarded).toHaveURL(/\/lessons\?kind=grammar%2Cfunctions$/);

    await onboarded.getByRole('link', { name: 'Remove Everyday phrases' }).click();

    await expect(onboarded).toHaveURL(/\/lessons\?kind=grammar$/);
    await expect(onboarded.getByRole('checkbox', { name: 'Everyday phrases' })).not.toBeChecked();
    await notStarted(onboarded).check();
    await expect(onboarded).toHaveURL(/\/lessons\?status=todo&kind=grammar$/);
  });

  // #223. An older view of the form's own, landing while the learner is still
  // clicking, can disable a box they just checked: its count there is 0. The
  // race itself cannot be timed reliably, so this sets the state it leaves.
  // FormData skips a disabled field: the box would stay checked on screen and
  // drop out of the list.
  test('a checked box an older view disabled is still sent with the next change', async ({
    onboarded,
  }) => {
    await onboarded.goto(list());
    const phrases = onboarded.getByRole('checkbox', { name: 'Everyday phrases' });
    await phrases.check();
    await expect(onboarded).toHaveURL(/\/lessons\?kind=functions$/);
    await phrases.evaluate((box: HTMLInputElement) => {
      box.disabled = true;
    });

    await onboarded.getByRole('checkbox', { name: 'Grammar' }).check();

    await expect(onboarded).toHaveURL(/\/lessons\?kind=grammar%2Cfunctions$/);
    await expect(phrases).toBeChecked();
  });

  // #226. The fields used to stay on the old view until the link's landed, so
  // this sent Grammar back with Everyday phrases: Clear filters was undone.
  test('a box checked while Clear filters is on its way starts from the cleared view', async ({
    onboarded,
  }) => {
    await onboarded.goto(list('?kind=grammar'));
    await slowNavigations(onboarded, 400);

    await onboarded.getByRole('link', { name: 'Clear filters' }).click();
    await onboarded.getByRole('checkbox', { name: 'Everyday phrases' }).check();

    await expect(onboarded).toHaveURL(/\/lessons\?kind=functions$/);
    await expect(onboarded.getByRole('checkbox', { name: 'Grammar' })).not.toBeChecked();
  });

  test('a box checked while a chip is on its way starts from the chip’s view', async ({
    onboarded,
  }) => {
    await onboarded.goto(list('?kind=grammar,functions'));
    await slowNavigations(onboarded, 400);

    await onboarded.getByRole('link', { name: 'Remove Everyday phrases' }).click();
    await notStarted(onboarded).check();

    await expect(onboarded).toHaveURL(/\/lessons\?status=todo&kind=grammar$/);
    await expect(onboarded.getByRole('checkbox', { name: 'Everyday phrases' })).not.toBeChecked();
  });

  test('Back while a change is on its way puts the boxes back on the view', async ({
    onboarded,
  }) => {
    // On a phone, where the chips are swiped and Back is close at hand.
    await onboarded.setViewportSize({ width: 390, height: 844 });
    // A view to go back to: the chips live on the page, so no sheet entry
    // stands between the list and the page before it.
    await onboarded.goto(list('?kind=functions'));
    const phrases = onboarded.getByRole('checkbox', { name: 'Everyday phrases' });
    await phrases.uncheck();
    await expect(onboarded).toHaveURL(/\/lessons$/);
    await slowNavigations(onboarded, 1_500);
    const grammar = onboarded.getByRole('checkbox', { name: 'Grammar' });
    await grammar.check();

    // Back drops the Grammar push, onto the view before: the boxes follow it.
    await onboarded.goBack();

    await expect(onboarded).toHaveURL(/\/lessons\?kind=functions$/);
    await expect(phrases).toBeChecked();
    await expect(grammar).not.toBeChecked();
    await notStarted(onboarded).check();
    await expect(onboarded).toHaveURL(/\/lessons\?status=todo&kind=functions$/);
  });

  test('Back onto the view shown keeps what the form applied to it', async ({ onboarded }) => {
    await onboarded.setViewportSize({ width: 390, height: 844 });
    await onboarded.goto(list());
    await onboarded.getByRole('link', { name: 'Filters' }).click();
    const topic = await sheetBox(onboarded, 'Topics');
    await topic.box.check();
    await expect(onboarded).toHaveURL(new RegExp(`/lessons\\?topic=${topic.value}#filters$`));
    await onboarded.getByRole('combobox', { name: 'Sort' }).selectOption('score:asc');
    await expect(onboarded).toHaveURL(
      new RegExp(`/lessons\\?topic=${topic.value}&sort=score#filters$`),
    );
    await onboarded.getByRole('link', { name: 'Close' }).click();

    // Back puts the fields on the view shown: the one the form itself applied.
    await onboarded.goBack();

    await expect(onboarded.locator('#filters')).toBeVisible();
    await expect(topic.box).toBeChecked();
    await expect(onboarded.getByRole('combobox', { name: 'Sort' })).toHaveValue('score:asc');
  });

  test('Back undoes one change, not all of them', async ({ onboarded }) => {
    await onboarded.goto(list());
    await onboarded.getByRole('checkbox', { name: 'Grammar' }).check();
    await expect(onboarded).toHaveURL(/\/lessons\?kind=grammar$/);
    await onboarded.getByRole('radio', { name: /^Not started \d+$/ }).check();
    await expect(onboarded).toHaveURL(/\/lessons\?status=todo&kind=grammar$/);

    await onboarded.goBack();

    await expect(onboarded).toHaveURL(/\/lessons\?kind=grammar$/);
    await expect(onboarded.getByRole('checkbox', { name: 'Grammar' })).toBeChecked();
    await expect(onboarded.getByRole('radio', { name: /^Not started \d+$/ })).not.toBeChecked();
  });

  test('a link taken while a search waits keeps the view it opened', async ({ onboarded }) => {
    await skipUnlessPaged(onboarded);
    await onboarded.clock.install();
    await onboarded.goto(list());
    const pager = onboarded.getByRole('navigation', { name: 'Pages' });
    await expect(pager).toBeVisible();
    // Time stops, so the search typed now waits until the link has landed.
    await onboarded.clock.pauseAt((await onboarded.evaluate(() => Date.now())) + 1_000);
    await onboarded.getByRole('searchbox', { name: 'Search' }).fill('nombres');
    await pager.getByRole('link', { name: 'Next' }).click();
    await expect(onboarded).toHaveURL(/\/lessons\?page=2$/);

    // The waiting search would have sent the reset form, which has no page:
    // a navigation, so a request for the view that does not come.
    const stray = onboarded
      .waitForRequest(
        (request) => request.headers()['rsc'] === '1' && !request.headers()['next-router-prefetch'],
        { timeout: 2_000 },
      )
      .then(
        (request) => request.url(),
        () => null,
      );
    await onboarded.clock.runFor(1_000);

    expect(await stray).toBeNull();
    await expect(onboarded).toHaveURL(/\/lessons\?page=2$/);
  });

  test('a fold stays open when its last box is unticked', async ({ onboarded }) => {
    await onboarded.goto(list());
    await onboarded.locator('summary', { hasText: 'Topics' }).click();
    const box = onboarded
      .getByRole('group', { name: 'Topics' })
      .getByRole('checkbox', { disabled: false })
      .first();

    await box.check();
    await expect(onboarded).toHaveURL(/\/lessons\?topic=/);
    await box.uncheck();
    await expect(onboarded).toHaveURL(/\/lessons$/);

    await expect(box).toBeVisible();
  });

  test('Next at the bottom of a page opens the next one at its top', async ({ onboarded }) => {
    await skipUnlessPaged(onboarded);
    await onboarded.setViewportSize({ width: 1280, height: 800 });
    await onboarded.goto(list());
    // From lg the pane scrolls, not the window.
    await onboarded
      .locator('[data-scroll-pane]')
      .evaluate((pane) => pane.scrollTo({ top: pane.scrollHeight }));

    await onboarded
      .getByRole('navigation', { name: 'Pages' })
      .getByRole('link', { name: 'Next' })
      .click();

    await expect(onboarded).toHaveURL(/\/lessons\?page=2$/);
    await expect(rows(onboarded).first()).toBeInViewport();
  });

  test('a select keeps the focus when it changes the list', async ({ onboarded }) => {
    await onboarded.goto(list());
    const sort = onboarded.getByRole('combobox', { name: 'Sort' });
    await sort.focus();
    await sort.selectOption('score:asc');

    await expect(onboarded).toHaveURL(/\/lessons\?sort=score$/);
    await expect(sort).toBeFocused();
  });

  test('Clear filters puts the selects back on the default view', async ({ onboarded }) => {
    // Loaded on sort=score, so the select was mounted with score as its default.
    await onboarded.goto(list('?kind=grammar&sort=score&group=kind'));

    await onboarded.getByRole('link', { name: 'Clear filters' }).click();

    await expect(onboarded).toHaveURL(/\/lessons$/);
    await expect(onboarded.getByRole('combobox', { name: 'Sort' })).toHaveValue('position:asc');
    await expect(onboarded.getByRole('combobox', { name: 'Group' })).toHaveValue('none');
  });

  test('a search applies once the typing stops', async ({ onboarded }) => {
    await onboarded.goto(list());
    await onboarded.getByRole('searchbox', { name: 'Search' }).fill('nombres');

    await expect(onboarded).toHaveURL(/\/lessons\?q=nombres$/);
    await expect(onboarded.getByRole('link', { name: 'Remove “nombres”' })).toBeVisible();
  });

  test('a search typed before the page hydrates still applies', async ({ onboarded }) => {
    // Next's scripts are held, so the box is typed in while the page is plain
    // HTML: on a fast browser the race this covers would otherwise rarely happen.
    // Scripts only: the stylesheet shares the folder, and holding it holds the paint.
    let release!: () => void;
    const held = new Promise<void>((resolve) => (release = resolve));
    await onboarded.route(/\/_next\/static\/.*\.js$/, async (route) => {
      await held;
      await route.continue();
    });

    await onboarded.goto(list(), { waitUntil: 'domcontentloaded' });
    await onboarded.getByRole('searchbox', { name: 'Search' }).fill('nombres');
    release();

    await expect(onboarded).toHaveURL(/\/lessons\?q=nombres$/);
    await expect(onboarded.getByRole('searchbox', { name: 'Search' })).toHaveValue('nombres');
  });

  test('on a phone, the chips show and the topics open as a sheet', async ({ onboarded }) => {
    await onboarded.setViewportSize({ width: 390, height: 844 });
    await onboarded.goto(list());
    const sheet = onboarded.locator('#filters');

    // The statuses and kinds are on the page, the topics and themes behind Filters.
    await expect(onboarded.getByRole('checkbox', { name: 'Grammar' })).toBeVisible();
    await expect(sheet).toBeHidden();
    await onboarded.getByRole('link', { name: 'Filters' }).click();
    const topic = await sheetBox(onboarded, 'Topics');
    await expect(topic.box).toBeVisible();
    await onboarded.getByRole('button', { name: 'Show the lessons' }).click();
    await expect(sheet).toBeHidden();
  });

  test('on a phone, Back onto the open sheet shows its view', async ({ onboarded }) => {
    await onboarded.setViewportSize({ width: 390, height: 844 });
    await onboarded.goto(list());
    const sheet = onboarded.locator('#filters');
    await onboarded.getByRole('link', { name: 'Filters' }).click();
    const first = await sheetBox(onboarded, 'Topics');
    await first.box.check();
    await expect(onboarded).toHaveURL(new RegExp(`/lessons\\?topic=${first.value}#filters$`));
    const second = await sheetBox(onboarded, 'Topics', 1);
    await second.box.check();
    await expect(onboarded).toHaveURL(
      new RegExp(`/lessons\\?topic=${first.value}%2C${second.value}#filters$`),
    );

    await onboarded.goBack();
    await onboarded.goBack();

    // The entry the Filters link made: the sheet open over the unfiltered list.
    await expect(onboarded).toHaveURL(/\/lessons#filters$/);
    await expect(sheet).toBeVisible();
    await expect(first.box).not.toBeChecked();
    await expect(onboarded.getByRole('link', { name: `Remove ${first.label}` })).toBeHidden();
    await onboarded.goBack();
    await expect(sheet).toBeHidden();
    await onboarded.goForward();
    await expect(sheet).toBeVisible();
  });

  test('on a phone, Back onto the closed sheet shows its view', async ({ onboarded }) => {
    await onboarded.setViewportSize({ width: 390, height: 844 });
    await onboarded.goto(list());
    await onboarded.getByRole('link', { name: 'Filters' }).click();
    const topic = await sheetBox(onboarded, 'Topics');
    await topic.box.check();
    await expect(onboarded).toHaveURL(new RegExp(`/lessons\\?topic=${topic.value}#filters$`));
    await onboarded.getByRole('button', { name: 'Show the lessons' }).click();
    await onboarded.getByRole('link', { name: `Remove ${topic.label}` }).click();
    await expect(onboarded).toHaveURL(/\/lessons$/);

    await onboarded.goBack();

    // The entry Show the lessons made: the sheet closed over the topic's list.
    await expect(onboarded).toHaveURL(new RegExp(`/lessons\\?topic=${topic.value}#?$`));
    await expect(onboarded.getByRole('link', { name: `Remove ${topic.label}` })).toBeVisible();
    await expect(onboarded.locator('#filters')).toBeHidden();
  });

  test('on a phone, Show the lessons while a change is on its way closes the sheet', async ({
    onboarded,
  }) => {
    await onboarded.setViewportSize({ width: 390, height: 844 });
    await onboarded.goto(list());
    await onboarded.getByRole('link', { name: 'Filters' }).click();
    await slowNavigations(onboarded, 800);
    const topic = await sheetBox(onboarded, 'Topics');
    await topic.box.check();

    await onboarded.getByRole('button', { name: 'Show the lessons' }).click();

    // The change was sent from the open sheet: landing, it must not reopen it.
    // "#?": on a loaded runner it can land before the click, and nothing is sent again.
    await expect(onboarded).toHaveURL(new RegExp(`/lessons\\?topic=${topic.value}#?$`));
    await expect(onboarded.getByRole('link', { name: `Remove ${topic.label}` })).toBeVisible();
    await onboarded.reload();
    await expect(onboarded.locator('#filters')).toBeHidden();
  });

  test('on a phone, Close while a change is on its way leaves the sheet closed, and Filters opens it', async ({
    onboarded,
  }) => {
    await onboarded.setViewportSize({ width: 390, height: 844 });
    await onboarded.goto(list());
    const sheet = onboarded.locator('#filters');
    await onboarded.getByRole('link', { name: 'Filters' }).click();
    await slowNavigations(onboarded, 800);
    const topic = await sheetBox(onboarded, 'Topics');
    await topic.box.check();

    await sheet.getByRole('link', { name: 'Close' }).click();

    // Landing with the open sheet's hash, the URL would say open over a closed
    // sheet, and Filters would set a fragment it already has.
    await expect(onboarded).toHaveURL(new RegExp(`/lessons\\?topic=${topic.value}#?$`));
    await expect(onboarded.getByRole('link', { name: `Remove ${topic.label}` })).toBeVisible();
    await expect(sheet).toBeHidden();
    await onboarded.getByRole('link', { name: /^Filters/ }).click();
    await expect(sheet).toBeVisible();
  });

  test('on a phone, Filters while a search is on its way can still be closed', async ({
    onboarded,
  }) => {
    await onboarded.setViewportSize({ width: 390, height: 844 });
    await onboarded.goto(list());
    const sheet = onboarded.locator('#filters');
    await slowNavigations(onboarded, 800);
    const sent = onboarded.waitForRequest(
      (request) =>
        request.url().includes('q=nombres') &&
        request.headers()['rsc'] === '1' &&
        !request.headers()['next-router-prefetch'],
    );
    await onboarded.getByRole('searchbox', { name: 'Search' }).fill('nombres');
    await sent;

    await onboarded.getByRole('link', { name: /^Filters/ }).click();

    // Landing without the hash, the URL would say closed under the open sheet,
    // and Close would set a fragment it already has.
    await expect(onboarded).toHaveURL(/\/lessons\?q=nombres#filters$/);
    await expect(onboarded.getByRole('link', { name: 'Remove “nombres”' })).toBeAttached();
    await expect(sheet).toBeVisible();
    await sheet.getByRole('link', { name: 'Close' }).click();
    await expect(sheet).toBeHidden();
  });

  test('without JavaScript, the phone sheet applies its boxes', async ({ browser, onboarded }) => {
    const context = await browser.newContext({
      storageState: await onboarded.context().storageState(),
      javaScriptEnabled: false,
      viewport: { width: 390, height: 844 },
    });
    const page = await context.newPage();

    await page.goto(list());
    await page.getByRole('link', { name: 'Filters' }).click();
    const topic = await sheetBox(page, 'Topics');
    await topic.box.check();
    await page.getByRole('button', { name: 'Show the lessons' }).click();

    await expect(page).toHaveURL(new RegExp(`topic=${topic.value}`));
    await expect(topic.box).toBeHidden();
    await context.close();
  });

  // #223: a kind and a topic it has no lesson of always gave 0. The server
  // render greys those boxes out, so this holds without JavaScript.
  test('without JavaScript, each box shows its count and a box at 0 is disabled', async ({
    browser,
    onboarded,
  }) => {
    const context = await browser.newContext({
      storageState: await onboarded.context().storageState(),
      javaScriptEnabled: false,
    });
    const page = await context.newPage();
    const box = (block: string, value: string) =>
      page.locator(`input[name="${block}"][value="${value}"]`);
    const expected = await readPage(page, open('?kind=functions'));
    const empty = Object.entries(expected.counts.topic).find(([, count]) => count === 0)?.[0];
    expect(empty, 'a topic with no Everyday phrases lesson').toBeDefined();

    await page.goto(list('?kind=functions'));
    for (const [block, counts] of Object.entries(expected.counts)) {
      for (const [value, count] of Object.entries(counts)) {
        // Coming soon is no progress radio: those lessons are out of the list.
        if (block === 'status' && value === 'soon') continue;
        // The label ends with its count: "Pronouns 0", never mistaken for "Pronouns 10".
        // A kind's tile says it before the level's total: "Grammar 10 open · 68".
        await expect(page.locator('label').filter({ has: box(block, value) })).toHaveText(
          new RegExp(block === 'kind' ? `(^|\\D)${count} open` : `(^|\\D)${count}$`),
        );
        if (count === 0) {
          await expect(box(block, value)).toBeDisabled();
        } else {
          await expect(box(block, value)).toBeEnabled();
        }
      }
    }

    // Checked, a box at 0 stays enabled, so it can be unticked.
    await page.goto(list(`?kind=functions&topic=${empty}`));
    await expect(box('topic', empty!)).toBeChecked();
    await expect(box('topic', empty!)).toBeEnabled();
    await context.close();
  });

  test('without JavaScript, the form still filters and the pager still pages', async ({
    browser,
    onboarded,
  }) => {
    const context = await browser.newContext({
      storageState: await onboarded.context().storageState(),
      javaScriptEnabled: false,
    });
    const page = await context.newPage();
    const expected = await readPage(page, open('?kind=grammar&sort=position&dir=desc'));

    await page.goto(list());
    await page.getByRole('checkbox', { name: 'Grammar' }).check();
    await page.getByRole('combobox', { name: 'Sort' }).selectOption('position:desc');
    await page.getByRole('button', { name: 'Apply' }).click();

    await expect(page).toHaveURL(/kind=grammar/);
    // Without JavaScript the sort and its direction go as one field, order.
    await expect(page).toHaveURL(/order=position%3Adesc/);
    expect(await rowIds(page)).toEqual(inPathOrder(expected.items).map((card) => card.id));

    if (expected.total > expected.pageSize) {
      await page
        .getByRole('navigation', { name: 'Pages' })
        .getByRole('link', { name: '2' })
        .click();
      await expect(page).toHaveURL(/page=2/);
      await expect(page).toHaveURL(/kind=grammar/);
    }
    await context.close();
  });

  test('a search without accents finds a title with them, in every interface language', async ({
    onboarded,
  }) => {
    // The first accented title of the level, wherever it is.
    let accented: Card | undefined;
    for (let n = 1; accented === undefined; n += 1) {
      const { items, total, pageSize } = await readPage(onboarded, open(`?page=${n}`));
      accented = items.find((card) => card.title.normalize('NFD') !== card.title);
      if (n * pageSize >= total) break;
    }
    expect(accented, 'a French title with an accent').toBeDefined();
    const bare = accented!.title.normalize('NFD').replace(/\p{M}/gu, '');

    for (const locale of ['en', 'fr', 'de']) {
      await onboarded.goto(list(`?q=${encodeURIComponent(bare)}`, locale));
      await expect(onboarded.locator(`[data-lesson="${accented!.id}"]`)).toBeVisible();
    }
  });

  test('a German word typed with ae, oe or ue finds its ä, ö or ü, in every interface language', async ({
    onboarded,
  }) => {
    const lang = SECOND_COURSE.lang;
    await placeCourse(onboarded, SECOND_COURSE);
    // The first word of the level with an umlaut, wherever it is, as maedchen for Mädchen.
    let found: { card: Card; word: string } | undefined;
    for (let n = 1; found === undefined; n += 1) {
      const { items, total, pageSize } = await readPage(onboarded, open(`?page=${n}`), lang);
      for (const card of items) {
        const word = `${card.title} ${card.summary}`.match(/\p{L}*[äöü]\p{L}*/iu)?.[0];
        if (word !== undefined && found === undefined) found = { card, word };
      }
      if (n * pageSize >= total) break;
    }
    expect(found, 'a German word with ä, ö or ü').toBeDefined();
    const typed = found!.word
      .toLowerCase()
      .replace(/ä/g, 'ae')
      .replace(/ö/g, 'oe')
      .replace(/ü/g, 'ue');
    const params = `?q=${encodeURIComponent(typed)}`;
    const expected = await readPage(onboarded, open(params), lang);

    for (const locale of ['en', 'fr', 'de']) {
      await onboarded.goto(list(params, locale, lang));
      await expect(onboarded.locator(`[data-lesson="${found!.card.id}"]`)).toBeVisible();
      expect(await rowIds(onboarded)).toEqual(inPathOrder(expected.items).map((card) => card.id));
    }
  });

  test.describe('who can open it', () => {
    test('a signed out visitor is sent to the login page', async ({ page }) => {
      await page.goto(list());
      await expect(page).toHaveURL(/\/login$/);
    });

    test('a language the learner does not study opens onboarding with it picked', async ({
      onboarded,
    }) => {
      await onboarded.goto(list('', 'en', 'en'));
      await expect(onboarded).toHaveURL(/\/en\/onboarding\?lang=en$/);
    });

    test('a course with no level opens its own level step', async ({ freshLearner }) => {
      await enrol(freshLearner, 'de', 30);
      await freshLearner.goto(list('', 'en', 'de'));
      await expect(freshLearner).toHaveURL(/\/en\/onboarding\?lang=de$/);
    });

    test('an unlearnable language is a 404, not onboarding', async ({ onboarded }) => {
      const response = await onboarded.goto(list('', 'en', 'zz'));
      expect(response?.status()).toBe(404);
    });
  });
});
