/// <mls fileReference="_102035_/l2/agentNewReleasePrompt/steps/edit30/jsonFence.test.ts" enhancement="_blank" />

/**
 * l4_p4_279 s2: every JSON a New Release prompt shows the model sits between a fence line that opens it and one that closes it.
 * No model is called: the human prompts of the edit, the repair and the triage are rendered for the real small case
 * of the two journeys of one actor (the fixture of jsonAsValue.test.ts) and read back block by block.
 * The expected text is built from the fence constants, so a change of the constant changes prompt and expectation together.
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { buildNrpIndex, type NrpModuleArtifacts } from '/_102035_/l2/agentNewReleasePrompt/helpers/compactIndex.js';
import { NRP_JSON_FENCE_CLOSE, NRP_JSON_FENCE_NOTE, NRP_JSON_FENCE_OPEN } from '/_102035_/l2/agentNewReleasePrompt/helpers/jsonBlock.js';
import {
  NRP_REPAIR_SYSTEM_PROMPT,
  buildNrpRepairHumanPrompt,
  nrpKindCatalog,
  type NrpGateIssue,
} from '/_102035_/l2/agentNewReleasePrompt/helpers/releaseGate.js';
import {
  NRP_EDIT_SYSTEM_PROMPT,
  NRP_JOURNEY_SHAPE,
  buildNrpEditHumanPrompt,
  type NrpEditFile,
} from '/_102035_/l2/agentNewReleasePrompt/steps/edit30/edit30.js';
import {
  NRP_TRIAGE_SYSTEM_PROMPT,
  buildNrpTriageHumanPrompt,
  type NrpTriage,
} from '/_102035_/l2/agentNewReleasePrompt/steps/triage20/triage20.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));

interface RefusedOperation { file: string; op: string; valueJson: string; expectedJson: string }

/** The three operations of the refused New Release (two journey files of the manager and the index): their content, as the objects the text described. */
function comandaCase() {
  const refused = JSON.parse(readFileSync(path.join(HERE, 'fixtures/jsonAsValue/comanda-refused.json'), 'utf8')) as { raw: { operations: RefusedOperation[] } };
  const [first, second, setIndex] = refused.raw.operations;
  // The old text of a create ended one `}` short; with it, the text is the journey file.
  const tables = JSON.parse(`${first.valueJson}}`) as { journeyId: string; business: { title: string } };
  const menu = JSON.parse(`${second.valueJson}}`) as { journeyId: string };
  const before = JSON.parse(setIndex.expectedJson) as { journeyId: string }[];
  const after = JSON.parse(setIndex.valueJson) as { journeyId: string }[];
  const indexOf = (journeys: unknown[]) => ({ schemaVersion: '2026-09-10-ns5-journey-index-v1', moduleName: 'tabs', journeys });
  return { tables, menu, before: indexOf(before), after: indexOf(after) };
}

const TRIAGE: NrpTriage = {
  valid: true, reason: null, clarification: null, artifacts: ['journeys'], targets: ['manageTables', 'manageMenuItems'],
  intent: 'Add the two journeys of the manager.', mechanical: [], mechanicalOnly: false, assumptions: [], l3Notice: null,
};

interface Block { label: string; json: string }

/** The blocks of a prompt, each with the line before it; a stray or half block, or JSON outside a block, fails here. */
function readBlocks(prompt: string): Block[] {
  const lines = prompt.split('\n');
  const blocks: Block[] = [];
  let inside = false;
  lines.forEach((line, at) => {
    if (inside) {
      assert.notEqual(line, NRP_JSON_FENCE_OPEN, `line ${at + 1}: a block opens inside a block`);
      if (line === NRP_JSON_FENCE_CLOSE) { inside = false; return; }
      assert.doesNotThrow(() => JSON.parse(line), `line ${at + 1}: the block holds JSON`);
      assert.equal(lines[at - 1], NRP_JSON_FENCE_OPEN, `line ${at + 1}: one line of JSON right after the opening line`);
      assert.equal(lines[at + 1], NRP_JSON_FENCE_CLOSE, `line ${at + 1}: the closing line right after the JSON`);
      blocks.push({ label: lines[at - 2], json: line });
      return;
    }
    assert.notEqual(line, NRP_JSON_FENCE_CLOSE, `line ${at + 1}: a closing line with no block`);
    if (line === NRP_JSON_FENCE_OPEN) { inside = true; return; }
    const parsed = (() => { try { return JSON.parse(line) as unknown; } catch { return undefined; } })();
    assert.equal(parsed !== null && typeof parsed === 'object', false, `line ${at + 1}: JSON outside a block`);
  });
  assert.equal(inside, false, 'the last block is closed');
  return blocks;
}

