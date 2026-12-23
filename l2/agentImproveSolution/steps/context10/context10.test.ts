/// <mls fileReference="_102035_/l2/agentImproveSolution/steps/context10/context10.test.ts" enhancement="_blank" />

import assert from 'node:assert/strict';
import test from 'node:test';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { IAgentMeta } from '/_102027_/l2/aiAgentBase.js';
import { beforePromptStep } from '/_102035_/l2/agentImproveSolution/agentImproveSolution.js';
import { loadImproveArtifacts } from '/_102035_/l2/agentImproveSolution/helpers/artifacts.js';
import {
  IMPROVE_CONTEXT_MAX_CHARS,
  buildImproveContext,
  type ImproveContext,
  type ImproveEntitySummary,
} from '/_102035_/l2/agentImproveSolution/helpers/context.js';
import { improveL4Text } from '/_102035_/l2/agentImproveSolution/steps/notes25/subjects.js';
import { IMPROVE_DEFAULT_DIRECTION } from '/_102035_/l2/agentImproveSolution/helpers/invocation.js';
import type { ImproveContextResult } from '/_102035_/l2/agentImproveSolution/steps/context10/context10.js';
import { extractNs4ClassicJsonObject } from '/_102035_/l2/solution/helpers/ns4ClassicDefs.js';
import { setModuleRoot } from '/_102035_/l2/solution/fs.js';
import type { ImproveArtifact } from '/_102035_/l2/solution/improve/types.js';
import type { ImproveRevisionSnapshot } from '/_102035_/l2/solution/improve/store.js';

const PROJECT = 102047;
const MODULE = 'compras';
const FIXTURE = join(dirname(fileURLToPath(import.meta.url)), '../../fixtures/compras');
const META = { agentName: 'agentImproveSolution' } as IAgentMeta;

type Stored = {
  project: number; level: number; folder: string; shortName: string; extension: string;
  status: string; versionRef: string; content: string;
  getValueInfo: () => Promise<{ content: string }>;
  getContent: () => Promise<string>;
};

function keyOf(info: { project: number; level: number; folder: string; shortName: string; extension: string }): string {
  return `${info.project}_${info.level}_${info.folder}/${info.shortName}${info.extension}`;
}

function seedFixture(files: Record<string, Stored>, dir: string, rel = ''): void {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const next = join(dir, entry.name);
    const nextRel = rel ? `${rel}/${entry.name}` : entry.name;
    if (entry.isDirectory()) { seedFixture(files, next, nextRel); continue; }
    if (!entry.name.endsWith('.defs.ts')) continue;
    const folder = rel ? `${MODULE}/${rel}` : MODULE;
    const file: Stored = {
      project: PROJECT, level: 4, folder, shortName: entry.name.slice(0, -'.defs.ts'.length), extension: '.defs.ts',
      status: 'changed', versionRef: '1', content: readFileSync(next, 'utf8'),
      getValueInfo: async () => ({ content: file.content }),
      getContent: async () => file.content,
    };
    files[keyOf(file)] = file;
  }
}

function installHost(): void {
  const files: Record<string, Stored> = {};
  seedFixture(files, FIXTURE);
  (globalThis as unknown as { mls: unknown }).mls = { actualProject: PROJECT, stor: { files, getKeyToFile: keyOf } };
  setModuleRoot(MODULE, null);
}

/** The fixture file as the test reads it from disk, independent of the code under test. */
function disk<T>(rel: string): T {
  const json = extractNs4ClassicJsonObject(readFileSync(join(FIXTURE, rel), 'utf8'));
  assert.ok(json, rel);
  return JSON.parse(json) as T;
}

interface DiskJourney {
  journeyId: string;
  business: { steps: Array<{ description: string }>; outcome: { statement: string } };
}

function diskJourneys(): DiskJourney[] {
  return readdirSync(join(FIXTURE, 'journeys'))
    .filter(name => name.endsWith('.defs.ts') && name !== 'index.defs.ts')
    .sort()
    .map(name => disk<DiskJourney>(`journeys/${name}`));
}

function context(): mls.msg.ExecutionContext {
  return { message: { threadId: 'thread', orderAt: 'order', content: '' }, task: { PK: 'task' }, isTest: true } as mls.msg.ExecutionContext;
}

