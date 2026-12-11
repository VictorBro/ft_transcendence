import { describe, expect, it } from 'vitest';

import { applyPreference, readPreferences, type ThemeTarget } from './theme-client';

function fakeTarget(options: { storageThrows?: boolean; noStorage?: boolean } = {}) {
  const attributes = new Map<string, string>();
  const stored = new Map<string, string>();
  const cookies: string[] = [];
  const refuse = () => {
    throw new Error('QuotaExceededError');
  };
  const target: ThemeTarget = {
    root: {
      getAttribute: (name) => attributes.get(name) ?? null,
      setAttribute: (name, value) => void attributes.set(name, value),
      removeAttribute: (name) => void attributes.delete(name),
    },
    storage: options.noStorage
      ? null
      : {
          setItem: options.storageThrows ? refuse : (key, value) => void stored.set(key, value),
          removeItem: options.storageThrows ? refuse : (key) => void stored.delete(key),
        },
    setCookie: (cookie) => void cookies.push(cookie),
  };
  return { target, attributes, stored, cookies };
}

describe('applyPreference', () => {
  it('sets the attribute, the storage key and the cookie', () => {
    const { target, attributes, stored, cookies } = fakeTarget();
    applyPreference('background', 'mocha', target);
    expect(Object.fromEntries(attributes)).toEqual({ 'data-bg': 'mocha' });
    expect(Object.fromEntries(stored)).toEqual({ 'theme-bg': 'mocha' });
    expect(cookies).toEqual(['theme-bg=mocha; Path=/; Max-Age=31536000; SameSite=Lax']);
  });

  it('clears all three on going back to the default', () => {
    const { target, attributes, stored, cookies } = fakeTarget();
    applyPreference('mode', 'dark', target);
    applyPreference('mode', 'system', target);
    expect(attributes.size).toBe(0);
    expect(stored.size).toBe(0);
    expect(cookies.at(-1)).toBe('theme-mode=; Path=/; Max-Age=0; SameSite=Lax');
  });

  it('still sets the cookie when storage refuses or is blocked', () => {
    for (const options of [{ storageThrows: true }, { noStorage: true }]) {
      const { target, attributes, cookies } = fakeTarget(options);
      applyPreference('accent', 'pink', target);
      expect(attributes.get('data-accent')).toBe('pink');
      expect(cookies).toEqual(['theme-accent=pink; Path=/; Max-Age=31536000; SameSite=Lax']);
    }
  });
});

describe('readPreferences', () => {
  it('reads the choices back from <html>, a missing or foreign value as the default', () => {
    const { target } = fakeTarget();
    applyPreference('accent', 'graphite', target);
    target.root.setAttribute('data-theme', 'sepia');
    expect(readPreferences(target.root)).toEqual({
      mode: 'system',
      accent: 'graphite',
      background: 'plain',
      cards: 'plain',
    });
  });
});
