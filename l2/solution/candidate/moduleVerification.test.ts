/// <mls fileReference="_102035_/l2/solution/candidate/moduleVerification.test.ts" enhancement="_blank" />

import assert from 'node:assert/strict';
import test from 'node:test';
import { ns5OntologyEntityIds, type Ns5OntologyAnyIndex } from '/_102035_/l2/solution/ontologyView.js';
import { loadNs5Defs } from '/_102035_/l2/solution/testing/ns5RealFixtures.test.js';
import type {
  Ns5AccessArtifact,
  Ns5IntegrationArtifact,
  Ns5JourneyArtifact,
  Ns5JourneyIndexArtifact,
  Ns5ModuleArtifact,
  Ns5OntologyAnyEntity,
  Ns5RulesAny,
  Ns5WorkflowsArtifact,
} from '/_102035_/l2/solution/types.js';
import { NS5_LIFECYCLE_FORM } from '/_102035_/l2/solution/helpers/ontologyLifecycleForm.js';
import { NS5_STEP_WRITES_FORM } from '/_102035_/l2/solution/helpers/journeyStepForm.js';
import {
  CANDIDATE_GATE_KINDS,
  assembleCandidateModule,
  classifyCandidateIssues,
  freshCandidateIssues,
  verifyCandidateModule,
  type CandidateModule,
} from '/_102035_/l2/solution/candidate/moduleVerification.js';

function tarefasDefs<T>(name: string): T {
  return loadNs5Defs<T>('fixtures/finalize80', 'tarefas', name);
}

function tarefasModule(): CandidateModule {
  const journeyIndex = tarefasDefs<Ns5JourneyIndexArtifact>('journeys/index.defs.ts');
  const ontologyIndex = tarefasDefs<Ns5OntologyAnyIndex>('ontology/index.defs.ts');
  return {
    module: tarefasDefs<Ns5ModuleArtifact>('module.defs.ts'),
    journeyIndex,
    journeys: journeyIndex.journeys.map(entry => tarefasDefs<Ns5JourneyArtifact>(`journeys/${entry.journeyId}.defs.ts`)),
    ontologyIndex,
    entities: ns5OntologyEntityIds(ontologyIndex).map(entityId => tarefasDefs<Ns5OntologyAnyEntity>(`ontology/${entityId}.defs.ts`)),
    rules: tarefasDefs<Ns5RulesAny>('rules.defs.ts'),
    workflows: tarefasDefs<Ns5WorkflowsArtifact>('workflows.defs.ts'),
    access: tarefasDefs<Ns5AccessArtifact>('access.defs.ts'),
    integration: tarefasDefs<Ns5IntegrationArtifact>('integration.defs.ts'),
  };
}

test('tarefas v3 has no fresh gate error', () => {
  const artifacts = tarefasModule();
  const baseline = verifyCandidateModule(artifacts, CANDIDATE_GATE_KINDS, []);
  const fresh = freshCandidateIssues(classifyCandidateIssues(baseline, verifyCandidateModule(artifacts, CANDIDATE_GATE_KINDS, [])));
  assert.deepEqual(fresh, [], fresh.map(issue => `${issue.kind} ${issue.code} ${issue.path}`).join('; '));
  assert.equal(baseline.filter(issue => issue.kind === 'coherence').length, 0);
});

test('lifecycleStates that is not an array is an ontology issue naming the entity, not a thrown error', () => {
  const artifacts = tarefasModule();
  const first = artifacts.entities[0] as unknown as Record<string, unknown>;
  const broken: CandidateModule = {
    ...artifacts,
    entities: [{ ...first, lifecycleStates: { available: 'command' } } as unknown as Ns5OntologyAnyEntity, ...artifacts.entities.slice(1)],
  };
  const issues = verifyCandidateModule(broken, CANDIDATE_GATE_KINDS, []);
  assert.equal(issues.length, 1);
  assert.equal(issues[0].kind, 'ontology');
  assert.equal(issues[0].code, 'NRP_GATE_FAILED');
  assert.equal(issues[0].path, `ontology.${String(first.entityId)}.lifecycleStates`);
  assert.match(issues[0].message, new RegExp(`lifecycleStates of ${String(first.entityId)} must be an array`));
  assert.deepEqual(verifyCandidateModule(artifacts, CANDIDATE_GATE_KINDS, []).filter(issue => issue.code === 'NRP_GATE_FAILED'), []);
});

test('a property no gate reads, like a nested lifecycle block, is an ontology issue with the right form in the message', () => {
  const artifacts = tarefasModule();
  const first = artifacts.entities[0] as unknown as Record<string, unknown>;
  const broken: CandidateModule = {
    ...artifacts,
    entities: [{ ...first, lifecycle: { states: ['a', 'b'] } } as unknown as Ns5OntologyAnyEntity, ...artifacts.entities.slice(1)],
  };
  const issues = verifyCandidateModule(broken, CANDIDATE_GATE_KINDS, []);
  assert.equal(issues.length, 1, issues.map(issue => issue.path).join(','));
  assert.equal(issues[0].kind, 'ontology');
  assert.equal(issues[0].path, `ontology.${String(first.entityId)}.lifecycle`);
  assert.ok(issues[0].message.includes(NS5_LIFECYCLE_FORM), 'the message carries the shared lifecycle form');
});

