/**
 * Copies the flag SVGs we actually need into public/flags/.
 *
 * Runs automatically via the `prebuild` / `predev` npm lifecycle hooks.
 *
 * Why not just `import 'flag-icons/css/flag-icons.min.css'`: that stylesheet
 * declares a class for every flag in the world, which Vite then follows,
 * emitting ~1000 SVG assets and a 486 kB stylesheet that every visitor
 * downloads before they can see the home page. Since a match shows at most 15
 * flags, serving them as plain files from /flags means the browser fetches
 * exactly the ones it needs, caches them individually, and the CSS bundle
 * drops to nothing.
 *
 * Only the countries in src/data/countries.ts are copied, so the output
 * tracks the dataset rather than the whole flag-icons catalogue.
 */

import { copyFileSync, existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');

const source = resolve(root, 'node_modules/flag-icons/flags/4x3');
const target = resolve(root, 'public/flags');

// Hand-corrected flags that take priority over the flag-icons version.
//
// `flag-icons` ships *civil* flags, which is a defensible choice but produces
// a couple of poor quiz items - Peru's civil flag is a plain triband with no
// emblem, which is both the least distinctive flag in the set and not what
// players picture. Anything dropped in here wins.
const overrides = resolve(root, 'src/data/flag-overrides');

if (!existsSync(source)) {
  console.error('flag-icons is not installed. Run `npm install` first.');
  process.exit(1);
}

const { COUNTRIES } = await import(pathToFileURL(resolve(root, 'src/data/countries.ts')).href);

// Clear stale flags so a country removed from the dataset stops shipping.
//
// Deleting the files rather than the directory: on Windows, any process with a
// handle on the folder - an editor, a preview pane, a virus scanner - makes
// rmdir fail with EBUSY, and failing the build over that is absurd when
// emptying it works just as well.
mkdirSync(target, { recursive: true });
for (const file of readdirSync(target)) {
  if (file.endsWith('.svg')) rmSync(resolve(target, file), { force: true });
}

const available = new Set(
  readdirSync(source)
    .filter((file) => file.endsWith('.svg'))
    .map((file) => file.replace(/\.svg$/, '')),
);

const overridden = new Set(
  existsSync(overrides)
    ? readdirSync(overrides)
        .filter((file) => file.endsWith('.svg'))
        .map((file) => file.replace(/\.svg$/, ''))
    : [],
);

let copied = 0;
let usedOverride = 0;
const missing = [];

for (const country of COUNTRIES) {
  if (overridden.has(country.code)) {
    copyFileSync(resolve(overrides, `${country.code}.svg`), resolve(target, `${country.code}.svg`));
    copied += 1;
    usedOverride += 1;
    continue;
  }
  if (!available.has(country.code)) {
    missing.push(`${country.code} (${country.name})`);
    continue;
  }
  copyFileSync(resolve(source, `${country.code}.svg`), resolve(target, `${country.code}.svg`));
  copied += 1;
}

console.log(
  `Copied ${copied} flags to public/flags` +
    (usedOverride ? ` (${usedOverride} hand-corrected)` : ''),
);

if (missing.length) {
  // Not fatal: the UI falls back to a neutral placeholder. But it means a
  // country in the dataset will never show a real flag, which is worth knowing.
  console.warn(`No flag SVG available for: ${missing.join(', ')}`);
}
