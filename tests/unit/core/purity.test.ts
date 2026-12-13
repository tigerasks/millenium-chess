import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const CORE_DIR = resolve(__dirname, '../../../src/core');
const FORBIDDEN = [
  /\bwindow\b/,
  /\bdocument\b/,
  /\blocalStorage\b/,
  /\bsetTimeout\b/,
  /\bDate\.now\b/,
  /\bperformance\b/,
  /\bMath\.random\b/,
];
const FORBIDDEN_IMPORTS = /from '\.\.\/(ui|app|players|engine|audio)\//;

describe('core purity', () => {
  const files = readdirSync(CORE_DIR).filter((f) => f.endsWith('.ts'));

  it('has modules to check', () => {
    expect(files.length).toBeGreaterThan(0);
  });

  it.each(files)('%s uses no browser globals, timers or randomness', (file) => {
    const source = readFileSync(join(CORE_DIR, file), 'utf8');
    for (const pattern of FORBIDDEN) {
      expect(source, `${file} matches ${pattern}`).not.toMatch(pattern);
    }
    expect(source).not.toMatch(FORBIDDEN_IMPORTS);
  });
});