function contextStep(prompt: string): mls.msg.AIAgentStep {
  return {
    type: 'agent', stepId: 3, interaction: null, nextSteps: [], status: 'waiting_human_input',
    agentName: 'agentImproveSolution', stepTitle: 'context', prompt, rags: [],
    planning: { planId: 'context10', dependsOn: ['entry10-done'], executionMode: 'sequential', executionHost: 'client' },
  };
}

function parent(): mls.msg.AIAgentStep {
  return {
    type: 'agent', stepId: 1, interaction: null, nextSteps: [], status: 'waiting_human_input',
    agentName: 'agentImproveSolution', stepTitle: 'Improve', prompt: '', rags: [],
    planning: { planId: 'root', dependsOn: [], executionMode: 'sequential', executionHost: 'client' },
  };
}

void test('the fixture module builds a context with a size, the journeys with their text and the rest whole', async () => {
  installHost();
  const artifacts = await loadImproveArtifacts(MODULE);
  const built = buildImproveContext(artifacts, { direction: IMPROVE_DEFAULT_DIRECTION });
  const ctx = built.context;

  assert.ok(built.chars > 0);
  assert.equal(built.chars, built.text.length);
  assert.ok(built.chars <= IMPROVE_CONTEXT_MAX_CHARS);
  assert.deepEqual(JSON.parse(built.text), ctx);

  const module = disk<{ moduleName: string; userLanguage: string; sourcePrompt: string }>('module.defs.ts');
  assert.equal(ctx.moduleName, module.moduleName);
  assert.equal(ctx.userLanguage, module.userLanguage);
  assert.equal(ctx.sourcePrompt, module.sourcePrompt);
  assert.ok(ctx.sourcePrompt.length > 0);
  assert.equal(ctx.direction, IMPROVE_DEFAULT_DIRECTION);

  // The whole artifacts.
  assert.deepEqual(ctx.module, module);
  assert.deepEqual(ctx.rules, disk('rules.defs.ts'));
  assert.deepEqual(ctx.access, disk('access.defs.ts'));
  assert.deepEqual(ctx.workflows, disk('workflows.defs.ts'));
  assert.deepEqual(ctx.integration, disk('integration.defs.ts'));
  assert.deepEqual(ctx.ontologyIndex, disk('ontology/index.defs.ts'));
  assert.equal(ctx.entitiesSummarized, false);
  const entityFiles = readdirSync(join(FIXTURE, 'ontology')).filter(name => name !== 'index.defs.ts').sort();
  assert.ok(entityFiles.length > 0);
  const byId = new Map((ctx.entities as Array<{ entityId: string }>).map(entity => [entity.entityId, entity]));
  assert.equal(byId.size, entityFiles.length);
  for (const name of entityFiles) {
    const entity = disk<{ entityId: string }>(`ontology/${name}`);
    assert.deepEqual(byId.get(entity.entityId), entity, entity.entityId);
  }

  // Every journey goes with its id and the whole business part, so the text of steps and outcome is there.
  const journeys = diskJourneys();
  assert.ok(journeys.length > 0);
  assert.equal(ctx.journeys.length, journeys.length);
  assert.equal(Object.hasOwn(ctx, 'journeyStepFormat'), false);
  for (const journey of journeys) {
    const sent = ctx.journeys.find(item => item.journeyId === journey.journeyId);
    assert.deepEqual(sent, { journeyId: journey.journeyId, business: journey.business }, journey.journeyId);
    for (const step of journey.business.steps) assert.ok(built.text.includes(JSON.stringify(step.description)), step.description);
    assert.ok(built.text.includes(JSON.stringify(journey.business.outcome.statement)), journey.journeyId);
  }
});

