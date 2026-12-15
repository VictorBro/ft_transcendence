import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

import { ACCENTS, BACKGROUNDS, DEFAULT_PREFERENCES, PAGE_COLORS } from './theme';

/**
 * Every palette the appearance page offers, measured from app/globals.css
 * itself: each accent and each background, light and dark, must keep text at
 * WCAG AA (4.5:1) wherever the app and the landing page put it.
 */

const here = path.dirname(fileURLToPath(import.meta.url));
const css = readFileSync(path.join(here, '../../app/globals.css'), 'utf8');

type Scheme = 'light' | 'dark';
type Palette = Record<string, string>;
type Rgb = [number, number, number];
type Rgba = [number, number, number, number];

/** The declarations of the first rule whose selector line is `selector {`, split by scheme. */
function rule(selector: string): Record<Scheme, Palette> {
  const start = css.search(new RegExp(`^${selector.replace(/[[\]().*]/g, '\\$&')} \\{`, 'm'));
  if (start < 0) throw new Error(`no rule for ${selector}`);
  let depth = 0;
  let end = start;
  for (let i = css.indexOf('{', start); i < css.length; i++) {
    if (css[i] === '{') depth++;
    if (css[i] === '}' && --depth === 0) {
      end = i;
      break;
    }
  }
  const body = css.slice(css.indexOf('{', start) + 1, end);
  const [light = '', dark = ''] = body.split('@variant dark {');
  return { light: declarations(light), dark: declarations(dark) };
}

function declarations(text: string): Palette {
  const palette: Palette = {};
  for (const match of text.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/(--[\w-]+):\s*([^;]+);/g)) {
    palette[match[1]!] = match[2]!.trim();
  }
  return palette;
}

function parse(value: string | undefined): Rgba {
  if (value === undefined) throw new Error('missing colour');
  const hex = /^#([0-9a-f]{6})$/i.exec(value);
  if (hex) {
    const n = parseInt(hex[1]!, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 1];
  }
  const rgba = /^rgba?\(([^)]+)\)$/.exec(value);
  if (rgba) {
    const [r, g, b, a = 1] = rgba[1]!.split(',').map(Number);
    return [r!, g!, b!, a];
  }
  throw new Error(`cannot read ${value}`);
}

/** A colour with alpha, laid over an opaque one. */
function over(top: Rgba, base: Rgb): Rgb {
  const a = top[3];
  return [0, 1, 2].map((i) => top[i]! * a + base[i]! * (1 - a)) as Rgb;
}

const opaque = (value: string | undefined): Rgb => over(parse(value), [255, 255, 255]);

const linear = (c: number) => {
  const s = c / 255;
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
};
const luminance = ([r, g, b]: Rgb) => 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);

function contrast(a: Rgb, b: Rgb): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

/** sRGB to OKLab and back, for color-mix(in oklab, ...). */
function toOklab([r, g, b]: Rgb): Rgb {
  const [lr, lg, lb] = [linear(r), linear(g), linear(b)];
  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}