const asBlocks = (rows: [string, unknown][]): Block[] => rows.map(([label, value]) => ({ label, json: JSON.stringify(value) }));

void test('the edit prompt puts the targets, the creates, the marked text, the sibling and every file in a block, the label outside', () => {
  const { tables, menu, before } = comandaCase();
  const sibling: NrpEditFile = { id: 'closeTab', artifact: { journeyId: 'closeTab', business: { actorRef: 'caixa' } } };
  const files: NrpEditFile[] = [{ id: 'index', artifact: before }, { id: 'manageTables', artifact: tables }];
  const marks = [{ kind: 'journeys' as const, path: 'journeys/manageTables/goal', item: 'oldTerm', text: tables.business.title }];
  const prompt = buildNrpEditHumanPrompt('Add the journeys of the manager.', TRIAGE, 'journeys', files, marks, [menu.journeyId], [], sibling, files);
  assert.deepEqual(readBlocks(prompt), asBlocks([
    ['Targets:', TRIAGE.targets],
    ['Creates:', [menu.journeyId]],
    ['journeys/manageTables/goal — adjust the text so it does not cite oldTerm:', tables.business.title],
    ['Sibling closeTab (reference only; do not edit it unless it is an allowed file):', sibling.artifact],
    ['index', before],
    ['manageTables', tables],
  ]));
  assert.equal(prompt.includes(NRP_JOURNEY_SHAPE), true);
});

void test('the repair prompt puts the sibling and each file of the catalog it shows in its own block, the id on the line before', () => {
  const { tables, menu, before } = comandaCase();
  const artifacts = {
    journeyIndex: before, journeys: [tables, menu],
  } as unknown as NrpModuleArtifacts;
  const catalog = nrpKindCatalog(artifacts, 'journeys');
  const issue: NrpGateIssue = { kind: 'journeys', code: 'NS5_JOURNEY_STEP_KIND', message: 'Unknown step kind view in manageTables.', path: 'journeys[0].steps[1].kind' };
  const shape = { rule: NRP_JOURNEY_SHAPE, file: { id: 'manageMenuItems', artifact: menu } };
  const prompt = buildNrpRepairHumanPrompt('Add the journeys of the manager.', 'journeys', [issue], catalog, ['manageTables', 'index'], shape);
  const blocks = readBlocks(prompt);
  assert.deepEqual(blocks, asBlocks([
    ['Sibling manageMenuItems (reference only):', menu],
    ['index', before],
    ['manageTables', tables],
  ]));
});

void test('the triage prompt puts the index in a block, the label outside', () => {
  const { tables, menu, before } = comandaCase();
  const artifacts = {
    module: { moduleName: 'tabs' },
    journeyIndex: before,
    journeys: [tables, menu],
    ontologyIndex: { entities: [] },
    entities: [],
    rules: { rules: [] },
    workflows: { processes: [] },
    access: { grants: [] },
    integration: { inbound: [], outbound: [] },
  } as unknown as NrpModuleArtifacts;
  const index = buildNrpIndex(artifacts);
  const prompt = buildNrpTriageHumanPrompt('Add the journeys of the manager.', index);
  assert.deepEqual(readBlocks(prompt), asBlocks([['Index:', index]]));
  assert.ok(prompt.startsWith('Request:\nAdd the journeys of the manager.\n\nIndex:\n'));
  assert.ok(index.journeys.length > 0, 'the index of the case is not empty');
});

void test('the three system prompts end with the sentence about the fence, built from the constant', () => {
  for (const prompt of [NRP_EDIT_SYSTEM_PROMPT, NRP_REPAIR_SYSTEM_PROMPT, NRP_TRIAGE_SYSTEM_PROMPT]) {
    assert.equal(prompt.split('\n').pop(), NRP_JSON_FENCE_NOTE);
    assert.equal(prompt.split(NRP_JSON_FENCE_NOTE).length, 2, 'the sentence appears once');
    assert.equal(prompt.includes(NRP_JSON_FENCE_OPEN), true);
  }
});

void test('the fence is written in one place: no agent file spells it out', () => {
  const root = path.join(HERE, '../..');
  for (const file of ['steps/edit30/edit30.ts', 'steps/triage20/triage20.ts', 'helpers/releaseGate.ts', 'helpers/repairReferences.ts']) {
    const source = readFileSync(path.join(root, file), 'utf8');
    assert.equal(source.includes(NRP_JSON_FENCE_CLOSE), false, `${file} does not spell the fence`);
  }
});