void test('over the limit the entities become a summary and nothing else is cut', async () => {
  installHost();
  const artifacts = await loadImproveArtifacts(MODULE);
  const whole = buildImproveContext(artifacts, { direction: 'x' });
  const small = buildImproveContext(artifacts, { direction: 'x', limit: whole.chars - 1 });
  assert.equal(small.context.entitiesSummarized, true);
  assert.ok(small.chars < whole.chars);
  const summaries = small.context.entities as ImproveEntitySummary[];
  assert.equal(summaries.length, artifacts.entities.length);
  for (const entity of artifacts.entities) {
    const summary = summaries.find(item => item.entityId === entity.entityId);
    assert.ok(summary, entity.entityId);
    assert.equal(summary.title, entity.title);
    assert.deepEqual(Object.keys(summary).sort(), ['entityId', 'fields', 'title']);
    assert.deepEqual(summary.fields, Object.keys((entity as unknown as { record: { fields: object } }).record.fields));
  }
  const rest = (value: ImproveContext): Omit<ImproveContext, 'entities' | 'entitiesSummarized'> => {
    const { entities: _entities, entitiesSummarized: _summarized, ...others } = value;
    return others;
  };
  assert.deepEqual(rest(small.context), rest(whole.context));
  // At the limit exactly, the whole context stays.
  assert.equal(buildImproveContext(artifacts, { direction: 'x', limit: whole.chars }).context.entitiesSummarized, false);
});

void test('an entity in the flat v2 form is summarized by its field ids', async () => {
  installHost();
  const artifacts = await loadImproveArtifacts(MODULE);
  const flat = {
    schemaVersion: '2026-09-11-ns5-ontology-v2', moduleName: MODULE, entityId: 'FlatEntity', title: 'Flat',
    description: 'd', kind: 'core', fields: [{ fieldId: 'alpha', type: 'string' }, { fieldId: 'beta', type: 'integer' }],
  };
  const mixed = { ...artifacts, entities: [flat as unknown as (typeof artifacts.entities)[number]] };
  const built = buildImproveContext(mixed, { direction: 'x', limit: 1 });
  assert.deepEqual(built.context.entities, [{ entityId: 'FlatEntity', title: 'Flat', fields: ['alpha', 'beta'] }]);
});

void test('context10 records the measure in its result, keeps the context out of it and closes itself last', async () => {
  installHost();
  const prompt = JSON.stringify({ moduleName: MODULE, direction: 'closer to the market leaders' });
  const intents = await beforePromptStep(META, context(), parent(), contextStep(prompt), 1);
  const planted = intents.filter(item => item.type === 'add-step') as mls.msg.AgentIntentAddStep[];
  assert.equal(planted.length, 2);
  const done = planted[0].step as mls.msg.AIResultStep;
  assert.equal(done.planning?.planId, 'context10-done');
  const result = JSON.parse(done.result) as ImproveContextResult;

  const artifacts = await loadImproveArtifacts(MODULE);
  const built = buildImproveContext(artifacts, { direction: 'closer to the market leaders' });
  assert.ok(result.chars > 0);
  assert.equal(result.chars, built.chars);
  assert.equal(result.direction, 'closer to the market leaders');
  assert.equal(result.userLanguage, artifacts.module.userLanguage);
  assert.equal(result.limit, IMPROVE_CONTEXT_MAX_CHARS);
  assert.equal(result.entitiesSummarized, false);
  assert.deepEqual(result.counts, { entities: artifacts.entities.length, journeys: artifacts.journeys.length });
  assert.ok(result.sectionChars.journeys > 0);
  assert.ok(result.sectionChars.module > 0);
  assert.ok(done.result.length < built.chars / 2, 'the result is the measure, not the context');
  assert.equal(done.result.includes(artifacts.module.sourcePrompt), false);

  // The next step is the research, with the invocation unchanged, planted before context10 closes itself.
  const research = planted[1].step as mls.msg.AIAgentStep;
  assert.equal(research.planning?.planId, 'research20');
  assert.deepEqual(research.planning?.dependsOn, ['context10-done']);
  assert.deepEqual(JSON.parse(String(research.prompt)), { moduleName: MODULE, direction: 'closer to the market leaders' });

  const last = intents[intents.length - 1] as mls.msg.AgentIntentUpdateStatus;
  assert.equal(last.type, 'update-status');
  assert.equal(last.stepId, 3);
  assert.equal(last.status, 'completed');
});

void test('context10 fails, planting nothing, when the module has an incomplete L4', async () => {
  installHost();
  const files = (globalThis as unknown as { mls: { stor: { files: Record<string, Stored> } } }).mls.stor.files;
  delete files[keyOf({ project: PROJECT, level: 4, folder: MODULE, shortName: 'rules', extension: '.defs.ts' })];
  const intents = await beforePromptStep(META, context(), parent(), contextStep(JSON.stringify({ moduleName: MODULE })), 1);
  assert.equal(intents.some(item => item.type === 'add-step'), false);
  const last = intents[intents.length - 1] as mls.msg.AgentIntentUpdateStatus;
  assert.equal(last.status, 'failed');
  assert.match(String(last.traceMsg), /Incomplete L4/u);
});

