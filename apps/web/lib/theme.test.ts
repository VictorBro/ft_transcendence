import { describe, expect, it } from 'vitest';

import {
  DEFAULT_PREFERENCES,
  parsePreference,
  parsePreferences,
  preferenceCookie,
  THEME_SCRIPT,
  themeAttributes,
  themeColors,
} from './theme';

describe('parsePreference', () => {
  it('keeps a value that is still offered', () => {
    expect(parsePreference('mode', 'dark')).toBe('dark');
    expect(parsePreference('accent', 'green')).toBe('green');
    expect(parsePreference('background', 'forest')).toBe('forest');
  });

  it('falls back to the default for a missing, unknown or tampered value', () => {
    expect(parsePreference('mode', undefined)).toBe('system');
    expect(parsePreference('mode', null)).toBe('system');
    expect(parsePreference('mode', 'sepia')).toBe('system');
    expect(parsePreference('accent', 'DARK')).toBe('blue');
    expect(parsePreference('accent', 'dark')).toBe('blue');
    expect(parsePreference('background', '"><script>')).toBe('plain');
    expect(parsePreference('background', 42)).toBe('plain');
  });
});

describe('parsePreferences', () => {
  it('reads every choice under its own key', () => {
    const store: Record<string, string> = {
      'theme-mode': 'light',
      'theme-accent': 'pink',
      'theme-bg': 'night',
      'theme-cards': 'tinted',
    };
    expect(parsePreferences((key) => store[key])).toEqual({
      mode: 'light',
      accent: 'pink',
      background: 'night',
      cards: 'tinted',
    });
  });

  it('gives the defaults when nothing is stored', () => {
    expect(parsePreferences(() => undefined)).toEqual(DEFAULT_PREFERENCES);
  });
});

describe('themeAttributes', () => {
  it('leaves every default out, so a new visitor gets a bare <html>', () => {
    expect(themeAttributes(DEFAULT_PREFERENCES)).toEqual({});
  });

  it('sets one attribute per chosen value', () => {
    expect(
      themeAttributes({ mode: 'dark', accent: 'blue', background: 'gradient', cards: 'plain' }),
    ).toEqual({
      'data-theme': 'dark',
      'data-bg': 'gradient',
    });
    expect(
      themeAttributes({ mode: 'system', accent: 'orange', background: 'plain', cards: 'tinted' }),
    ).toEqual({
      'data-accent': 'orange',
      'data-cards': 'tinted',
    });
  });
});

describe('preferenceCookie', () => {
  it('stores a choice for a year, site-wide', () => {
    expect(preferenceCookie('accent', 'violet')).toBe(
      'theme-accent=violet; Path=/; Max-Age=31536000; SameSite=Lax',
    );
  });

  it('clears the cookie when the reader goes back to the default', () => {
    expect(preferenceCookie('mode', 'system')).toBe('theme-mode=; Path=/; Max-Age=0; SameSite=Lax');
  });
});

describe('themeColors', () => {
  it('gives each system scheme its own page colour when the mode is the system', () => {
    expect(themeColors({ mode: 'system', background: 'plain' })).toEqual([
      { media: '(prefers-color-scheme: light)', color: '#ffffff' },
      { media: '(prefers-color-scheme: dark)', color: '#0b0b0c' },
    ]);
  });

  it('gives both entries the chosen scheme, whatever the system says', () => {
    expect(themeColors({ mode: 'dark', background: 'forest' }).map((tag) => tag.color)).toEqual([
      '#08110d',
      '#08110d',
    ]);
    expect(themeColors({ mode: 'light', background: 'plum' }).map((tag) => tag.color)).toEqual([
      '#f9f3f7',
      '#f9f3f7',
    ]);
  });
});

/** Runs the pre-paint script against a fake document and storage. */
function runScript(stored: Record<string, string>, initial: Record<string, string> = {}) {
  const attributes = new Map(Object.entries(initial));
  const cookies: string[] = [];
  const document = {
    documentElement: {
      setAttribute: (name: string, value: string) => attributes.set(name, value),
      removeAttribute: (name: string) => attributes.delete(name),
    },
    set cookie(value: string) {
      cookies.push(value);
    },
  };
  const localStorage = { getItem: (key: string) => stored[key] ?? null };
  new Function('document', 'localStorage', THEME_SCRIPT)(document, localStorage);
  return { attributes: Object.fromEntries(attributes), cookies };
}

describe('THEME_SCRIPT', () => {
  it('sets what localStorage holds and writes it back to the cookie', () => {
    const { attributes, cookies } = runScript({ 'theme-mode': 'dark', 'theme-accent': 'green' });
    expect(attributes).toEqual({ 'data-theme': 'dark', 'data-accent': 'green' });
    expect(cookies).toEqual([
      'theme-mode=dark; Path=/; Max-Age=31536000; SameSite=Lax',
      'theme-accent=green; Path=/; Max-Age=31536000; SameSite=Lax',
    ]);
  });

  it('leaves what the server rendered for a key never stored', () => {
    const { attributes, cookies } = runScript({}, { 'data-bg': 'night' });
    expect(attributes).toEqual({ 'data-bg': 'night' });
    expect(cookies).toEqual([]);
  });

  it('drops a stale attribute when storage holds the default or a value no longer offered', () => {
    const { attributes, cookies } = runScript(
      { 'theme-mode': 'system', 'theme-bg': 'aurora' },
      { 'data-theme': 'light', 'data-bg': 'night' },
    );
    expect(attributes).toEqual({});
    expect(cookies).toEqual([
      'theme-mode=; Path=/; Max-Age=0; SameSite=Lax',
      'theme-bg=; Path=/; Max-Age=0; SameSite=Lax',
    ]);
  });

  it('keeps the server render when storage throws', () => {
    const { attributes } = runScript(
      new Proxy(
        {},
        {
          get() {
            throw new Error('SecurityError');
          },
        },
      ),
      { 'data-theme': 'dark' },
    );
    expect(attributes).toEqual({ 'data-theme': 'dark' });
  });
});
