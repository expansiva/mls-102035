/// <mls fileReference="_102035_/l2/agentNewSolution5/steps/access60/ns5AccessOptionalLink.test.ts" enhancement="_blank"/>

// l4_p4_425 s1: own/assigned/related take a link that may be empty. A record with no key is simply not one of
// the person's; an external actor's own grant through such a link is told to the reviewer, never refused.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { buildNs5AccessHumanPrompt } from '/_102035_/l2/agentNewSolution5/steps/access60/agentNs5Access.js';
import {
  anchorPath,
  applyNs5AccessFormNormalizations,
  ns5AccessKeyedRelationships,
  type Ns5AccessEntityView,
  type Ns5AccessRelationshipView,
} from '/_102035_/l2/solution/gates/access60/contracts.js';
import { validateNs5Access, type Ns5AccessGateResult } from '/_102035_/l2/solution/gates/access60/gate.js';
import { runNs5Oracle } from '/_102035_/l2/solution/gates/finalize80/gate.js';
import type { Ns5OracleSources } from '/_102035_/l2/solution/gates/finalize80/contracts.js';
import { ns5OntologyEdges, ns5OntologyEntityViews, type Ns5OntologyAnyIndex } from '/_102035_/l2/solution/ontologyView.js';
import type { Ns5AccessActor, Ns5AccessGrant, Ns5OntologyEntityV3 } from '/_102035_/l2/solution/types.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));

const person: Ns5AccessActor = {
  actorId: 'holder', kind: 'external', origin: 'named', title: 'Holder', description: 'Outside person.', personEntity: 'Holder',
};

function v3(entityId: string, fields: Record<string, { type: string; required?: boolean }>): Ns5OntologyEntityV3 {
  return {
    schemaVersion: '2026-09-17-ns5-ontology-v3.1',
    moduleName: 'sample',
    entityId,
    title: entityId,
    description: entityId,
    displayField: 'id',
    ...(entityId === 'Holder' ? { kind: 'role', subtype: 'Person' } : { kind: 'entity', class: 'core' }),
    record: { fields: { id: { type: 'uuid', required: true }, ...fields } },
    relationships: {},
    capabilities: {},
    rules: [],
  } as unknown as Ns5OntologyEntityV3;
}

/** A module with a person, a record with a key to it, and a child of the record. */
function sample(options: { holderRequired: boolean; lineRequired?: boolean }) {
  const holder = v3('Holder', {});
  const charge = v3('Charge', { holderId: { type: 'record', required: options.holderRequired } });
  const line = v3('Line', { chargeId: { type: 'record', required: options.lineRequired !== false } });
  const loose = v3('Loose', {});
  const entities = ns5OntologyEntityViews([holder, charge, line, loose]);
  const index = {
    schemaVersion: '2026-09-17-ns5-ontology-v3.1',
    moduleName: 'sample',
    entities: [],
    relationships: [
      {
        relationshipId: 'chargeHolder', from: 'Charge', to: 'Holder', type: 'manyToOne',
        required: options.holderRequired, mode: 'fk', field: 'Charge.holderId', description: 'Who it is for.',
      },
      // The parent may have no child, so the link is not required; the child's key column says more.
      {
        relationshipId: 'chargeLines', from: 'Charge', to: 'Line', type: 'oneToMany',
        required: false, mode: 'fk', field: 'Line.chargeId', description: 'Its lines.',
      },
    ],
  } as unknown as Ns5OntologyAnyIndex;
  return { entities, index, relationships: ns5OntologyEdges(index) };
}

function grantOf(mode: Ns5AccessGrant['dataScope']['mode'], entityRefs: string[], actorRef = 'holder'): Ns5AccessGrant {
  return {
    grantId: 'mine',
    actorRef,
    title: 'Mine',
    description: 'Reads them.',
    entityRefs,
    dataScope: { mode, anchorEntity: 'Holder', description: 'The records of the person.' },
    disclosure: { mode: 'fullRecord', description: 'The record.' },
  };
}

function gate(
  grant: Ns5AccessGrant,
  data: { entities: readonly Ns5AccessEntityView[]; relationships: readonly Ns5AccessRelationshipView[] },
  actors: readonly Ns5AccessActor[] = [person],
): Ns5AccessGateResult {
  return validateNs5Access([grant], { actors, entities: data.entities, relationships: data.relationships, journeys: [] });
}

const errorsOf = (result: Ns5AccessGateResult) => result.issues.filter(issue => issue.severity === 'error').map(issue => issue.code);
const optionalOf = (result: Ns5AccessGateResult) => result.issues.filter(issue => issue.code === 'NS5_ACCESS_OWN_OPTIONAL_LINK');

void test('own by an optional link passes and the warning names each entity', () => {
  const data = sample({ holderRequired: false });
  const result = gate(grantOf('own', ['Charge', 'Line']), data);
  assert.equal(result.ok, true, JSON.stringify(result.issues));
  const warnings = optionalOf(result);
  assert.deepEqual(warnings.map(issue => issue.severity), ['warning', 'warning']);
  assert.match(warnings[0].message, /Charge reaches Holder by a link that may be empty/);
  assert.match(warnings[1].message, /Line reaches Holder/);
});