void test('l4_p4_417: the context carries the later requests right after the original one, and the L4 text leaves them out', async () => {
  installHost();
  const artifacts = await loadImproveArtifacts(MODULE);
  const today = buildImproveContext(artifacts, { direction: 'closer' });
  assert.equal(Object.hasOwn(today.context, 'laterRequests'), false);

  const laterRequests = [{ changeId: 'change1', at: '2026-01-02T03:04:05.000Z', text: 'Unmistakable later wording.' }];
  const built = buildImproveContext({ ...artifacts, module: { ...artifacts.module, assumptions: [], laterRequests } }, { direction: 'closer' });
  assert.equal(built.context.laterRequests, [
    '## Later requests',
    'Each later request was accepted after the ones above it. Where they differ, the latest wins.',
    '', laterRequests[0].at, laterRequests[0].text,
  ].join('\n'));
  const keys = Object.keys(built.context);
  assert.equal(keys[keys.indexOf('sourcePrompt') + 1], 'laterRequests');
  assert.equal(Object.hasOwn(built.context.module, 'laterRequests'), false);
  assert.equal(built.text.split(laterRequests[0].text).length, 2);
  assert.equal(improveL4Text(built.context).includes(laterRequests[0].text), false);
});

const SCHEMA = '2026-12-10-improve-artifact-v1' as const;

