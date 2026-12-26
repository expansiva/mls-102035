/// <mls fileReference="_102035_/l2/agentImproveSolution/promptMarkers.test.ts" enhancement="_blank" />

import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const STEPS_ROOT = path.join(HERE, 'steps');

function promptFiles(dir: string): string[] {
  if (!existsSync(dir)) return [];
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...promptFiles(full));
    else if (/^prompt.*\.md$/iu.test(entry.name)) out.push(full);
  }
  return out;
}

const read = (rel: string): string => readFileSync(path.join(STEPS_ROOT, rel), 'utf8');

void test('every step prompt declares the reasoning_max model alias', () => {
  const files = promptFiles(STEPS_ROOT);
  assert.deepEqual(files.map(file => path.relative(STEPS_ROOT, file)).sort(), [
    'moscow30/prompt.md', 'notes25/prompt.md', 'practices27/prompt.md', 'research20/prompt.md',
  ]);
  for (const file of files) assert.match(readFileSync(file, 'utf8'), /<!--\s*modelType:\s*reasoning_max\s*-->/u, path.relative(HERE, file));
});

void test('research20 asks for web search and has no tool; moscow30 and notes25 have a strict tool and no web search', () => {
  const research = read('research20/prompt.md');
  assert.match(research, /<!--\s*x-web-search:\s*true\s*-->/u);
  assert.doesNotMatch(research, /x-tool-strict/u);
  for (const rel of ['moscow30/prompt.md', 'notes25/prompt.md', 'practices27/prompt.md']) {
    const text = read(rel);
    assert.match(text, /<!--\s*x-tool-strict:\s*true\s*-->/u, rel);
    assert.doesNotMatch(text, /x-web-search/u, rel);
  }
});

void test('the prompts are plain English with no accents, no module name and no product or company name', () => {
  for (const rel of ['research20/prompt.md', 'moscow30/prompt.md', 'notes25/prompt.md', 'practices27/prompt.md']) {
    const text = read(rel);
    // Every character is ASCII, apart from none: no accents, no typographic marks.
    assert.equal([...text].every(char => char.charCodeAt(0) < 128), true, `${rel} has a non-ASCII character`);
    assert.doesNotMatch(text, /compras|purchas|supplier|warehouse|stock/iu, `${rel} carries a module example`);
  }
});
