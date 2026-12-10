import { useSyncExternalStore } from 'react';

import {
  DEFAULT_PREFERENCES,
  parsePreference,
  preferenceCookie,
  THEME_ATTRIBUTES,
  THEME_KEYS,
  themeColors,
  type ThemeKind,
  type ThemePreferences,
} from './theme';

/**
 * The appearance choices in the browser. <html>'s attributes are the state:
 * the server or the pre-paint script set them, a choice changes them, and the
 * controls read them back, so the menu and the appearance page always agree.
 */

/** What a choice touches, passed in so the tests need no DOM. */
export interface ThemeTarget {
  root: Pick<Element, 'getAttribute' | 'setAttribute' | 'removeAttribute'>;
  storage: Pick<Storage, 'setItem' | 'removeItem'> | null;
  setCookie: (cookie: string) => void;
}

const CHANGE = 'theme-change';

/** The choices as <html> carries them. */
export function readPreferences(root: ThemeTarget['root']): ThemePreferences {
  return {
    mode: parsePreference('mode', root.getAttribute(THEME_ATTRIBUTES.mode)),
    accent: parsePreference('accent', root.getAttribute(THEME_ATTRIBUTES.accent)),
    background: parsePreference('background', root.getAttribute(THEME_ATTRIBUTES.background)),
    cards: parsePreference('cards', root.getAttribute(THEME_ATTRIBUTES.cards)),
  };
}

/** Sets one choice on <html> and stores it for the next page, in storage and the cookie. */
export function applyPreference<K extends ThemeKind>(
  kind: K,
  value: ThemePreferences[K],
  target: ThemeTarget,
): void {
  const isDefault = value === DEFAULT_PREFERENCES[kind];
  if (isDefault) target.root.removeAttribute(THEME_ATTRIBUTES[kind]);
  else target.root.setAttribute(THEME_ATTRIBUTES[kind], value);

  try {
    if (isDefault) target.storage?.removeItem(THEME_KEYS[kind]);
    else target.storage?.setItem(THEME_KEYS[kind], value);
  } catch {
    // Storage refused (private mode, quota): the cookie still carries it.
  }
  target.setCookie(preferenceCookie(kind, value));
}

function browserTarget(): ThemeTarget {
  let storage: Storage | null = null;
  try {
    storage = window.localStorage;
  } catch {
    // Blocked storage throws on access.
  }
  return {
    root: document.documentElement,
    storage,
    setCookie: (cookie) => {
      document.cookie = cookie;
    },
  };
}

/** The browser's bar takes the new page colour: the layout rendered two tags, light then dark. */
function recolourThemeMeta(preferences: ThemePreferences): void {
  const tags = document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]');
  const colors = themeColors(preferences);
  tags.forEach((tag) => {
    const entry = colors.find((color) => color.media === tag.media);
    if (entry) tag.content = entry.color;
  });
}

/** One choice, from a control: applied, stored, and announced to every control on the page. */
export function setThemePreference<K extends ThemeKind>(kind: K, value: ThemePreferences[K]): void {
  const root = document.documentElement;
  // Every transition off for two frames, so nothing fades between palettes.
  root.setAttribute('data-theme-switching', '');
  applyPreference(kind, value, browserTarget());
  recolourThemeMeta(readPreferences(root));
  window.dispatchEvent(new Event(CHANGE));
  requestAnimationFrame(() =>
    requestAnimationFrame(() => root.removeAttribute('data-theme-switching')),
  );
}

/** Another tab changed a choice: this one follows. */
function onStorage(event: StorageEvent): void {
  const kind = (Object.keys(THEME_KEYS) as ThemeKind[]).find(
    (candidate) => THEME_KEYS[candidate] === event.key,
  );
  if (kind === undefined) return;
  const value = parsePreference(kind, event.newValue);
  const root = document.documentElement;
  if (value === DEFAULT_PREFERENCES[kind]) root.removeAttribute(THEME_ATTRIBUTES[kind]);
  else root.setAttribute(THEME_ATTRIBUTES[kind], value);
  recolourThemeMeta(readPreferences(root));
  window.dispatchEvent(new Event(CHANGE));
}

// One storage listener for every control: the same function added twice is
// one listener, so the first to unsubscribe would remove it for all.
let subscribers = 0;

function subscribe(onChange: () => void): () => void {
  window.addEventListener(CHANGE, onChange);
  if (subscribers++ === 0) window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(CHANGE, onChange);
    if (--subscribers === 0) window.removeEventListener('storage', onStorage);
  };
}

// useSyncExternalStore wants the same object while nothing changed.
let snapshot: { key: string; value: ThemePreferences } | null = null;

function getSnapshot(): ThemePreferences {
  const value = readPreferences(document.documentElement);
  const key = `${value.mode} ${value.accent} ${value.background} ${value.cards}`;
  if (snapshot?.key !== key) snapshot = { key, value };
  return snapshot.value;
}

/**
 * The current choices, for a control. The server render shows the defaults
 * and hydration then reads <html>: a control in a closed menu, so nothing
 * visibly changes.
 */
export function useThemePreferences(): ThemePreferences {
  return useSyncExternalStore(subscribe, getSnapshot, () => DEFAULT_PREFERENCES);
}
