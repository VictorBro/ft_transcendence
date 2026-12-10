/**
 * The reader's appearance choices: light, dark or the system's, an accent
 * colour and a background. Per device, never per account: they live in
 * localStorage, and in a cookie of the same name so the server renders <html>
 * with the right attributes and the first paint is already right.
 *
 * Each choice is one attribute on <html>, absent for its default, which the
 * palettes in app/globals.css read:
 *
 *   data-theme  light | dark       absent: follow prefers-color-scheme
 *   data-accent violet | green...  absent: Verso's blue
 *   data-bg     gradient | night... absent: Verso's warm grey
 *   data-cards  tinted             absent: neutral cards
 *
 * This module is the parsing and the strings, shared by the root layout, the
 * pre-paint script and the client store (theme-client.ts).
 */

export const THEME_MODES = ['light', 'dark', 'system'] as const;
export type ThemeMode = (typeof THEME_MODES)[number];

export const ACCENTS = ['violet', 'blue', 'green', 'orange', 'pink', 'graphite'] as const;
export type Accent = (typeof ACCENTS)[number];

export const BACKGROUNDS = [
  'plain',
  'gradient',
  'night',
  'slate',
  'ink',
  'forest',
  'plum',
  'mocha',
] as const;
export type Background = (typeof BACKGROUNDS)[number];

/** The cards, panels and header bar: neutral, or tinted with the accent. */
export const CARD_STYLES = ['plain', 'tinted'] as const;
export type CardStyle = (typeof CARD_STYLES)[number];

export interface ThemePreferences {
  mode: ThemeMode;
  accent: Accent;
  background: Background;
  cards: CardStyle;
}

export type ThemeKind = keyof ThemePreferences;

export const DEFAULT_PREFERENCES: ThemePreferences = {
  mode: 'system',
  accent: 'blue',
  background: 'plain',
  cards: 'plain',
};

const CHOICES: { [K in ThemeKind]: readonly ThemePreferences[K][] } = {
  mode: THEME_MODES,
  accent: ACCENTS,
  background: BACKGROUNDS,
  cards: CARD_STYLES,
};

/** The localStorage key and the cookie name of each choice. */
export const THEME_KEYS: Record<ThemeKind, string> = {
  mode: 'theme-mode',
  accent: 'theme-accent',
  background: 'theme-bg',
  cards: 'theme-cards',
};

/** The attribute on <html> each choice sets. */
export const THEME_ATTRIBUTES = {
  mode: 'data-theme',
  accent: 'data-accent',
  background: 'data-bg',
  cards: 'data-cards',
} as const satisfies Record<ThemeKind, string>;

type ThemeAttribute = (typeof THEME_ATTRIBUTES)[ThemeKind];

/** A year: the choice is the device's until the reader changes it. */
const COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

/** A stored value, or the default when it is missing or no longer offered. */
export function parsePreference<K extends ThemeKind>(kind: K, value: unknown): ThemePreferences[K] {
  const choices = CHOICES[kind] as readonly unknown[];
  return choices.includes(value) ? (value as ThemePreferences[K]) : DEFAULT_PREFERENCES[kind];
}

/** Every choice, from whatever stores them: cookies, localStorage. */
export function parsePreferences(
  read: (key: string) => string | null | undefined,
): ThemePreferences {
  return {
    mode: parsePreference('mode', read(THEME_KEYS.mode)),
    accent: parsePreference('accent', read(THEME_KEYS.accent)),
    background: parsePreference('background', read(THEME_KEYS.background)),
    cards: parsePreference('cards', read(THEME_KEYS.cards)),
  };
}

/** The attributes for <html>, a default left out. Spreads onto JSX. */
export function themeAttributes(
  preferences: ThemePreferences,
): Partial<Record<ThemeAttribute, string>> {
  const attributes: Partial<Record<ThemeAttribute, string>> = {};
  for (const kind of Object.keys(THEME_ATTRIBUTES) as ThemeKind[]) {
    if (preferences[kind] !== DEFAULT_PREFERENCES[kind]) {
      attributes[THEME_ATTRIBUTES[kind]] = preferences[kind];
    }
  }
  return attributes;
}

/** The Set-Cookie value for document.cookie: a default clears the cookie. */
export function preferenceCookie<K extends ThemeKind>(kind: K, value: ThemePreferences[K]): string {
  const name = THEME_KEYS[kind];
  return value === DEFAULT_PREFERENCES[kind]
    ? `${name}=; Path=/; Max-Age=0; SameSite=Lax`
    : `${name}=${value}; Path=/; Max-Age=${COOKIE_MAX_AGE}; SameSite=Lax`;
}

/**
 * --bg of each background, light and dark, for <meta name="theme-color">: the
 * browser's own bar matches the page. lib/theme-contrast.test.ts checks these
 * against globals.css.
 */
export const PAGE_COLORS: Record<Background, { light: string; dark: string }> = {
  plain: { light: '#ffffff', dark: '#0b0b0c' },
  gradient: { light: '#ffffff', dark: '#0b0b0c' },
  night: { light: '#f3f5fa', dark: '#0a0e17' },
  slate: { light: '#f4f5f7', dark: '#0e1114' },
  ink: { light: '#f5f4fb', dark: '#0c0b16' },
  forest: { light: '#f3f7f4', dark: '#08110d' },
  plum: { light: '#f9f3f7', dark: '#130a12' },
  mocha: { light: '#f9f6f2', dark: '#130f0c' },
};

/**
 * Always the same two theme-color entries, light first: a chosen mode gives
 * both its colour. Two fixed tags let the client store recolour them in place.
 */
export function themeColors(
  preferences: Pick<ThemePreferences, 'mode' | 'background'>,
): { media: string; color: string }[] {
  const colors = PAGE_COLORS[preferences.background];
  const pick = (scheme: 'light' | 'dark') =>
    preferences.mode === 'system' ? colors[scheme] : colors[preferences.mode];
  return [
    { media: '(prefers-color-scheme: light)', color: pick('light') },
    { media: '(prefers-color-scheme: dark)', color: pick('dark') },
  ];
}

/**
 * Runs in <head> before the body is parsed. localStorage is the device's
 * truth: the cookie the server read may be gone (cleared, expired) or stale
 * (another tab), so each stored value is set on <html> and written back to the
 * cookie. A key never stored leaves what the server rendered. ES5, and wrapped
 * in try: a browser without storage keeps the server's attributes.
 */
export const THEME_SCRIPT = `(function () {
  try {
    var root = document.documentElement;
    var spec = ${JSON.stringify(
      (Object.keys(THEME_KEYS) as ThemeKind[]).map((kind) => [
        THEME_KEYS[kind],
        THEME_ATTRIBUTES[kind],
        CHOICES[kind].filter((value) => value !== DEFAULT_PREFERENCES[kind]),
      ]),
    )};
    for (var i = 0; i < spec.length; i++) {
      var value = localStorage.getItem(spec[i][0]);
      if (value === null) continue;
      if (spec[i][2].indexOf(value) >= 0) {
        root.setAttribute(spec[i][1], value);
        document.cookie = spec[i][0] + '=' + value + '; Path=/; Max-Age=${COOKIE_MAX_AGE}; SameSite=Lax';
      } else {
        root.removeAttribute(spec[i][1]);
        document.cookie = spec[i][0] + '=; Path=/; Max-Age=0; SameSite=Lax';
      }
    }
  } catch (error) {}
})();`;
