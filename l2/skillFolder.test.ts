/// <mls fileReference="_102035_/l2/skillFolder.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));

/** Agent folders that do not have skill/README.md yet. */
const NO_SKILL_YET = [
  'agentChangeSolution', // previous generation
  'agentExportSolution', // run by command only; the New Release catalog imports its zip helper
  'agentIntegrationScan', // run by command only
] as const;

const READ_SKILL_SINGLE = "readAgentText('skill'";
const READ_SKILL_DOUBLE = 'readAgentText("skill"';
const SKILL_PATH = '/skill/';

function agentFolderNames(l2Root: string): string[] {
  const names: string[] = [];
  for (const entry of readdirSync(l2Root, { withFileTypes: true })) {
    if (entry.isDirectory() && entry.name.startsWith('agent')) names.push(entry.name);
  }
  names.sort();
  return names;
}

function collectSourceFiles(dir: string, out: string[]): void {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === 'fixtures') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      collectSourceFiles(full, out);
      continue;
    }
    if (!entry.name.endsWith('.ts') || entry.name.endsWith('.test.ts')) continue;
    out.push(full);
  }
}

/**
 * True when `/skill/` sits in a ', " or ` string.
 * Text inside ${} and comments does not count. Nested templates are not handled.
 */
function stringMentionsSkillPath(source: string): boolean {
  let i = 0;
  let quote: "'" | '"' | '`' | '' = '';
  while (i < source.length) {
    const ch = source[i];
    if (quote === '') {
      if (ch === '/' && source[i + 1] === '/') {
        const nl = source.indexOf('\n', i);
        i = nl === -1 ? source.length : nl + 1;
        continue;
      }
      if (ch === '/' && source[i + 1] === '*') {
        const end = source.indexOf('*/', i + 2);
        i = end === -1 ? source.length : end + 2;
        continue;
      }
      if (ch === '\'' || ch === '"' || ch === '`') {
        quote = ch;
        i += 1;
        continue;
      }
      i += 1;
      continue;
    }
    if (ch === '\\') {
      i += 2;
      continue;
    }
    if (quote === '`' && ch === '$' && source[i + 1] === '{') {
      const close = source.indexOf('}', i + 2);
      i = close === -1 ? source.length : close + 1;
      continue;
    }
    if (ch === quote) {
      quote = '';
      i += 1;
      continue;
    }
    if (source.startsWith(SKILL_PATH, i)) return true;
    i += 1;
  }
  return false;
}

void test('each agent folder has skill/README.md unless named in NO_SKILL_YET', () => {
  const names = agentFolderNames(HERE);
  const exempt = new Set<string>(NO_SKILL_YET);
  for (const name of names) {
    const skillReadme = path.join(HERE, name, 'skill', 'README.md');
    const present = existsSync(skillReadme);
    if (exempt.has(name)) {
      assert.equal(
        present,
        false,
        `${name} is listed in NO_SKILL_YET but already has skill/README.md; drop the exception`,
      );
    } else {
      assert.equal(present, true, `${name} is missing skill/README.md`);
    }
  }
});

void test('each step folder name appears in skill/README.md', () => {
  for (const name of agentFolderNames(HERE)) {
    const agentDir = path.join(HERE, name);
    const skillReadme = path.join(agentDir, 'skill', 'README.md');
    const stepsDir = path.join(agentDir, 'steps');
    if (!existsSync(skillReadme) || !existsSync(stepsDir)) continue;
    const skill = readFileSync(skillReadme, 'utf8');
    for (const entry of readdirSync(stepsDir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      assert.equal(
        skill.includes(entry.name),
        true,
        `${name} skill/README.md does not mention step ${entry.name}`,
      );
    }
  }
});

void test('no production ts file under l2 reads the skill folder', () => {
  const files: string[] = [];
  collectSourceFiles(HERE, files);
  for (const file of files) {
    const source = readFileSync(file, 'utf8');
    const rel = path.relative(HERE, file);
    assert.equal(
      source.includes(READ_SKILL_SINGLE) || source.includes(READ_SKILL_DOUBLE),
      false,
      `${rel} calls readAgentText on the skill folder`,
    );
    assert.equal(stringMentionsSkillPath(source), false, `${rel} mentions /skill/ in a string`);
  }
});
