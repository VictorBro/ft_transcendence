// Builds docs-fr/design/index.html, then verso-design.pdf, from the sheets in this folder.
// Run from the repository root:  node docs-fr/design/src/build.mjs [--pdf] [--png]
// --pdf and --png use the Playwright that e2e/ already installs.
import { writeFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { sprite } from './helpers.mjs';
import * as sys from './system.mjs';
import * as comp from './components.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, '..');

let screens = {}, mobile = {};
try { screens = await import('./screens.mjs'); } catch (e) { if (e.code !== 'ERR_MODULE_NOT_FOUND') throw e; }
try { mobile = await import('./mobile.mjs'); } catch (e) { if (e.code !== 'ERR_MODULE_NOT_FOUND') throw e; }

const sheets = [
  sys.cover, sys.contents, sys.name, sys.logo, sys.principles,
  sys.concentric, sys.color, sys.type, sys.surfaces,
  comp.buttons, comp.fields, comp.navigation, comp.content,
  ...(screens.all ?? []),
  ...(mobile.all ?? []),
];

const html = `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=1500">
<title>Verso · système de design</title>
<link rel="icon" href="assets/verso-mark.svg">
<link rel="stylesheet" href="styles.css">
</head>
<body>
${sprite}
${sheets.map((s) => s()).join('\n')}
</body>
</html>
`;
writeFileSync(join(out, 'index.html'), html);
console.log(`index.html: ${sheets.length} sheets`);

const want = new Set(process.argv.slice(2));
if (want.has('--pdf') || want.has('--png')) {
  const require = createRequire(join(here, '../../../e2e/package.json'));
  const { chromium } = require('@playwright/test');
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1500, height: 1100 } });
  await page.goto(pathToFileURL(join(out, 'index.html')).href, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  if (want.has('--png')) {
    const dir = process.env.PNG_DIR ?? join(out, 'png');
    mkdirSync(dir, { recursive: true });
    const els = await page.$$('.sheet');
    for (let i = 0; i < els.length; i++) await els[i].screenshot({ path: join(dir, `${String(i + 1).padStart(2, '0')}.png`) });
    console.log(`png: ${els.length} in ${dir}`);
  }
  if (want.has('--pdf')) {
    // Chromium's print path redraws box-shadows and 0.5px rings heavier than the screen does,
    // so the PDF is made of 2x captures of each sheet: it looks exactly like index.html.
    const hi = await browser.newPage({ viewport: { width: 1500, height: 1100 }, deviceScaleFactor: 2 });
    await hi.goto(pathToFileURL(join(out, 'index.html')).href, { waitUntil: 'networkidle' });
    await hi.evaluate(() => document.fonts.ready);
    await hi.addStyleTag({ content: '.sheet{border-radius:0!important;box-shadow:none!important}' });
    const els = await hi.$$('.sheet');
    const shots = [];
    for (const el of els) shots.push((await el.screenshot({ type: 'jpeg', quality: 88 })).toString('base64'));
    const print = await browser.newPage();
    await print.setContent(`<!doctype html><style>@page{size:1440px 1024px;margin:0}body{margin:0}img{display:block;width:1440px;height:1024px;break-after:page}</style>${shots.map((s) => `<img src="data:image/jpeg;base64,${s}">`).join('')}`, { waitUntil: 'load' });
    await print.pdf({ path: join(out, 'verso-design.pdf'), preferCSSPageSize: true, printBackground: true });
    console.log(`verso-design.pdf written: ${shots.length} pages`);
  }
  await browser.close();
}