test('a step property no gate reads, like alsoWrites, is a journeys issue that teaches affects', () => {
  const artifacts = tarefasModule();
  const journeys = structuredClone(artifacts.journeys);
  (journeys[0].business.steps[0] as unknown as Record<string, unknown>).alsoWrites = [{ entity: 'X' }];
  const issues = verifyCandidateModule({ ...artifacts, journeys }, CANDIDATE_GATE_KINDS, []);
  assert.equal(issues.length, 1, issues.map(issue => issue.path).join(','));
  assert.equal(issues[0].kind, 'journeys');
  assert.match(issues[0].path, /^journeys\.[A-Za-z0-9]+\.steps\[0\]\.alsoWrites$/);
  assert.ok(issues[0].message.includes(NS5_STEP_WRITES_FORM));
});

test('an initialState that is no lifecycle state is an oracle error on the entity, owned by ontology', () => {
  const artifacts = tarefasModule();
  const index = artifacts.entities.findIndex(entity => (entity as unknown as { lifecycleStates?: unknown[] }).lifecycleStates?.length);
  assert.ok(index >= 0, 'the fixture has an entity with a lifecycle');
  const entity = artifacts.entities[index] as unknown as Record<string, unknown>;
  const entities = artifacts.entities.map((item, at) => at === index ? { ...entity, initialState: 'noSuchState' } as unknown as Ns5OntologyAnyEntity : item);
  const issues = verifyCandidateModule({ ...artifacts, entities }, CANDIDATE_GATE_KINDS, []).filter(issue => issue.code === 'NS5_INITIAL_STATE');
  assert.equal(issues.length, 1);
  assert.equal(issues[0].path, `ontology.${String(entity.entityId)}.initialState`);
  assert.equal(issues[0].kind, 'coherence');
});

test('a new rules error blocks and an error already on the module does not', () => {
  const artifacts = tarefasModule();
  const baseline = verifyCandidateModule(artifacts, CANDIDATE_GATE_KINDS, []);
  const stale = classifyCandidateIssues(baseline, verifyCandidateModule(artifacts, CANDIDATE_GATE_KINDS, []));
  assert.equal(freshCandidateIssues(stale).length, 0);
  assert.ok(stale.filter(issue => issue.baseline).length === baseline.length);

  const catalog = artifacts.rules as { rules: { ruleId: string; description: string }[] };
  const broken = assembleCandidateModule(artifacts, [{
    mode: 'model',
    kind: 'rules',
    artifact: {
      files: [{
        id: 'rules',
        artifact: { ...artifacts.rules, rules: [...catalog.rules, { ruleId: 'semDescricao', description: '' }] },
      }],
    },
  }]);
  const fresh = freshCandidateIssues(classifyCandidateIssues(baseline, verifyCandidateModule(broken, CANDIDATE_GATE_KINDS, [])));
  assert.ok(fresh.some(issue => issue.code === 'NS5_RULES_DESCRIPTION'), fresh.map(issue => `${issue.kind} ${issue.code}`).join(','));
});

/** l4_p4_305: what an ontology edit does to the entity list of the candidate when it changes the index. */
function ontologyEdit(artifacts: CandidateModule, files: Array<{ id: string; artifact: unknown }>): CandidateModule {
  return assembleCandidateModule(artifacts, [{ mode: 'model', kind: 'ontology', artifact: { files } }]);
}

test('an entity the base index listed and the edited index removed leaves the candidate', () => {
  const artifacts = tarefasModule();
  const index = artifacts.ontologyIndex as unknown as { entities: Array<{ entityId: string }> };
  const removed = index.entities[index.entities.length - 1].entityId;
  const edited = { ...index, entities: index.entities.filter(row => row.entityId !== removed) };
  const next = ontologyEdit(artifacts, [{ id: 'index', artifact: edited }]);
  assert.ok(artifacts.entities.some(entity => entity.entityId === removed));
  assert.deepEqual(next.entities.map(entity => entity.entityId), artifacts.entities.map(entity => entity.entityId).filter(id => id !== removed));
});

test('a new entity with no line in the index stays in the candidate, so the gate names it', () => {
  const artifacts = tarefasModule();
  const first = structuredClone(artifacts.entities[0]) as unknown as Record<string, unknown>;
  const fresh = { ...first, entityId: 'Fresh' } as unknown as Ns5OntologyAnyEntity;
  const next = ontologyEdit(artifacts, [{ id: 'Fresh', artifact: fresh }]);
  assert.deepEqual(next.entities.map(entity => entity.entityId), [...artifacts.entities.map(entity => entity.entityId), 'Fresh']);
  const issues = verifyCandidateModule(next, CANDIDATE_GATE_KINDS, []);
  assert.ok(issues.some(issue => issue.path.startsWith('ontology.Fresh')), issues.map(issue => issue.path).join(','));
});

test('an ontology edit that leaves the index as it was drops no entity', () => {
  const artifacts = tarefasModule();
  const same = ontologyEdit(artifacts, [{ id: 'index', artifact: structuredClone(artifacts.ontologyIndex) }]);
  assert.deepEqual(same.entities, artifacts.entities);
  assert.deepEqual(same.ontologyIndex, artifacts.ontologyIndex);
});
