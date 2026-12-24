import { defineConfig, devices } from '@playwright/test';

/**
 * Runs against the PRODUCTION compose stack, never against `next dev`.
 *
 * The console gate only means something on a production build: the dev server
 * emits hydration and fast-refresh warnings that would either fail every run or
 * force an allowlist wide enough to hide real regressions.
 *
 *   docker compose -f compose.yml -f compose.prod.yml up -d --build --wait
 *   pnpm --filter @ft/e2e run test:e2e
 *
 * No `webServer` block on purpose. Compose owns the lifecycle in both CI and
 * `make test-e2e`, and a second owner racing it produces "port already in use"
 * on some runs and a stale build on others.
 */

const baseURL = process.env.E2E_BASE_URL ?? 'https://localhost';

// The restart spec takes the API from every test beside it and from SSR, so it
// runs alone, after the suite: E2E_RESTART=1 (see the e2e workflow and make
// playwright).
const restartRun = Boolean(process.env.E2E_RESTART);

// CI runs each browser in parts, a job each (see the e2e workflow), cut so the
// jobs take about the same time:
//   lesson   the specs that play lessons in the browser;
//   rest     every other spec: a new one lands here without anyone listing it;
//   content  the @content tests, which play up to 12 French A1 lessons of each
//            kind. Chromium only: the other engines skip them, so they have no
//            such job.
// Unset, everything runs.
const PARTS = ['lesson', 'rest', 'content'];
const part = process.env.E2E_PART;
if (part !== undefined && !PARTS.includes(part)) {
  throw new Error(`E2E_PART must be one of ${PARTS.join(', ')}, not ${part}`);
}
const LESSON_SPECS = ['**/lesson.spec.ts', '**/lesson-regressions.spec.ts', '**/roadmap.spec.ts'];

export default defineConfig({
  testDir: './tests',
  outputDir: './test-results',
  ...(part === 'lesson' ? { testMatch: LESSON_SPECS } : {}),
  ...(part === 'rest' ? { testIgnore: LESSON_SPECS } : {}),
  fullyParallel: true,
  grep: restartRun ? /@restart/ : part === 'content' ? /@content/ : undefined,
  grepInvert: restartRun ? undefined : part === 'lesson' ? /@restart|@content/ : /@restart/,

  // A .only left in a spec silently narrows the suite to one test and the gate
  // still reports green.
  forbidOnly: Boolean(process.env.CI),

  // Zero retries by design. These specs assert on console output, so a retry
  // that passes second time is a flaky app, not a flaky test, and hiding it
  // defeats the gate.
  retries: 0,
  // Each worker launches a browser beside the compose stack. Four Firefox
  // workers can saturate a local runner and time out even closing a context.
  // A CI job has the runner's four CPUs to itself and holds three; --workers
  // overrides both.
  workers: restartRun ? 1 : process.env.CI ? 3 : 2,

  reporter: process.env.CI
    ? [['github'], ['html', { open: 'never', outputFolder: 'playwright-report' }]]
    : [['list'], ['html', { open: 'never', outputFolder: 'playwright-report' }]],

  timeout: 30_000,
  expect: { timeout: 10_000 },

  use: {
    baseURL,
    // Caddy signs with its own internal CA (`local_certs`), which no runner
    // trusts. Terminating TLS is still exercised; only the chain is skipped.
    ignoreHTTPSErrors: true,
    // The column default, so a new account never syncs its zone mid-test. The
    // spec that tests the sync sets its own.
    timezoneId: 'UTC',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'off',
  },

  // The additional browsers minor: every spec runs on all three engines. A spec
  // that cannot hold on one of them says so with a test.skip naming the engine
  // and the reason, never by dropping the project. Run one with --project.
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
    {
      name: 'firefox',
      use: { ...devices['Desktop Firefox'] },
    },
    {
      name: 'webkit',
      use: { ...devices['Desktop Safari'] },
    },
  ],
});
