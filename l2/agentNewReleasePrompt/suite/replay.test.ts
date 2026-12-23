/// <mls fileReference="_102035_/l2/agentNewReleasePrompt/suite/replay.test.ts" enhancement="_blank" />

/**
 * l4_p4_298 s1: the replay of the recorded New Release rounds. No model, no network: each round is read from `recorded/<round>/`,
 * replayed through the real code (see `replayHarness.test.ts` for what is replayed and in which tier), and its result is compared with
 * `expected.json` of the round, a file checked by hand once and frozen.
 *
 * `NRP_SUITE_ROUNDS=14,117` runs only those rounds (by number). `NRP_SUITE_UPDATE=1` writes `expected.json` instead of comparing: use it
 * only after reading the difference; a change of `expected.json` is a change of what the agent accepts or refuses.
 */

import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';

import { ANSWER_RECORD_FAILURES, RECORDED_DIR, replayRound, type RoundResult } from '/_102035_/l2/agentNewReleasePrompt/suite/replayHarness.test.js';
import { typecheckDefs, type TypecheckFile } from '/_102035_/l2/agentNewReleasePrompt/suite/replayTypecheck.test.js';

const UPDATE = process.env.NRP_SUITE_UPDATE === '1';
const ONLY = new Set((process.env.NRP_SUITE_ROUNDS || '').split(',').map(item => item.trim()).filter(Boolean));

const roundOf = (dir: string): number => Number(dir.slice(dir.lastIndexOf('_') + 1));
const DIRS = readdirSync(RECORDED_DIR)
  .filter(name => !name.startsWith('_'))
  .filter(name => !ONLY.size || ONLY.has(String(roundOf(name))))
  .sort((left, right) => roundOf(left) - roundOf(right));

interface Replayed { result: RoundResult; error?: string }

/** Everything is replayed once, in the first test; the next tests read the outcome. */
const replayed = new Map<string, Replayed>();
const timing = { replayMs: 0, typecheckMs: 0, typecheckFiles: 0 };

void test('every recorded round replays with no model and no network, and the candidates typecheck in one pass', async () => {
  const started = Date.now();
  for (const dir of DIRS) {
    try { replayed.set(dir, { result: await replayRound(dir) }); } catch (error) {
      replayed.set(dir, { result: { round: roundOf(dir), module: '', edits: [], gates: [], raw: null, flow: '', mergedVsRecorded: 'no recorded write', persist: null }, error: error instanceof Error ? error.stack || error.message : String(error) });
    }
  }
  timing.replayMs = Date.now() - started;
  const files: TypecheckFile[] = [];
  for (const [dir, item] of replayed) {
    for (const file of item.result.candidate || []) {
      files.push({ key: `${dir}/candidate/${file.path}`, text: file.text });
      if (file.baseText !== null) files.push({ key: `${dir}/base/${file.path}`, text: file.baseText });
    }
  }
  const typed = Date.now();
  const diagnostics = files.length ? typecheckDefs(files) : new Map();
  timing.typecheckMs = Date.now() - typed;
  timing.typecheckFiles = files.length;
  for (const [dir, item] of replayed) {
    if (!item.result.candidate) continue;
    const newErrors: NonNullable<RoundResult['typecheck']>['newErrors'] = [];
    const falseRequired = "Type 'false' is not assignable to type 'true'.";
    for (const file of item.result.candidate) {
      // An error the file of the base already has (the known `required: false` of the L4) is not the edit's.
      const before = new Map<string, number>();
      for (const diagnostic of diagnostics.get(`${dir}/base/${file.path}`) || []) before.set(`${diagnostic.code} ${diagnostic.text}`, (before.get(`${diagnostic.code} ${diagnostic.text}`) || 0) + 1);
      for (const diagnostic of diagnostics.get(`${dir}/candidate/${file.path}`) || []) {
        const key = `${diagnostic.code} ${diagnostic.text}`;
        const left = before.get(key) || 0;
        if (left > 0) before.set(key, left - 1);
        else newErrors.push({ file: file.path, code: diagnostic.code, text: diagnostic.text === falseRequired ? `${falseRequired} (a field with required: false; normalizeNrpEdit drops it since l4_p4_301, and the OUTPUT tier does not run normalizeNrpEdit)` : diagnostic.text });
      }
    }
    item.result.typecheck = { newErrors };
  }
  console.log(`[suite] ${DIRS.length} rounds replayed in ${timing.replayMs} ms; typecheck of ${timing.typecheckFiles} file(s) in ${timing.typecheckMs} ms`);
});