void test('legacy artifacts omit improve and baseRevision; a store projects reports, suggestions, history and confirmed intent', async () => {
  installHost();
  const artifacts = await loadImproveArtifacts(MODULE);
  const legacy = { ...artifacts };
  delete legacy.improveArtifact;
  delete legacy.baseRevision;
  delete legacy.confirmedIntent;
  const bare = buildImproveContext(legacy, { direction: 'closer' });
  assert.equal(bare.context.sourcePrompt, artifacts.module.sourcePrompt);
  assert.equal(bare.context.direction, 'closer');
  assert.equal(Object.hasOwn(bare.context, 'improve'), false);
  assert.equal(Object.hasOwn(bare.context, 'baseRevision'), false);
  assert.deepEqual(JSON.parse(bare.text), bare.context);

  const improveArtifact: ImproveArtifact = {
    schemaVersion: SCHEMA,
    moduleName: MODULE,
    reports: [
      {
        id: 'gap-1',
        moduleName: MODULE,
        requirement: 'req-approval',
        target: 'PurchaseOrder',
        cause: 'missing-approval',
        source: [
          {
            producer: 'plannerL1', layer: 'L1', code: 'GAP-A', authorId: 'person-a',
            evidenceRefs: ['ev-1'], intentRef: 'intent-1', impact: 'blocks close', proposedChange: 'add approval',
          },
          {
            producer: 'plannerL2', layer: 'L2', code: 'GAP-B', authorId: 'person-b', evidenceRefs: ['ev-2'],
          },
        ],
        title: 'Missing approval',
        motivation: 'buyers cannot approve',
        firstSeenAt: 't1',
        lastSeenAt: 't2',
        baseRevision: 'rev-report',
        evidenceRefs: ['ev-1', 'ev-2'],
        verificationStatus: 'verified',
        classification: 'moduleGap',
      },
      {
        id: 'def-1',
        moduleName: MODULE,
        requirement: 'req-generator',
        target: 'OrderLine',
        cause: 'generator-stopped',
        source: [{ producer: 'plannerL2', layer: 'L2', code: 'DEF-1', authorId: 'person-c', evidenceRefs: ['ev-3'] }],
        title: 'defect title',
        motivation: 'generator stopped',
        firstSeenAt: 't1',
        lastSeenAt: 't2',
        baseRevision: 'rev-def',
        evidenceRefs: ['ev-3'],
        verificationStatus: 'blocked',
        classification: 'generatorDefect',
        owner: 'generator',
      },
      {
        id: 'unc-1',
        moduleName: MODULE,
        requirement: 'req-open',
        target: 'Vendor',
        cause: 'unmeasured',
        source: [{ producer: 'plannerL1', layer: 'L1', code: 'UNC-1', authorId: 'person-d', evidenceRefs: [] }],
        title: 'open title',
        motivation: 'not measured yet',
        firstSeenAt: 't1',
        lastSeenAt: 't2',
        baseRevision: 'rev-unc',
        evidenceRefs: [],
        verificationStatus: 'notMeasured',
        classification: 'unclassified',
      },
    ],
    suggestions: [
      {
        id: 'sug-d', reportIds: ['gap-1'], priority: 'should', title: 'dismiss me', motivation: 'no',
        proposedChange: 'drop the extra field', status: 'dismissed', baseRevision: 'b1',
      },
      {
        id: 'sug-i', reportIds: ['def-1'], priority: 'must', title: 'ship me', motivation: 'yes',
        proposedChange: 'fix the generator', status: 'implemented', baseRevision: 'b2',
      },
    ],
    history: [
      {
        id: 'h1', suggestionId: 'sug-d', action: 'dismissed', occurredAt: 't3', actorId: 'actor-1',
        revisionRef: 'rev-h1', origin: 'human',
      },
      {
        id: 'h2', suggestionId: 'sug-i', action: 'implemented', occurredAt: 't4', actorId: 'actor-2',
        revisionRef: 'rev-h2', origin: 'automatic', baseRevision: 'base-x', candidateRef: 'cand-1',
        releaseRef: 'rel-1', implementationReceipt: 'rcpt-1',
      },
    ],
  };
  const snapshot: ImproveRevisionSnapshot = {
    schemaVersion: SCHEMA,
    moduleName: MODULE,
    revisionRef: 'rev-confirm',
    outcome: {
      origin: 'human',
      result: 'approved',
      approvedIds: ['sug-i'],
      rejectedIds: ['sug-d'],
      baseRevision: 'base-outcome',
      candidateRef: 'cand-out',
    },
    decisions: [
      { id: 'd1', suggestionId: 'sug-d', origin: 'human', result: 'dismissed', baseRevision: 'base-d' },
      { id: 'd2', suggestionId: 'sug-i', origin: 'automatic', result: 'implemented', candidateRef: 'cand-d', implementationRef: 'impl-d' },
    ],
    artifact: improveArtifact,
  };
  const loaded = {
    ...artifacts,
    baseRevision: 'rel-current',
    improveArtifact,
    confirmedIntent: { revisionRef: 'rev-confirm', request: 'keep the source prompt', snapshot },
  };
  const built = buildImproveContext(loaded, { direction: 'market leaders' });
  assert.equal(built.context.sourcePrompt, artifacts.module.sourcePrompt);
  assert.equal(built.context.direction, 'market leaders');
  assert.notEqual(built.context.sourcePrompt, built.context.direction);
  assert.equal(built.context.baseRevision, 'rel-current');
  assert.deepEqual(JSON.parse(built.text), built.context);

  const improve = built.context.improve;
  assert.ok(improve);
  assert.deepEqual(improve.reports.map(report => report.id), ['gap-1', 'def-1', 'unc-1']);
  const gap = improve.reports[0];
  assert.equal(gap.requirement, 'req-approval');
  assert.equal(gap.target, 'PurchaseOrder');
  assert.equal(gap.cause, 'missing-approval');
  assert.equal(gap.classification, 'moduleGap');
  assert.equal(gap.verificationStatus, 'verified');
  assert.equal(gap.motivation, 'buyers cannot approve');
  assert.deepEqual(gap.evidenceRefs, ['ev-1', 'ev-2']);
  assert.equal(Object.hasOwn(gap, 'owner'), false);
  assert.deepEqual(gap.source, [
    {
      producer: 'plannerL1', layer: 'L1', code: 'GAP-A', evidenceRefs: ['ev-1'],
      intentRef: 'intent-1', impact: 'blocks close', proposedChange: 'add approval',
    },
    { producer: 'plannerL2', layer: 'L2', code: 'GAP-B', evidenceRefs: ['ev-2'] },
  ]);
  const defect = improve.reports[1];
  assert.equal(defect.classification, 'generatorDefect');
  assert.equal(defect.verificationStatus, 'blocked');
  assert.equal(defect.owner, 'generator');
  const open = improve.reports[2];
  assert.equal(open.classification, 'unclassified');
  assert.equal(open.verificationStatus, 'notMeasured');
  assert.deepEqual(improve.suggestions, [
    { id: 'sug-d', reportIds: ['gap-1'], status: 'dismissed', priority: 'should', title: 'dismiss me', motivation: 'no', proposedChange: 'drop the extra field' },
    { id: 'sug-i', reportIds: ['def-1'], status: 'implemented', priority: 'must', title: 'ship me', motivation: 'yes', proposedChange: 'fix the generator' },
  ]);
  assert.equal(improve.history[0].decision, 'dismissed');
  assert.equal(improve.history[0].origin, 'human');
  assert.equal(improve.history[0].revisionRef, 'rev-h1');
  assert.equal(Object.hasOwn(improve.history[0], 'actorId'), false);
  assert.equal(improve.history[1].decision, 'implemented');
  assert.equal(improve.history[1].origin, 'automatic');
  assert.equal(improve.history[1].revisionRef, 'rev-h2');
  assert.notEqual(improve.history[0].origin, improve.history[1].origin);
  assert.notEqual(improve.history[0].revisionRef, improve.history[1].revisionRef);
  assert.notEqual(improve.history[0].decision, improve.history[1].decision);
  const intent = improve.confirmedIntent;
  assert.ok(intent);
  assert.equal(intent.revisionRef, 'rev-confirm');
  assert.equal(intent.request, 'keep the source prompt');
  assert.equal(intent.outcome?.result, 'approved');
  assert.equal(intent.outcome?.origin, 'human');
  assert.deepEqual(intent.decisions?.map(item => item.result), ['dismissed', 'implemented']);
  assert.equal(Object.hasOwn(intent, 'artifact'), false);
  assert.equal(built.text.includes('person-a'), false);
  assert.equal(built.text.includes('person-b'), false);
  assert.equal(built.text.includes('actor-1'), false);
  assert.equal(built.text.includes('actor-2'), false);
  assert.equal(gap.title, 'Missing approval');

  const withoutSnapshot = buildImproveContext({
    ...loaded,
    confirmedIntent: { revisionRef: 'rev-legacy', request: 'legacy request', snapshot: null },
  }, { direction: 'market leaders' });
  const legacyIntent = withoutSnapshot.context.improve?.confirmedIntent;
  assert.deepEqual(legacyIntent, { revisionRef: 'rev-legacy', request: 'legacy request' });
  assert.equal(Object.hasOwn(legacyIntent ?? {}, 'outcome'), false);
  assert.equal(Object.hasOwn(legacyIntent ?? {}, 'decisions'), false);
  assert.deepEqual(JSON.parse(withoutSnapshot.text), withoutSnapshot.context);
  assert.deepEqual(improve.suggestionLines, [
    ' | dismiss me | should | dismissed',
    ' | ship me | must | implemented',
  ]);
});

