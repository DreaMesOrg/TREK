/**
 * The production build reads @trek/shared one file per module. An entry point
 * the alias misses would still build, and quietly put the whole package back
 * into the entry chunk beside the modules.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { sharedModulesAlias } from '../../../sharedModulesAlias.js';

const pkg = JSON.parse(readFileSync(resolve(process.cwd(), '../shared/package.json'), 'utf8')) as {
  sideEffects?: boolean;
  exports: Record<string, { import?: { default: string } }>;
};

const aliased = (specifier: string) => sharedModulesAlias.filter((a) => a.find.test(specifier));

describe('sharedModulesAlias', () => {
  const entries = Object.entries(pkg.exports).flatMap(([key, value]) =>
    !key.includes('*') && value.import ? [[key, value.import.default] as const] : []
  );

  it.each(entries)('maps the entry point %s onto its module', (key, file) => {
    const hits = aliased(`@trek/shared${key.slice(1)}`);
    expect(hits).toHaveLength(1);
    expect(hits[0].replacement).toMatch(new RegExp(`${file.replace('./dist/', '/shared/dist/modules/')}$`));
  });

  it('leaves the locales on their package path, which offlineShell.ts recognises', () => {
    expect(aliased('@trek/shared/i18n/de')).toHaveLength(0);
  });

  it('lets the bundler drop the modules a chunk does not use', () => {
    expect(pkg.sideEffects).toBe(false);
  });
});
