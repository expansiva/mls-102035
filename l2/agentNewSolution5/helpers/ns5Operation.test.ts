/// <mls fileReference="_102035_/l2/agentNewSolution5/helpers/ns5Operation.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { draftFile } from '/_102035_/l2/solution/fs.js';
import { readNs5OperationBlock } from '/_102035_/l2/agentNewSolution5/helpers/ns5Operation.js';

const MODULE = 'sampleModule';
const PART1 = 'The clerk closes the record when the customer pays.';
const PART2 = 'A loyalty balance the market would add.';

function installStor(): (info: { project: number; level: number; folder: string; shortName: string; extension: string }, content: string) => void {
  type Stored = { content: string; status: string; getValueInfo: () => Promise<{ content: string }>; getContent: () => Promise<string> };
  const files: Record<string, Stored> = {};
  const keyOf = (info: { project?: number; level?: number; folder?: string; shortName?: string; extension?: string }) =>
    [info.project, info.level, info.folder, info.shortName, info.extension].join('|');
  mls.stor.getKeyToFile = keyOf as typeof mls.stor.getKeyToFile;
  mls.stor.files = files as unknown as typeof mls.stor.files;
  return (info, content) => {
    const file = { content, status: 'changed' } as Stored;
    file.getValueInfo = async () => ({ content: file.content });
    file.getContent = async () => file.content;
    files[keyOf(info)] = file;
  };
}

void test('readNs5OperationBlock is empty without a draft or without part 1', async () => {
  const put = installStor();
  assert.equal(await readNs5OperationBlock(MODULE), '');
  put(draftFile(MODULE, 'operation15'), `${JSON.stringify({ part2: PART2, sources: [] })}\n`);
  assert.equal(await readNs5OperationBlock(MODULE), '');
  put(draftFile(MODULE, 'operation15'), `${JSON.stringify({ part1: '   ', part2: PART2 })}\n`);
  assert.equal(await readNs5OperationBlock(MODULE), '');
});

void test('readNs5OperationBlock keeps only part 1 under the priority header', async () => {
  const put = installStor();
  put(draftFile(MODULE, 'operation15'), `${JSON.stringify({
    part1: PART1,
    part2: PART2,
    sources: [{ title: 'Desk', url: 'https://example.com/desk' }],
  })}\n`);
  const block = await readNs5OperationBlock(MODULE);
  assert.match(block, /^## Client request, described further\n/);
  assert.match(block, /The client request has priority/);
  assert.match(block, /where they diverge the request wins/);
  assert.equal(block.includes(PART1), true);
  assert.equal(block.includes(PART2), false);
  assert.equal(block.includes('example.com'), false);
});

void test('the six request steps read the operation block; module, judge and finalize do not', () => {
  const steps = path.join(path.dirname(fileURLToPath(import.meta.url)), '../steps');
  const uses = [
    'journeys20/agentNs5Journeys.ts',
    'workflows50/agentNs5Workflows.ts',
    'ontology30/agentNs5Ontology.ts',
    'rules40/agentNs5Rules.ts',
    'access60/agentNs5Access.ts',
    'integration70/agentNs5Integration.ts',
  ];
  for (const file of uses) {
    assert.equal(readFileSync(path.join(steps, file), 'utf8').includes('readNs5OperationBlock'), true, file);
  }
  for (const file of ['module10/agentNs5Module.ts', 'judge35/agentNs5Judge.ts', 'finalize80/agentNs5Finalize.ts']) {
    assert.equal(readFileSync(path.join(steps, file), 'utf8').includes('readNs5OperationBlock'), false, file);
  }
});

