import { defineConfig } from 'tsdown';

export default defineConfig([
  {
    // Root barrel + i18n metadata barrel + one entry per locale (lazy-load chunks),
    // plus the DOMPurify sanitisers, kept out of the root (src/sanitize/sanitize.ts), and the
    // sticker library, whose drawings only the Studio and the book engine's callers load
    entry: [
      'src/index.ts',
      'src/roadtrip/planning.ts',
      'src/sanitize/sanitize.ts',
      'src/book/stickers/index.ts',
      'src/i18n/index.ts',
      'src/i18n/*/index.ts',
    ],
    format: ['cjs', 'esm'],
    dts: true,
    clean: true,
    deps: {
      neverBundle: ['zod'],
    },
    target: false,
  },
  {
    // The same contracts, one file per source module, for the client's production
    // build only (sharedModulesAlias.js there). A bundler splits by module: with
    // the single index.mjs above, one schema used at sign-in made the browser
    // build every schema of the app before the first paint. The locales stay out,
    // they are chunks of their own already.
    entry: [
      'src/index.ts',
      'src/roadtrip/planning.ts',
      'src/sanitize/sanitize.ts',
      'src/book/stickers/index.ts',
      'src/i18n/index.ts',
    ],
    outDir: 'dist/modules',
    format: ['esm'],
    unbundle: true,
    dts: false,
    clean: false,
    deps: {
      neverBundle: ['zod'],
    },
    target: false,
  },
]);
