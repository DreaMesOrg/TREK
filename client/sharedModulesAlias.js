import path from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Points the production build at the one-file-per-module copy of @trek/shared
 * (shared/tsdown.config.ts).
 *
 * The package's own entry is a single file, and a bundler assigns whole files to
 * chunks: everything any route uses from it, some 1.6 MB of Zod schemas, landed
 * in the entry chunk and was built before the first paint. Per module, each chunk
 * carries the contracts it uses.
 *
 * The locales keep their package path: each is a chunk of its own, and
 * src/native/offlineShell.ts recognises them by it. The dev server and the tests
 * stay on the package entry, where one file is the faster answer.
 */
const modules = path.join(path.dirname(fileURLToPath(import.meta.url)), '../shared/dist/modules');

export const sharedModulesAlias = [
  { find: /^@trek\/shared$/, replacement: `${modules}/index.mjs` },
  { find: /^@trek\/shared\/i18n$/, replacement: `${modules}/i18n/index.mjs` },
  { find: /^@trek\/shared\/roadtrip$/, replacement: `${modules}/roadtrip/planning.mjs` },
  { find: /^@trek\/shared\/stickers$/, replacement: `${modules}/book/stickers/index.mjs` },
  { find: /^@trek\/shared\/sanitize$/, replacement: `${modules}/sanitize/sanitize.mjs` },
];
