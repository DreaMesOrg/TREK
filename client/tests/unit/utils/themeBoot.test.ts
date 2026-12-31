/**
 * public/theme-boot.js: a classic boot script, run here from its source the way
 * the browser runs it from index.html.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const SOURCE = readFileSync(resolve(process.cwd(), 'public/theme-boot.js'), 'utf8');
const VIEWPORT = 'width=device-width, initial-scale=1.0, viewport-fit=cover';

function bootAs(userAgent: string, maxTouchPoints: number): string {
  const meta = document.createElement('meta');
  meta.name = 'viewport';
  meta.content = VIEWPORT;
  document.head.appendChild(meta);
  vi.stubGlobal('navigator', { userAgent, maxTouchPoints });
  try {
    new Function(SOURCE)();
    return meta.content;
  } finally {
    vi.unstubAllGlobals();
    meta.remove();
  }
}

describe('theme-boot viewport', () => {
  it.each([
    ['an iPhone', 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', 5],
    ['an iPad that calls itself a Mac', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 5],
  ])('keeps %s from zooming into a focused field', (_name, userAgent, touchPoints) => {
    expect(bootAs(userAgent, touchPoints)).toBe(`${VIEWPORT}, maximum-scale=1.0`);
  });

  it.each([
    ['Android', 'Mozilla/5.0 (Linux; Android 15; Pixel 9)', 5],
    ['a Mac', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 0],
  ])('leaves pinch zoom alone on %s', (_name, userAgent, touchPoints) => {
    expect(bootAs(userAgent, touchPoints)).toBe(VIEWPORT);
  });
});
