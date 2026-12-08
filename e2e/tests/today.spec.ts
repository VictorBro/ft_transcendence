import type { Page } from '@playwright/test';

import { finishThroughApi } from '../support/lesson-play';
import {
  expect,
  goalChoice,
  levelChoice,
  ONBOARDED_COURSE,
  pickLevel,
  placeCourse,
  test,
} from '../support/session';

/**
 * The course home as the daily goal page (#86). The numbers come from the API
 * rather than from the seed, so new content does not break the assertions.
 */

interface Card {
  id: string;
  title: string;
  level: string;
}

interface Today {
  target: number;
  met: boolean;
  done: Card[];
  proposed: Card[];
  extra: Card[];
  streak: { current: number; best: number; today: boolean };
  progress: {
    total: number;
    attempted: number;
    passed: number;
    needed: number;
    comingSoon: number;
    complete: boolean;
  };
  levelAfter: string | null;
}

const readToday = async (page: Page, lang: string): Promise<Today> => {
  const response = await page.request.get(`/api/courses/${lang}/today`);
  expect(response.status()).toBe(200);
  return response.json();
};

const home = (lang: string) => `/en/learn/${lang}`;

test.describe('the daily goal page', () => {
  test('a fresh day proposes the target, with one Next up', async ({ onboarded }) => {
    await placeCourse(onboarded, ONBOARDED_COURSE);
    // The shared account: read what it has done today rather than assume none.
    const today = await readToday(onboarded, ONBOARDED_COURSE.lang);
    expect(today.met).toBe(false);
    const done = today.done.length;

    await onboarded.goto(home(ONBOARDED_COURSE.lang));
    const card = onboarded.getByRole('region', { name: 'Today' });

    if (today.streak.current === 0) {
      await expect(onboarded.getByText('No streak yet')).toBeAttached();
    }
    // The ring is the goal: lessons done over the target.
    const ring = card.getByRole('progressbar', { name: 'Daily goal' });
    await expect(ring).toHaveAttribute('aria-valuenow', String(done));
    await expect(ring).toHaveAttribute('aria-valuemax', String(today.target));
    await expect(card.getByText('Next up', { exact: true })).toBeVisible();

    const start = card.getByRole('link', { name: 'Start' });
    await expect(start).toHaveCount(1);
    await expect(start).toHaveAttribute(
      'href',
      `/en/learn/${ONBOARDED_COURSE.lang}/lessons/${today.proposed[0]!.id}`,
    );

    // The rest of the goal, then lessons past it: three cards at most.
    const then = onboarded.getByRole('region', { name: 'Then' });
    const upcoming = [...today.proposed.slice(1), ...today.extra].slice(0, 3);
    await expect(then.getByRole('listitem')).toHaveCount(upcoming.length);
    for (const lesson of upcoming) {
      await expect(
        then.locator(`a[href="/en/learn/${ONBOARDED_COURSE.lang}/lessons/${lesson.id}"]`),
      ).toHaveCount(1);
    }
    await expect(then.getByRole('link', { name: 'All lessons' })).toHaveAttribute(
      'href',
      `/en/learn/${ONBOARDED_COURSE.lang}/lessons`,
    );

    const { total, attempted, passed, needed, comingSoon } = today.progress;
    const stats = onboarded.getByRole('list', { name: 'Level in numbers' });
    await expect(stats.getByRole('listitem').filter({ hasText: 'Attempted' })).toContainText(
      `${attempted}/${total}`,
    );
    await expect(stats.getByRole('listitem').filter({ hasText: 'Passed' })).toContainText(
      `${passed}/${needed}`,
    );
    const level = onboarded.getByRole('region', { name: `Level ${ONBOARDED_COURSE.level}` });
    await expect(level).toContainText(`Passed ${passed}`);
    if (comingSoon > 0) {
      await expect(stats.getByRole('listitem').filter({ hasText: 'Coming soon' })).toContainText(
        String(comingSoon),
      );
      await expect(level).toContainText(`Coming soon ${comingSoon}`);
    }
  });

  // View source: the proposal is in the server's HTML, so it needs no JavaScript.
  test('the page renders the proposal without JavaScript', async ({ onboarded }) => {
    await placeCourse(onboarded, ONBOARDED_COURSE);
    const today = await readToday(onboarded, ONBOARDED_COURSE.lang);
    const shown = today.met ? today.done : today.proposed;

    const html = await (await onboarded.request.get(home(ONBOARDED_COURSE.lang))).text();

    // Each lesson by its link, which holds the id: a title would need React's
    // escaping of &, <, >, " and ' copied here.
    expect(html).toContain('role="progressbar"');
    for (const lesson of shown) {
      expect(html).toContain(`/en/learn/${ONBOARDED_COURSE.lang}/lessons/${lesson.id}`);
    }
  });

  /**
   * One learner through a whole day, since every account costs a signup: a
   * lesson not passed, then the goal met, raised, and the level changed and
   * back. Goal 10 is one lesson a day. The level complete card has its own
   * test, in level-complete.spec.ts.
   */
  test('a day of lessons: goal met, raised, and the level changed', async ({
    freshLearner: page,
  }) => {
    const lang = ONBOARDED_COURSE.lang;
    await placeCourse(page, { lang, level: 'A1', dailyGoal: 10 });
    const first = await readToday(page, lang);
    const [lesson] = first.proposed;
    expect(lesson).toBeDefined();

    // Not passed, but it counts for today: the goal of one lesson is met.
    await finishThroughApi(page.request, lang, lesson!.id, { share: 0 });
    await page.goto(home(lang));
    const card = page.getByRole('region', { name: 'Today' });
    const ring = card.getByRole('progressbar', { name: 'Daily goal' });
    await expect(card.getByText('Daily goal reached')).toBeVisible();
    await expect(
      card.getByRole('list', { name: 'Done today' }).getByRole('listitem'),
    ).toContainText(['Not passed yet, 0%']);
    await expect(card.getByRole('link', { name: 'Start' })).toHaveCount(0);
    await expect(page.getByText('1 day streak')).toBeAttached();

    // Raised after it was met: one done of three, two proposed, and today still counts.
    await goalChoice(page, '30').check();
    await expect(ring).toHaveAttribute('aria-valuemax', '3');
    await expect(ring).toHaveAttribute('aria-valuenow', '1');
    await expect(card.getByRole('link', { name: 'Start' })).toHaveCount(1);
    await expect(page.getByText('1 day streak')).toBeAttached();

    // A2 proposes A2 lessons, and the A1 lesson done today stays in done, badged.
    const save = page.getByRole('button', { name: 'Save' });
    await pickLevel(page, 'A2');
    await save.click();
    await expect(save).toHaveCount(0);
    const a2 = await readToday(page, lang);
    if (a2.proposed.length > 0) {
      await expect(card.getByRole('link', { name: 'Start' }).first()).toHaveAttribute(
        'href',
        `/en/learn/${lang}/lessons/${a2.proposed[0]!.id}`,
      );
    }
    await expect(card.getByText('A1', { exact: true })).toBeVisible();

    // Back at A1, its progress was kept.
    await pickLevel(page, 'A1');
    await save.click();
    await expect(save).toHaveCount(0);
    await expect(levelChoice(page, 'A1')).toBeChecked();
    await expect(
      page
        .getByRole('list', { name: 'Level in numbers' })
        .getByRole('listitem')
        .filter({ hasText: 'Attempted' }),
    ).toContainText(/^1\/\d+/);
  });
});