function fromOklab([L, A, B]: Rgb): Rgb {
  const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3;
  const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3;
  const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
  const gamma = (c: number) =>
    255 * Math.min(1, Math.max(0, c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055));
  return [
    gamma(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    gamma(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    gamma(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
  ];
}
/** color-mix(in oklab, a, b weight). */
function mixOklab(a: Rgb, b: Rgb, weight: number): Rgb {
  const [x, y] = [toOklab(a), toOklab(b)];
  return fromOklab([0, 1, 2].map((i) => x[i]! * (1 - weight) + y[i]! * weight) as Rgb);
}

const root = rule(':root');
const accentRules = Object.fromEntries(
  ACCENTS.map((accent) => [accent, rule(`[data-accent='${accent}']`)]),
);
const bgRules = Object.fromEntries(
  BACKGROUNDS.filter((bg) => bg !== 'plain' && bg !== 'gradient').map((bg) => [
    bg,
    rule(`[data-bg='${bg}']`),
  ]),
);

/** The variables <html> ends up with for one background and accent, as the cascade gives them. */
function palette(scheme: Scheme, background: string, accent: string): Palette {
  const layers: Palette[] = [root.light];
  if (scheme === 'dark') layers.push(root.dark);
  for (const chosen of [bgRules[background], accentRules[accent]]) {
    if (chosen === undefined) continue;
    layers.push(chosen.light);
    if (scheme === 'dark') layers.push(chosen.dark);
  }
  return Object.assign({}, ...layers);
}

const AA = 4.5;
const SCHEMES: Scheme[] = ['light', 'dark'];

describe('theme palettes', () => {
  it('defines a rule for every accent and every tinted background', () => {
    for (const accent of ACCENTS) {
      for (const scheme of SCHEMES) {
        for (const name of ['--accent', '--accent-press', '--accent-soft', '--accent-ink']) {
          expect(accentRules[accent]![scheme][name], `${accent} ${scheme} ${name}`).toBeDefined();
        }
      }
    }
    for (const [bg, rules] of Object.entries(bgRules)) {
      expect(rules.light['--bg'], `${bg} light`).toBeDefined();
      expect(rules.dark['--surface'], `${bg} dark`).toBeDefined();
    }
  });

  it("keeps the default accent's rule equal to :root's, so choosing blue changes nothing", () => {
    const blue = accentRules[DEFAULT_PREFERENCES.accent]!;
    for (const scheme of SCHEMES) {
      for (const [name, value] of Object.entries(blue[scheme])) {
        expect(palette(scheme, 'plain', 'none')[name], `${scheme} ${name}`).toBe(value);
      }
    }
  });

  it('gives each background the page colour PAGE_COLORS sends as theme-color', () => {
    for (const bg of BACKGROUNDS) {
      for (const scheme of SCHEMES) {
        expect(palette(scheme, bg, 'blue')['--bg'], `${bg} ${scheme}`).toBe(
          PAGE_COLORS[bg][scheme],
        );
      }
    }
  });

  for (const scheme of SCHEMES) {
    for (const accent of ACCENTS) {
      it(`${scheme}, ${accent}: white text on the accent fill and its pressed shade`, () => {
        const p = palette(scheme, 'plain', accent);
        const white = opaque(p['--on-accent']);
        expect(contrast(white, opaque(p['--accent']))).toBeGreaterThanOrEqual(AA);
        expect(contrast(white, opaque(p['--accent-press']))).toBeGreaterThanOrEqual(AA);
      });

      for (const bg of BACKGROUNDS) {
        it(`${scheme}, ${accent} on ${bg}: accent and secondary text on every ground`, () => {
          const p = palette(scheme, bg, accent);
          const grounds: Record<string, Rgb> = {
            bg: opaque(p['--bg']),
            canvas: opaque(p['--canvas']),
            surface: opaque(p['--surface']),
          };
          // The soft accent behind its own text (chips, the listen button).
          grounds['accent-soft on surface'] = over(parse(p['--accent-soft']), grounds.surface!);
          grounds['accent-soft on canvas'] = over(parse(p['--accent-soft']), grounds.canvas!);
          if (bg === 'gradient') {
            // The page where the glow is strongest: the accent mixed in at --glow-mix.
            const glow = opaque(scheme === 'dark' ? p['--accent-ink'] : p['--accent']);
            const share = parseFloat(p['--glow-mix']!) / 100;
            grounds['glow'] = over([...glow, share], grounds.bg!);
          }
          for (const [name, ground] of Object.entries(grounds)) {
            const accentInk = contrast(opaque(p['--accent-ink']), ground);
            expect(accentInk, `accent-ink on ${name}`).toBeGreaterThanOrEqual(AA);
            if (!name.startsWith('accent-soft')) {
              const ink2 = contrast(over(parse(p['--ink-2']), ground), ground);
              expect(ink2, `ink-2 on ${name}`).toBeGreaterThanOrEqual(AA);
            }
          }
        });
      }

      // The landing page's inverse panels (landing.css): ink for ground, the
      // page colour for text at 66% and 60%, a label of the accent mixed 40%
      // toward --bg. The bubble is the accent fill, measured above.
      it(`${scheme}, ${accent}: the landing page's inverse panel`, () => {
        for (const bg of BACKGROUNDS) {
          const p = palette(scheme, bg, accent);
          const page = opaque(p['--bg']);
          const ink = opaque(p['--ink']);
          const label = mixOklab(opaque(p['--accent']), page, 0.4);
          expect(contrast(label, ink), `label on ${bg}`).toBeGreaterThanOrEqual(AA);
          for (const share of [0.66, 0.6]) {
            const text = over([...page, share], ink);
            expect(contrast(text, ink), `text at ${share} on ${bg}`).toBeGreaterThanOrEqual(AA);
          }
        }
      });
    }
  }
});
