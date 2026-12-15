import { ONBOARDED_COURSE } from './session';

/**
 * Single list of what the gates walk. Adding a page means adding it here, and
 * the console gate then covers it automatically. A page behind requireUser()
 * also needs `onboarded`, or the gate checks the login page it bounces to.
 */

export interface PageRoute {
  /** Path relative to baseURL. */
  path: string;
  /** Used as the test title, so it reads as a sentence in the report. */
  name: string;
  /** Defaults to 200. Set it where a page is expected to answer otherwise. */
  expectedStatus?: number;
  /**
   * Visited as the onboarded account from session.ts rather than anonymously.
   * Onboarded because the course home sends a learner without a placed course
   * away, and every other page renders for that learner too.
   */
  onboarded?: boolean;
  /** Lists other learners with their avatars: see isRemovedAvatar. */
  othersAvatars?: boolean;
}

/**
 * Rendered HTML pages. Every one of these goes through the console gate.
 *
 * /api/docs and the 404 are here because the gate guards a rejection criterion,
 * and both are surfaces an evaluator actually opens: /api/docs is printed by
 * `make` and is third-party Swagger UI whose console output is not ours, and the
 * 404 page is rendered by Next but was previously only checked over HTTP, so
 * nothing watched its console. /grafana/login is the /api/docs case again:
 * `make` prints it, and its console output is Grafana's.
 */
// Pinned to /en: the suite exercises one known language deterministically
// rather than relying on Accept-Language negotiation picking the same default
// locale on every runner. /api/docs, /grafana/login and the not-found probe
// stay unprefixed for two different reasons: Caddy routes the first two past
// Next entirely; the probe is left bare on purpose, so that walking it
// also proves the middleware prefixes an unknown URL before [locale]/[...rest]
// answers 404.
export const PAGE_ROUTES: PageRoute[] = [
  { path: '/en', name: 'home' },
  { path: '/en/privacy', name: 'privacy policy' },
  { path: '/en/terms', name: 'terms of service' },
  // The Show password buttons are drawn once hydrated: a mismatch there would
  // log a hydration warning on these two pages.
  { path: '/en/login', name: 'login' },
  { path: '/en/signup', name: 'signup' },
  { path: '/api/docs', name: 'api docs' },
  { path: '/grafana/login', name: 'grafana login' },
  { path: '/this-route-does-not-exist', name: 'not found', expectedStatus: 404 },
  { path: `/en/learn/${ONBOARDED_COURSE.lang}`, name: 'course home', onboarded: true },
  {
    path: `/en/learn/${ONBOARDED_COURSE.lang}/achievements`,
    name: 'achievements',
    onboarded: true,
  },
  { path: `/en/learn/${ONBOARDED_COURSE.lang}/lessons`, name: 'all lessons', onboarded: true },
  // The start control, since the fixture account has no run open. The countdown
  // on a live question is a local timer and issues no requests, so neither state
  // keeps the page from reaching networkidle.
  {
    path: `/en/learn/${ONBOARDED_COURSE.lang}/placement`,
    name: 'placement exam',
    onboarded: true,
  },
  // Not started on the fixture account: the lesson page with its Start button.
  {
    path: `/en/learn/${ONBOARDED_COURSE.lang}/lessons/fr-subject-pronouns`,
    name: 'lesson page',
    onboarded: true,
  },
  { path: '/en/onboarding', name: 'onboarding', onboarded: true },
  { path: '/en/chat', name: 'messages', onboarded: true },
  { path: '/en/friends', name: 'friends', onboarded: true, othersAvatars: true },
  // /users/[id] has no fixed id: friends.spec.ts and messages.spec.ts watch its
  // console and measure it at 360.
  { path: '/en/profile', name: 'profile', onboarded: true },
  { path: '/en/profile/edit', name: 'edit profile', onboarded: true },
  { path: '/en/settings/2fa', name: 'two-factor settings', onboarded: true },
  { path: '/en/settings/appearance', name: 'appearance settings', onboarded: true },
];

/** JSON endpoints, checked with the request context rather than a browser. */
export const JSON_ROUTES: PageRoute[] = [
  { path: '/healthz', name: 'web healthcheck' },
  { path: '/api/health', name: 'api healthcheck' },
];

/**
 * Subject rejection criterion: the legal pages must exist and carry real text.
 * Mirrors LEGAL_MINIMUM_CHARACTERS in apps/web/lib/legal/legal.ts, which a unit test
 * already asserts on the source data. This is the same floor measured on the
 * rendered page, so a routing or layout regression cannot hide behind a passing
 * unit test.
 */
export const LEGAL_MINIMUM_CHARACTERS = 1500;

export const LEGAL_ROUTES: PageRoute[] = [
  { path: '/en/privacy', name: 'privacy policy' },
  { path: '/en/terms', name: 'terms of service' },
];

/**
 * Every page that must expose the legal links, split by whether reaching it
 * needs a session. Every shell renders the same LegalFooter and labels that nav
 * from the Footer.legalNav key, so one assertion covers each list. These routes
 * are pinned to /en, so the value read is the English one.
 *
 * These exist because the footer was previously only checked on "/", which let
 * the signed-in shells ship with no footer at all while the test titled "every
 * page" stayed green.
 */
// Prefixed like the lists above, and for the same reason: an unprefixed path
// only reaches the page through a middleware redirect, so a broken href would
// still land somewhere green and the assertion would prove nothing about the
// locale the reader is actually in.
export const PUBLIC_FOOTER_ROUTES: PageRoute[] = [
  { path: '/en', name: 'home' },
  // The 404 is the one page whose footer depends on the catch-all under
  // [locale] resolving: lose that and Next answers with the bare page it ships,
  // which has no footer at all. It lost its footer once already, unnoticed.
  { path: '/en/this-route-does-not-exist', name: 'not found', expectedStatus: 404 },
  { path: '/en/privacy', name: 'privacy policy' },
  { path: '/en/terms', name: 'terms of service' },
  { path: '/en/login', name: 'login' },
  { path: '/en/signup', name: 'signup' },
];

/**
 * Same, for the routes behind requireUser(). Taken from PAGE_ROUTES since every
 * signed-in page renders a shell with the footer, so the two cannot drift.
 * /learn and /dashboard are absent on purpose: both only redirect.
 */
export const AUTHENTICATED_FOOTER_ROUTES: PageRoute[] = PAGE_ROUTES.filter(
  (route) => route.onboarded,
);
