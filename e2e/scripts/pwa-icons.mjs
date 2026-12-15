/**
 * The PWA icons, rendered from the Verso mark (apps/web/app/icon.svg, the
 * same drawing as VersoMark in components/shell/shell.tsx) with Chromium, as the
 * Dashy method says: no ImageMagick, one screenshot per size.
 *
 *   icon-192, icon-512    the mark, transparent around it
 *   icon-maskable-512     a full background, the mark at 78 % in the safe circle
 *   apple-touch-icon      180, square and opaque: iOS rounds it itself
 *   favicon-32            the browser tab
 *
 * Run from e2e/: `pnpm icons`. Writes apps/web/public/icons/.
 */
import { mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const source = readFileSync(path.join(root, 'apps/web/app/icon.svg'), 'utf8');
const out = path.join(root, 'apps/web/public/icons');
// The light palette's page background (--bg in globals.css).
const BACKGROUND = '#ffffff';

const inner = source.slice(
  source.indexOf('>', source.indexOf('<svg')) + 1,
  source.lastIndexOf('</svg>'),
);
const svg = (size, body) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="${size}" height="${size}">${body}</svg>`;
const plain = (size) => svg(size, inner);
const onBackground = (size, scale) =>
  svg(
    size,
    `<rect width="64" height="64" fill="${BACKGROUND}" />` +
      (scale === 1
        ? inner
        : `<g transform="translate(32 32) scale(${scale}) translate(-32 -32)">${inner}</g>`),
  );

const icons = [
  ['icon-192.png', 192, plain(192)],
  ['icon-512.png', 512, plain(512)],
  ['icon-maskable-512.png', 512, onBackground(512, 0.78)],
  ['apple-touch-icon.png', 180, onBackground(180, 1)],
  ['favicon-32.png', 32, plain(32)],
];

mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
try {
  for (const [name, size, markup] of icons) {
    const page = await browser.newPage({ viewport: { width: size, height: size } });
    await page.setContent(
      `<!doctype html><style>html,body{margin:0;background:transparent}svg{display:block}</style>${markup}`,
    );
    await page.screenshot({ path: path.join(out, name), omitBackground: true });
    await page.close();
    console.log(name, `${size}x${size}`);
  }
} finally {
  await browser.close();
}
