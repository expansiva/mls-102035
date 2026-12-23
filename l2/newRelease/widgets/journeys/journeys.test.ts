/// <mls fileReference="_102035_/l2/newRelease/widgets/journeys/journeys.test.ts" enhancement="_blank" />

import assert from 'node:assert/strict';
import test from 'node:test';
import { createRequire } from 'node:module';
import type { Ns5JourneyArtifact, Ns5JourneyIndexArtifact } from '../../../solution/types.js';

const documentStub = globalThis.document as Document & Record<string, unknown>;
documentStub.createTreeWalker = (() => ({ nextNode: () => null, currentNode: null })) as never;
documentStub.createElement = ((tag: string) => ({ tagName: tag.toUpperCase(), textContent: '' })) as never;
documentStub.createComment = (() => ({})) as never;
documentStub.head = { querySelector: () => null, appendChild: () => undefined } as never;
(globalThis as unknown as { window: typeof globalThis }).window = globalThis;
if (!globalThis.customElements) (globalThis as unknown as { customElements: unknown }).customElements = { define() {}, get() {} };
if (!globalThis.HTMLElement) (globalThis as unknown as { HTMLElement: unknown }).HTMLElement = class extends EventTarget {};

const require = createRequire(import.meta.url);
const loader = require('node:module') as { _load: (request: string, ...args: unknown[]) => any };
const previousLoad = loader._load;
loader._load = function (request, ...args) {
  if (request === 'lit/decorators.js') return { customElement: () => () => undefined,
    property: () => () => undefined, state: () => () => undefined, query: () => () => undefined };
  return previousLoad.call(this, request, ...args);
};
let widgetModule: Promise<typeof import('./journeys.ts')> | undefined;
function loadWidget() {
  widgetModule ??= import('./journeys.ts').finally(() => { loader._load = previousLoad; });
  return widgetModule;
}

function templateText(value: any): string {
  if (value?.strings) return value.strings.reduce((text: string, part: string, index: number) => text + part + templateText(value.values[index]), '');
  return Array.isArray(value) ? value.map(templateText).join('') : typeof value === 'string' ? value : '';
}

function proseTitleClick(value: any): (() => void) | undefined {
  if (Array.isArray(value)) return value.map(proseTitleClick).find(Boolean);
  if (!value?.strings) return undefined;
  if (value.strings.join('').includes('class="nr-journeys__prose-title"')) {
    return value.values.find((item: unknown) => typeof item === 'function');
  }
  return value.values.map(proseTitleClick).find(Boolean);
}

const explainJourney: Ns5JourneyArtifact = {
  schemaVersion: '2026-09-10-ns5-journey-v1', journeyId: 'aboutSample',
  business: {
    actorRef: 'reader', title: 'About the sample', goal: 'Read the module', entry: { mode: 'coldStart' },
    steps: [
      { stepId: 'purposeStep', kind: 'explain', entity: 'SampleRecord', title: 'Purpose heading', description: 'Purpose body stays visible.' },
      { stepId: 'limitsStep', kind: 'explain', entity: 'SampleRecord', title: 'Limits heading', description: 'Limits body stays visible.' },
    ],
    outcome: { statement: 'The reader understands the sample.', evidence: ['Nothing was written.'] },
  },
  businessHash: 'sha256:test',
};

const mixedJourney: Ns5JourneyArtifact = {
  schemaVersion: '2026-09-10-ns5-journey-v1', journeyId: 'placeSample',
  business: {
    actorRef: 'reader', title: 'Place a sample', goal: 'Create one record', entry: { mode: 'coldStart' },
    steps: [
      { stepId: 'findStep', kind: 'locate', entity: 'SampleRecord', title: 'Find the record', description: 'Hidden until the card opens.' },
      { stepId: 'saveStep', kind: 'act', entity: 'SampleRecord', title: 'Save the record', description: 'Also hidden until the card opens.', effect: 'create' },
    ],
    outcome: { statement: 'The record exists.', evidence: ['A record was created.'] },
  },
  businessHash: 'sha256:test',
};

const index: Ns5JourneyIndexArtifact = {
  schemaVersion: '2026-09-10-ns5-journey-v1', moduleName: 'sample', systemDecisions: [],
  journeys: [
    { journeyId: 'aboutSample', actorRef: 'reader', title: 'About the sample' },
    { journeyId: 'placeSample', actorRef: 'reader', title: 'Place a sample' },
  ],
};

test('an explain-only journey shows each step text without a click, and other journeys keep the timeline', async () => {
  const { NewReleaseJourneys102035 } = await loadWidget();
  const view = new NewReleaseJourneys102035() as NewReleaseJourneys102035 & {
    opened: boolean;
    selectedJourneyId: string;
  };
  view.data = {
    artifacts: {
      journeys: [explainJourney, mixedJourney].map(value => ({
        path: `journeys/${value.journeyId}.defs.ts`, source: 'asis' as const, value,
      })),
      journeyIndex: { path: 'journeys/index.defs.ts', source: 'asis', value: index },
      entities: [],
      access: { path: 'access/access.defs.ts', source: 'asis', value: null },
    },
    diffs: [],
    validation: { issues: [] },
  } as never;
  view.t = key => key;

  view.selectedJourneyId = 'aboutSample';
  view.opened = true;
  const prose = templateText(view.render());
  assert.match(prose, /Purpose heading/);
  assert.match(prose, /Purpose body stays visible\./);
  assert.match(prose, /Limits heading/);
  assert.match(prose, /Limits body stays visible\./);
  assert.doesNotMatch(prose, /nr-journeys__timeline/);
  assert.doesNotMatch(prose, /purposeStep|limitsStep|SampleRecord|journeys\.kind\.explain/);

  view.version = 'release:test';
  const openPurpose = proseTitleClick(view.render());
  assert.match(prose, /<button class="nr-journeys__prose-title" type="button"/);
  assert.equal(typeof openPurpose, 'function');
  openPurpose!();
  assert.match(templateText(view.render()), /<h2>Purpose heading<\/h2>/);

  view.selectedJourneyId = 'placeSample';
  (view as typeof view & { selectedStepId: string }).selectedStepId = '';
  const timeline = templateText(view.render());
  assert.match(timeline, /nr-journeys__timeline/);

  const editing = view as typeof view & { mode: string; journeyDraft: Ns5JourneyArtifact; selectedStepId: string };
  editing.mode = 'edit';
  editing.journeyDraft = {
    ...mixedJourney,
    business: {
      ...mixedJourney.business,
      steps: mixedJourney.business.steps.map(step => step.stepId === 'saveStep' ? { ...step, effect: 'delete' } : step),
    },
  };
  editing.selectedStepId = 'saveStep';
  const editor = templateText(view.render());
  assert.match(editor, /value="delete"/);
  assert.match(editor, /journeys\.effect\.delete/);
  assert.match(timeline, /Find the record/);
  assert.match(timeline, /Save the record/);
  assert.doesNotMatch(timeline, /Hidden until the card opens\.|Also hidden until the card opens\./);
  assert.doesNotMatch(timeline, /nr-journeys__prose/);
});