void test('own by mandatory links has no warning; the child reaches by its own key', () => {
  const data = sample({ holderRequired: true });
  const result = gate(grantOf('own', ['Charge', 'Line']), data);
  assert.equal(result.ok, true, JSON.stringify(result.issues));
  assert.deepEqual(optionalOf(result), []);
  // The link of the child is not required, and without its column the walk would call it optional.
  assert.equal(anchorPath('Line', 'Holder', data.relationships), null);
  const keyed = ns5AccessKeyedRelationships(data.relationships, data.entities);
  assert.deepEqual(anchorPath('Line', 'Holder', keyed)?.map(hop => hop.toEntity), ['Charge', 'Holder']);
  // The key is the child's: it says nothing about the parent having a child.
  assert.equal(anchorPath('Holder', 'Line', keyed), null);
  const emptyKey = sample({ holderRequired: true, lineRequired: false });
  assert.equal(optionalOf(gate(grantOf('own', ['Line']), emptyKey)).length, 1);
});

void test('an entity with no link to the person is still unreachable', () => {
  const data = sample({ holderRequired: false });
  assert.deepEqual(errorsOf(gate(grantOf('own', ['Loose']), data)), ['NS5_ACCESS_ANCHOR_UNREACHABLE']);
});

void test('a mandatory path is preferred to a shorter optional one', () => {
  const link = (relationshipId: string, fromEntity: string, toEntity: string, required: boolean) =>
    ({ relationshipId, fromEntity, toEntity, required });
  const relationships = [link('short', 'A', 'P', false), link('ab', 'A', 'B', true), link('bp', 'B', 'P', true)];
  assert.deepEqual(anchorPath('A', 'P', relationships, 'any')?.map(hop => hop.relationshipId), ['ab', 'bp']);
  assert.deepEqual(anchorPath('A', 'P', relationships.slice(0, 1), 'any')?.map(hop => hop.relationshipId), ['short']);
});

void test('the optional link serves own, assigned and related, and never widens a scope', () => {
  const data = sample({ holderRequired: false });
  const member: Ns5AccessActor = { ...person, actorId: 'member', kind: 'internal' };
  for (const mode of ['own', 'assigned', 'related'] as const) {
    const { grants } = applyNs5AccessFormNormalizations([grantOf(mode, ['Charge'], 'member')], data.entities, [member]);
    assert.equal(grants[0].dataScope.mode, mode);
    assert.equal(grants[0].dataScope.anchorEntity, 'Holder');
    const result = gate(grants[0], data, [member]);
    assert.equal(result.ok, true, JSON.stringify(result.issues));
    // The warning is about what an outside person is shown.
    assert.deepEqual(optionalOf(result), []);
  }
});

void test('an external actor gets no scope that includes records with no person', () => {
  const data = sample({ holderRequired: false });
  for (const mode of ['custom', 'organization', 'assigned', 'related'] as const) {
    assert.ok(errorsOf(gate(grantOf(mode, ['Charge']), data)).includes('NS5_ACCESS_EXTERNAL_OWN'), mode);
  }
});

void test('I5 of finalize80 agrees with access60', () => {
  const report = (holderRequired: boolean, entityRefs: string[]) => {
    const data = sample({ holderRequired });
    const oracle = runNs5Oracle({
      module: { moduleName: 'sample' },
      journeys: [],
      journeyIndex: { journeys: [] },
      entities: data.entities,
      ontologyIndex: data.index,
      rules: { rules: [] },
      workflows: { processes: [] },
      access: { actors: [person], grants: [grantOf('own', entityRefs)] },
      integration: { inbound: [], outbound: [], plugins: [] },
    } as unknown as Ns5OracleSources);
    return {
      errors: oracle.errors.filter(issue => issue.checkId === 'I5'),
      warnings: oracle.warnings.filter(issue => issue.checkId === 'I5').map(issue => issue.message),
    };
  };
  const optional = report(false, ['Charge', 'Line']);
  assert.deepEqual(optional.errors, []);
  assert.equal(optional.warnings.length, 2);
  assert.match(optional.warnings[0], /Charge reaches Holder by a link that may be empty/);
  assert.deepEqual(report(true, ['Charge', 'Line']), { errors: [], warnings: [] });
  assert.equal(report(false, ['Loose']).errors.length, 1);
});

void test('the access prompt says what an optional link gives, and shows the links that may be empty', () => {
  const prompt = readFileSync(path.join(HERE, 'prompt.md'), 'utf8');
  assert.ok(prompt.includes('When the link from a record to the person may be empty, an `own` grant reaches only the records that have that very person in it. A record with no person linked is shown to no `external` actor, and the `description` of the scope says so. For `own`, `assigned` and `related`, the `description` also says in words how each entity of the grant reaches the person, link by link.'));
  const data = sample({ holderRequired: false });
  const human = buildNs5AccessHumanPrompt({
    sourcePrompt: 'A request.',
    userLanguage: 'en',
    actors: [person],
    journeys: [],
    entities: data.entities,
    relationships: data.relationships,
  });
  assert.match(human, /chargeHolder: Charge -> Holder \(manyToOne, may be empty\)/);
  assert.match(human, /chargeLines: Charge -> Line \(oneToMany, never empty on Line\)/);
});