void test('the context lists one line per stored suggestion, with the theme key when the id is an idea', async () => {
  installHost();
  const artifacts = await loadImproveArtifacts(MODULE);
  const improveArtifact: ImproveArtifact = {
    schemaVersion: SCHEMA,
    moduleName: MODULE,
    reports: [],
    suggestions: [
      {
        id: 'sug:idea:compras:stockOnReceive', reportIds: [], priority: 'must', title: 'Entrada',
        motivation: 'm', proposedChange: 'p', status: 'proposed', baseRevision: 'b',
      },
      {
        id: 'sug:idea:compras:openedBy', reportIds: [], priority: 'should', title: 'Quem',
        motivation: 'm', proposedChange: 'p', status: 'dismissed', baseRevision: 'b',
      },
      {
        id: 'sug-plain', reportIds: ['r'], priority: 'could', title: 'Sem chave',
        motivation: 'm', proposedChange: 'p', status: 'implemented', baseRevision: 'b',
      },
    ],
    history: [],
  };
  const built = buildImproveContext({ ...artifacts, improveArtifact }, { direction: 'closer' });
  assert.deepEqual(built.context.improve?.suggestionLines, [
    'stockOnReceive | Entrada | must | proposed',
    'openedBy | Quem | should | dismissed',
    ' | Sem chave | could | implemented',
  ]);
  assert.equal(built.context.improve?.suggestions[0].key, 'stockOnReceive');
  assert.equal(Object.hasOwn(built.context.improve?.suggestions[2] ?? {}, 'key'), false);
  assert.equal(built.text.includes('stockOnReceive | Entrada | must | proposed'), true);
  assert.equal(built.text.includes('openedBy | Quem | should | dismissed'), true);
});