for (const dir of DIRS) {
  void test(`round ${dir}: the result is the frozen one`, () => {
    const item = replayed.get(dir);
    assert.ok(item, 'the replay did not run');
    assert.equal(item.error, undefined, item.error);
    const { candidate: _candidate, ...result } = item.result;
    const path = join(RECORDED_DIR, dir, 'expected.json');
    if (UPDATE) {
      writeFileSync(path, `${JSON.stringify(result, null, 2)}\n`);
      return;
    }
    assert.ok(existsSync(path), `${dir}/expected.json is missing; generate it with NRP_SUITE_UPDATE=1, read it, then freeze it`);
    assert.deepEqual(result, JSON.parse(readFileSync(path, 'utf8')));
  });
}

/**
 * l4_p4_415: rounds 115 and 116 were accepted when they were recorded. Their answers add `maps` rows with an empty `from` and
 * no `whenMissing`, and the gate of today refuses that on a row a release adds: the frozen result of both is a repair of the
 * integration. That is the intended effect of the rule, not a regression.
 */
void test('rounds 115 and 116 ask for a repair only because of their empty rows without whenMissing (l4_p4_415)', () => {
  for (const dir of ['l4_p4_284_financeiro_115', 'l4_p4_284_controleEstoque_116']) {
    if (ONLY.size && !ONLY.has(String(roundOf(dir)))) continue;
    const item = replayed.get(dir);
    assert.ok(item, `${dir} is missing`);
    assert.equal(item.result.flow, 'needs a repair of integration', dir);
    const codes = new Set(item.result.gates.flatMap(gate => gate.fresh.map(issue => issue.code)));
    assert.deepEqual([...codes], ['NS5_INTEGRATION_MAPS_WHEN_MISSING'], dir);
  }
});

void test('a round with an answers.jsonl is replayed from that file, in the RAW tier, through the real hooks (l4_p4_303)', () => {
  const item = replayed.get('synthetic_repoHost_9001');
  if (ONLY.size && !ONLY.has('9001')) return;
  assert.ok(item, 'the synthetic round is missing');
  assert.equal(item.error, undefined, item.error);
  const { answers, raw, calls: _calls } = item.result as RoundResult & { calls?: unknown };
  assert.equal(raw, null, 'no refused answer: the RAW answers come from the file');
  assert.ok(answers);
  assert.deepEqual(answers.lines.map(line => [line.kind, line.artifactKind, line.verdict]), [['edit', 'integration', 'accepted'], ['repair', 'integration', 'accepted']]);
  assert.deepEqual(answers.final, { action: 'write', fresh: [] });
  // Only a round with the file has the field: the frozen results of the other rounds are the ones they had before the file existed.
  for (const [dir, other] of replayed) if (dir !== 'synthetic_repoHost_9001') assert.equal('answers' in other.result, false, dir);
});

void test('the hook that keeps an accepted answer can write in the replay store: no "could not record" error in the whole replay', () => {
  assert.deepEqual(ANSWER_RECORD_FAILURES, []);
});

void test('the whole replay takes less than two minutes', () => {
  assert.ok(timing.replayMs + timing.typecheckMs < 120_000, `${timing.replayMs + timing.typecheckMs} ms`);
});
