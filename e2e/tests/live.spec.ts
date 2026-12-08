import type { Page } from '@playwright/test';

import {
  type ConsoleViolation,
  formatViolations,
  settle,
  watchConsole,
} from '../support/console-guard';
import { liveConnection } from '../support/live';
import {
  expect,
  goalChoice,
  levelChoice,
  pickLevel,
  placeCourse,
  SECOND_COURSE,
  test,
} from '../support/session';

const course = `/en/learn/${SECOND_COURSE.lang}`;

/**
 * Opens the course in a second tab of the same context (same session, so the
 * same user room) and waits until its socket is in that room: a write made
 * before then could send its event to nobody.
 */
async function openOtherTab(first: Page): Promise<{ other: Page; violations: ConsoleViolation[] }> {
  const other = await first.context().newPage();
  const violations = watchConsole(other);
  const live = liveConnection(other);
  await other.goto(course);
  await live;
  return { other, violations };
}

/**
 * A course write in one tab reaches the account's other open tabs over the
 * gateway, which re-render the page from the server. SECOND_COURSE, since
 * placeCourse re-pins its goal and level for every test.
 */
test.describe('live course updates', () => {
  test('a goal changed in one tab shows in the other', async ({ onboarded }) => {
    await placeCourse(onboarded, SECOND_COURSE);
    const { other, violations } = await openOtherTab(onboarded);
    try {
      await onboarded.goto(course);
      await goalChoice(onboarded, '60').check();

      await expect(goalChoice(other, '60')).toBeChecked();
      await settle(other);
      expect(violations, `the other tab logged:\n${formatViolations(violations)}\n`).toEqual([]);
    } finally {
      await other.close();
    }
  });

  test('a level changed in one tab shows in the other', async ({ onboarded }) => {
    await placeCourse(onboarded, SECOND_COURSE);
    const { other, violations } = await openOtherTab(onboarded);
    try {
      await expect(levelChoice(other, SECOND_COURSE.level)).toBeChecked();

      await onboarded.goto(course);
      await pickLevel(onboarded, 'B2');
      await onboarded.getByRole('button', { name: 'Save' }).click();

      await expect(levelChoice(other, 'B2')).toBeChecked();
      await settle(other);
      expect(violations, `the other tab logged:\n${formatViolations(violations)}\n`).toEqual([]);
    } finally {
      await other.close();
    }
  });
});
