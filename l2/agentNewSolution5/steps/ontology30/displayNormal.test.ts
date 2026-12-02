/// <mls fileReference="_102035_/l2/agentNewSolution5/steps/ontology30/displayNormal.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { ddm } from '/_102034_/l4/ontology/ddm.defs.js';
import { mdm } from '/_102034_/l4/ontology/mdm.defs.js';
import { tdm } from '/_102034_/l4/ontology/tdm.defs.js';
import { readAgentText } from '/_102035_/l2/solution/fs.js';
import { withNs5LifecycleForm } from '/_102035_/l2/solution/helpers/ontologyLifecycleForm.js';
import { extractNs4ClassicJsonObject } from '/_102035_/l2/solution/helpers/ns4ClassicDefs.js';
import {
  normalizeNs5OntologyEntityV3,
  normalizeNs5OntologyPlanV3,
} from '/_102035_/l2/solution/gates/ontology30/contractsV3.js';
import { entityShapeIssuesV3 } from '/_102035_/l2/solution/gates/ontology30/entityShapeV3.js';
import { validateNs5OntologyEntityV3 } from '/_102035_/l2/solution/gates/ontology30/gateV3.js';
import type { Ns5OntologyEntityV3 } from '/_102035_/l2/solution/types.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const TELEGRAM_BOT = path.resolve(HERE, '../../../../../mls-102047/l4/telegram/ontology/TelegramBot.defs.ts');

function codes(issues: { code: string }[]): string[] {
  return issues.map(item => item.code);
}

function planOf(entityId: string, kind: 'entity' | 'external' = 'entity') {
  return normalizeNs5OntologyPlanV3({
    businessDomain: 'Bots',
    entities: [{ entityId, kind, class: 'core', storageKind: 'relational', title: entityId, description: 'x', displayField: 'name', writer: 'journey' }],
    relationships: [],
  } as never, 'bots');
}

function build(entityId: string, fields: Record<string, unknown>[]) {
  const plan = planOf(entityId);
  const built = normalizeNs5OntologyEntityV3({
    record: { fields: [{ id: 'name', type: 'string', title: 'Name', indexed: true }, ...fields] },
    relationships: [], capabilities: [], rules: [], entityId,
  } as never, entityId, { moduleName: 'bots', mdm, plan }, [])!;
  return {
    built,
    plan,
    issues: (entity: typeof built) => codes(validateNs5OntologyEntityV3(entity, plan, { moduleName: 'bots', mdm, tdm, ddm }).issues),
  };
}

void test('l4_p4_243: normal on common fields is dropped; onRequest on the key is kept', () => {
  const bot = build('Bot', [
    { id: 'accessKey', type: 'string', title: 'Key', display: 'onRequest' },
    { id: 'label', type: 'string', title: 'Label', display: 'normal' },
  ]);
  assert.equal(bot.built.record.fields.accessKey?.display, 'onRequest');
  assert.equal('display' in bot.built.record.fields.label!, false);
  assert.equal('display' in bot.built.record.fields.name!, false);
  const audit = build('AuditLog', [
    { id: 'body', type: 'text', title: 'Body', display: 'normal' },
  ]);
  assert.equal('display' in audit.built.record.fields.body!, false);
});

void test('l4_p4_243: normal on a derived field, on id and next to secret is not an error', () => {
  const raw = {
    schemaVersion: '3.0', entityId: 'Bot', kind: 'entity',
    storage: { target: 'postgres', table: 'bot', kind: 'relational' },
    record: { fields: {
      id: { type: 'uuid', display: 'normal' },
      token: { type: 'text', display: 'normal', secret: true },
      total: { type: 'integer', derived: true, display: 'normal' },
    } },
  };
  assert.deepEqual(entityShapeIssuesV3(raw), []);
  const built = build('Bot', [
    { id: 'token', type: 'string', title: 'Token', secret: true, display: 'normal' },
    { id: 'total', type: 'integer', title: 'Total', derived: true, display: 'normal' },
  ]);
  const displayCodes = built.issues(built.built).filter(code => code.startsWith('NS5_ONTOLOGY_DISPLAY'));
  assert.deepEqual(displayCodes, []);
});

void test('l4_p4_243: onRequest on a derived field is still refused', () => {
  const marked = build('Bot', [{ id: 'accessKey', type: 'string', title: 'Key', display: 'onRequest' }]);
  const onDerived = structuredClone(marked.built);
  onDerived.record.fields.accessKey = { ...onDerived.record.fields.accessKey!, derived: true };
  assert.ok(marked.issues(onDerived).includes('NS5_ONTOLOGY_DISPLAY_DERIVED'));
});

void test('l4_p4_244: display says what the server gives back, once, right after normal', async () => {
  const saved = globalThis.mls;
  const key = 'promptEntity';
  globalThis.mls = {
    stor: {
      files: { [key]: { getContent: async () => readFileSync(path.join(HERE, 'promptEntity.md'), 'utf8') } },
      getKeyToFile: () => key,
    },
  } as typeof mls;
  try {
    const prompt = withNs5LifecycleForm(await readAgentText('steps/ontology30', 'promptEntity', '.md'));
    const normal = 'Every other field is `display: "normal"`.';
    const added = '`display` says what the server gives back, not what a screen shows: a reference, an id or a key this module reads back to work is `display: "normal"`, even when no screen shows it.';
    assert.equal(prompt.split(added).length - 1, 1);
    const at = prompt.indexOf(normal);
    assert.ok(at >= 0);
    assert.ok(prompt.slice(at + normal.length).trimStart().startsWith(added));
  } finally {
    globalThis.mls = saved;
  }
});

void test('l4_p4_243: an existing module with display still reads the same', () => {
  const src = readFileSync(TELEGRAM_BOT, 'utf8');
  const entity = JSON.parse(extractNs4ClassicJsonObject(src)) as Ns5OntologyEntityV3;
  assert.equal(entity.record.fields.details?.fields?.accessKey?.display, 'onRequest');
  assert.deepEqual(entityShapeIssuesV3(entity), []);
});
