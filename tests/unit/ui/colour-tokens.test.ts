import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const SRC = resolve(__dirname, '../../../src');
const TOKENS = join(SRC, 'ui/styles/tokens.css');
const HEX = /#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})\b/i;
const FUNCTIONS = /\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\(/i;

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) return sourceFiles(full);
    return /\.(css|ts)$/.test(entry) ? [full] : [];
  });
}

describe('colour tokens', () => {
  const files = sourceFiles(SRC).filter((f) => f !== TOKENS);

  it.each(files.map((f) => relative(SRC, f)))('%s uses only theme tokens', (file) => {
    const source = readFileSync(join(SRC, file), 'utf8');
    expect(source).not.toMatch(HEX);
    expect(source).not.toMatch(FUNCTIONS);
  });
});
