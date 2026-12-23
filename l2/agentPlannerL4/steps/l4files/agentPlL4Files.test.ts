/// <mls fileReference="_102035_/l2/agentPlannerL4/steps/l4files/agentPlL4Files.test.ts" enhancement="_blank"/>

/**
 * The conversation of `/l4files` run step by step: a small task tree applies the intents, and the two planners
 * are scripted here, writing the files each side writes. Nothing of 102020 or 102021 is imported.
 */

import assert from 'node:assert/strict';
import test from 'node:test';

import { createAgent } from '/_102035_/l2/agentPlannerL4/agentPlannerL4.js';
import { buildPlPlannedSteps, parsePlInvocation, plL4FilesRefusal } from '/_102035_/l2/agentPlannerL4/helpers/plCore.js';
import { setModuleRoot } from '/_102035_/l2/solution/fs.js';
import {
  readFrontendPlan,
  readTobeBackendPlan,
  readTobeFrontendPlan,
  writeTobeBackendPlan,
  writeTobeFrontendPlan,
} from '/_102035_/l2/solution/plan/files.js';
import { effectiveFrontend, markBackend, markFrontend } from '/_102035_/l2/solution/plan/marks.js';
import {
  planAnswerId,
  type FrontendPlanDraft,
  type PlanAnswer,
  type PlanDoubt,
  type PlanReply,
  type PlanStepArgs,
} from '/_102035_/l2/solution/plan/types.js';

const PROJECT = 109998;
const MODULE = 'townLibrary';
const POOL = `${MODULE}/pool`;

interface StorFile {
  project: number;
  level: number;
  folder: string;
  shortName: string;
  extension: string;
  status: string;
  content: string;
  getValueInfo: () => Promise<{ content: string }>;
  getContent: () => Promise<string>;
}

type Info = Pick<StorFile, 'project' | 'level' | 'folder' | 'shortName' | 'extension'>;

const keyOf = (info: Info): string => `${info.project}_${info.level}_${info.folder}/${info.shortName}${info.extension}`;

const files: Record<string, StorFile> = {};

function storFile(info: Info, content: string): StorFile {
  const file: StorFile = {
    ...info,
    status: 'changed',
    content,
    getValueInfo: async () => ({ content: file.content }),
    getContent: async () => file.content,
  };
  files[keyOf(info)] = file;
  return file;
}

(globalThis as unknown as { mls: unknown }).mls = {
  actualProject: PROJECT,
  events: { addEventListener() {}, removeEventListener() {}, dispatch() {}, fireFileAction() {} },
  stor: {
    files,
    getKeyToFile: keyOf,
    addOrUpdateFile: async (info: Info) => storFile(info, ''),
    localStor: {
      setContent: async (file: StorFile, value: { content: string }) => { file.content = value.content; },
      deleteFile: async (file: StorFile) => { delete files[keyOf(file)]; },
    },
  },
};

function put(path: string, value: unknown, level = 4): void {
  const slash = path.lastIndexOf('/');
  const name = path.slice(slash + 1);
  const dot = name.indexOf('.');
  storFile(
    { project: PROJECT, level, folder: path.slice(0, Math.max(slash, 0)), shortName: name.slice(0, dot), extension: name.slice(dot) },
    typeof value === 'string' ? value : JSON.stringify(value),
  );
}

const has = (path: string): boolean => Object.keys(files).includes(`${PROJECT}_4_${path}`);
const json = <T>(path: string): T => JSON.parse(files[`${PROJECT}_4_${path}`].content) as T;
const snapshot = (): string => JSON.stringify(Object.entries(files).map(([key, file]) => [key, file.content, file.status]));

/** The L4 the comparison between two rounds reads: a book is on a shelf. */
function putL4(): void {
  const defs = (path: string, value: unknown): void =>
    put(`${MODULE}/${path}.defs.ts`, `export const data = ${JSON.stringify(value, null, 2)} as const;\n`);
  const entity = (entityId: string, relationships: Record<string, unknown>): void => defs(`ontology/${entityId}`, {
    schemaVersion: '2026-09-17-ns5-ontology-v3.1', entityId, kind: 'entity', title: entityId,
    record: { fields: { id: { type: 'uuid', derived: true } } }, capabilities: { 'read.byId': 'Reads one.' }, relationships,
  });
  defs('access', { actors: [{ actorId: 'librarian' }, { actorId: 'reader' }], grants: [] });
  defs('rules', { schemaVersion: '2026-09-16-ns5-rules-v2', rules: {} });
  defs('workflows', { processes: [] });
  defs('integration', { inbound: [], outbound: [], plugins: [] });
  defs('journeys/index', { journeys: [] });
  defs('ontology/index', { schemaVersion: '2026-09-17-ns5-ontology-v3.1', entities: [{ entityId: 'Book' }, { entityId: 'Shelf' }] });
  entity('Book', { shelf: { relationshipId: 'bookShelf', to: 'Shelf', via: 'Book.shelfId', mode: 'fk', cardinality: 'N:1', title: 'Shelf' } });
  entity('Shelf', {});
}

function reset(planners = ['agentPlannerL2', 'agentPlannerL1']): void {
  for (const key of Object.keys(files)) delete files[key];
  setModuleRoot(MODULE, null);
  put(`${MODULE}/module.defs.ts`, '');
  putL4();
  put('config.json', { workspaceDependencies: ['102020', '102021'], projects: { '102020': {}, '102021': {} } }, 5);
  for (const name of planners) put(`${name}/${name}.ts`, '', 2);
}

/** A module of the previous way: the menu of the pool, none of the four files, its pipeline complete. */
function oldModule(): void {
  reset();
  put(`${POOL}/l2/web/menu.json`, {});
  put(`${MODULE}/pipeline/pipeline.json`, { flowId: 'agentNewSolution5', moduleName: MODULE, status: 'complete', steps: {} });
}

/** The status of an invocation that was refused, with nothing on disk touched. */
async function refused(command: string, expected: RegExp): Promise<void> {
  const before = snapshot();
  const { intents } = await begin(command);
  const status = intents[1] as mls.msg.AgentIntentAddStep & { step: mls.msg.AIResultStep };
  assert.match(String(status.step.result), expected);
  assert.equal(intents.length, 2);
  assert.equal(snapshot(), before);
}

type Draft = FrontendPlanDraft['pages'][number];

function page(pageId: string, actionIds: string[], change: Partial<Draft> = {}): Draft {
  return {
    pageId, label: pageId, description: 'A page.', icon: 'book', actors: ['librarian'], shows: [], help: [],
    does: actionIds.map(actionId => ({
      actionId, kind: 'do', act: actionId, actors: [], from: ['Book.create'], steps: [], informs: [], expects: 'Done.',
    })),
    ...change,
  };
}

const plan = (...pages: Draft[]): FrontendPlanDraft => ({ pages, withoutScreen: [] });
const FIRST = plan(page('books', ['add', 'fix']), page('loans', ['lend']));

const base = (answerId: string) => ({ answerId, kind: 'do' as const, basis: [], does: 'Does it.', refuses: [], reads: [], writes: [] });
const can = (answerId: string): PlanAnswer => ({ ...base(answerId), answer: 'can' });
const cannot = (answerId: string): PlanAnswer =>
  ({ ...base(answerId), answer: 'cannot', missing: { what: 'x', where: 'l4', nearest: 'Book', whyNot: 'No field.' } });
const canIf = (answerId: string, owner: 'screen' | 'backend'): PlanAnswer =>
  ({ ...base(answerId), answer: 'canIf', condition: { owner, text: 'Only one.' } });
const offered = (answerId: string): PlanAnswer =>
  ({ ...can(answerId), offers: [{ text: 'Search by title.', basis: ['ontology.Book'] }] });

/** What the frontend side does in a round. */
interface Screens {
  plan?: FrontendPlanDraft;
  changed?: string[];
  replies?: PlanReply[];
}

interface Script {
  /** By round; a round left out keeps the plan, changes nothing and replies to every open act. */
  l2?: Record<number, Screens>;
  /** The answer of an action in a round; `can` when left out. */
  l1?: (answerId: string, round: number) => PlanAnswer;
  /** Events the module publishes: answered by the backend, with no screen. */
  events?: PlanAnswer[];
  doubts?: Record<number, PlanDoubt[]>;
  /** Replaces what a side's step does. */
  run?: (side: 'l2' | 'l1', args: PlanStepArgs, step: mls.msg.AIAgentStep, engine: Engine) => Promise<boolean>;
}

interface Call {
  side: 'l2' | 'l1';
  planId: string;
  args: PlanStepArgs;
}

interface Engine {
  root: mls.msg.AIAgentStep;
  memory: Record<string, string>;
  calls: Call[];
  ran: string[];
  statuses: string[];
  failure: string;
  apply(intents: mls.msg.AgentIntent[]): void;
}

const all = (step: mls.msg.AIPayload): mls.msg.AIPayload[] => [step, ...(step.nextSteps ?? []).flatMap(all)];

function newEngine(): Engine {
  let nextId = 1;
  const root: mls.msg.AIAgentStep = {
    type: 'agent', stepId: 1, interaction: null, stepTitle: 'plan', status: 'in_progress', nextSteps: [],
    agentName: 'agentPlannerL4', prompt: '', rags: [],
    planning: { planId: 'root', dependsOn: [], executionMode: 'sequential', executionHost: 'client' },
  };
  const engine: Engine = {
    root, memory: {}, calls: [], ran: [], statuses: [], failure: '',
    apply(intents) {
      for (const intent of intents) {
        const steps = all(root);
        if (intent.type === 'add-step') {
          const parent = steps.find(step => step.stepId === intent.parentStepId)!;
          nextId += 1;
          const added = { ...intent.step, stepId: nextId } as mls.msg.AIPayload;
          assert.equal(steps.some(step => step.planning?.planId === added.planning?.planId), false, `planId twice: ${added.planning?.planId}`);
          parent.nextSteps = [...(parent.nextSteps ?? []), added];
        } else if (intent.type === 'update-status') {
          steps.find(step => step.stepId === intent.stepId)!.status = intent.status;
          engine.statuses.push(intent.traceMsg ?? '');
          if (intent.status === 'failed') engine.failure = intent.traceMsg ?? 'failed';
        } else {
          assert.fail(`unexpected intent ${intent.type}`);
        }
      }
    },
  };
  return engine;
}

const AGENT = { agentName: 'agentPlannerL4', agentDescription: '', visibility: 'public' as const };

async function begin(command: string): Promise<{ engine: Engine; context: mls.msg.ExecutionContext; intents: mls.msg.AgentIntent[] }> {
  const engine = newEngine();
  const context = {
    message: { orderAt: 'msg-1', threadId: 'thread-1', content: command },
    task: { PK: 'task-1', iaCompressed: { nextSteps: [engine.root], longMemory: engine.memory } },
    isTest: true,
  } as unknown as mls.msg.ExecutionContext;
  const intents = await createAgent().beforePromptImplicit!(AGENT, context, command);
  return { engine, context, intents };
}

async function screensSide(args: PlanStepArgs, script: Script): Promise<void> {
  const scripted = script.l2?.[args.round];
  const [ready, tobe] = await Promise.all([readFrontendPlan(MODULE), readTobeFrontendPlan(MODULE)]);
  const before: FrontendPlanDraft = args.round === 1
    ? FIRST
    : { ...effectiveFrontend(ready, tobe), pages: effectiveFrontend(ready, tobe).pages.map(({ contract: _contract, ...row }) => row) };
  const next = scripted?.plan ?? before;
  await writeTobeFrontendPlan(markFrontend(MODULE, 'web', next, ready));
  const open = args.file ? json<{ items: { answerId: string }[] }>(`${POOL}/${args.file}`).items : [];
  put(`${POOL}/l2/frontend20/round-${args.round}.json`, {
    round: args.round,
    changed: scripted?.changed ?? (args.round === 1 ? next.pages.flatMap(row => row.does.map(action => planAnswerId('web', row.pageId, action.actionId))) : []),
    replies: scripted?.replies ?? open.map(item => ({ answerId: item.answerId, reply: 'It is on the screen.' })),
    warnings: [],
  });
}

async function backendSide(args: PlanStepArgs, script: Script): Promise<void> {
  const [ready, tobe] = await Promise.all([readFrontendPlan(MODULE), readTobeFrontendPlan(MODULE)]);
  const answers = effectiveFrontend(ready, tobe).pages.flatMap(row => row.does.map(action => {
    const id = planAnswerId('web', row.pageId, action.actionId);
    return script.l1?.(id, args.round) ?? can(id);
  }));
  await writeTobeBackendPlan(markBackend(MODULE, { answers: [...answers, ...script.events ?? []], tables: [] }, null));
  put(`${POOL}/l1/answer20/round-${args.round}.json`, {
    round: args.round, answered: answers.map(answer => answer.answerId), doubts: script.doubts?.[args.round] ?? [], warnings: [],
  });
}

async function talk(script: Script = {}, command = `@@agentPlannerL4 ${MODULE} /l4files`): Promise<Engine> {
  const { engine, context, intents } = await begin(command);
  const message = intents.find((intent): intent is mls.msg.AgentIntentAddMessageAI => intent.type === 'add-message-ai')!;
  Object.assign(engine.memory, message.request.longTermMemory);
  engine.apply(intents.filter(intent => intent !== message));

  for (let turn = 0; turn < 60 && !engine.failure; turn += 1) {
    const steps = all(engine.root);
    const done = (planId: string): boolean => steps.some(step => step.planning?.planId === planId && step.status === 'completed');
    const step = steps.find((item): item is mls.msg.AIAgentStep => item !== engine.root && item.type === 'agent'
      && item.status !== 'completed' && item.status !== 'failed'
      && (item.status !== 'waiting_dependency' || item.planning!.dependsOn.every(done)));
    if (!step) break;
    const planId = step.planning!.planId;
    engine.ran.push(planId);
    if (step.agentName === 'agentPlannerL4') {
      engine.apply(await createAgent().beforePromptStep!(AGENT, context, engine.root, step, 1));
      continue;
    }
    const side = step.agentName === 'agentPlannerL2' ? 'l2' : 'l1';
    const args = JSON.parse(String(step.prompt)) as PlanStepArgs;
    engine.calls.push({ side, planId, args });
    if (!await script.run?.(side, args, step, engine)) {
      await (side === 'l2' ? screensSide(args, script) : backendSide(args, script));
    }
    step.status = 'completed';
  }
  return engine;
}

const sequence = (engine: Engine): string[] => engine.calls.map(call => call.planId);
const lastStatus = (engine: Engine): string => engine.statuses[engine.statuses.length - 1];

void test('a module of the previous way, without /l4files: the same steps, the same memory and no file touched', async () => {
  for (const [command, extra] of [[MODULE, {}], [`${MODULE} /fast`, { fastMode: 'true' }]] as const) {
    oldModule();
    const before = snapshot();
    const { intents } = await begin(`@@agentPlannerL4 ${command}`);
    const [message, ...steps] = intents as [mls.msg.AgentIntentAddMessageAI, ...mls.msg.AgentIntentAddStep[]];
    assert.deepEqual(message.request.longTermMemory, { taskName: 'plannerL4', flowName: 'agentPlannerL4', moduleName: MODULE, candidate: '', ...extra });
    assert.deepEqual(steps.map(intent => intent.step), buildPlPlannedSteps(MODULE));
    assert.equal(snapshot(), before);
  }
});

void test('a module of the previous way refuses /l4files', async () => {
  for (const option of ['/l4files', '/l4files /answers']) {
    oldModule();
    await refused(`@@agentPlannerL4 ${MODULE} ${option}`, /is still of the previous way/);
  }
});

void test('a new module takes the conversation with and without /l4files', async () => {
  for (const command of [MODULE, `${MODULE} /l4files`]) {
    reset();
    const before = snapshot();
    const { intents } = await begin(`@@agentPlannerL4 ${command}`);
    const [message, ...steps] = intents as [mls.msg.AgentIntentAddMessageAI, ...mls.msg.AgentIntentAddStep[]];
    assert.deepEqual(message.request.longTermMemory, { taskName: 'plannerL4', flowName: 'agentPlannerL4', moduleName: MODULE, candidate: '', l4Files: 'true' }, command);
    assert.deepEqual(steps.map(intent => intent.step.planning?.planId), ['l4files'], command);
    assert.equal(snapshot(), before);
    const engine = await talk({}, `@@agentPlannerL4 ${command}`);
    assert.equal(engine.failure, '', command);
    assert.deepEqual(sequence(engine), ['frontend20', 'answer20'], command);
  }
});

void test('pipeline.json refuses; the folder pipeline/ without it is a complete module; no content is read', async () => {
  const unreadable = (path: string): void => {
    put(path, 'x');
    const file = files[`${PROJECT}_4_${path}`];
    file.getContent = file.getValueInfo = async () => assert.fail(`${path} was read`);
  };
  reset();
  unreadable(`${MODULE}/pipeline/pipeline.json`);
  await refused(`@@agentPlannerL4 ${MODULE}`, /still has l4\/townLibrary\/pipeline\/pipeline\.json: the NS5 did not end well/);

  reset();
  unreadable(`${MODULE}/pipeline/changes/c1/change.json`);
  const engine = await talk({}, `@@agentPlannerL4 ${MODULE}`);
  assert.equal(engine.failure, '');
  assert.deepEqual(sequence(engine), ['frontend20', 'answer20']);
});

void test('a planner that is not in the project refuses the entry by name, with nothing touched', async () => {
  for (const [present, missing] of [['agentPlannerL1', /agentPlannerL2 not available/], ['agentPlannerL2', /agentPlannerL1 not available/]] as const) {
    reset([present]);
    put(`${MODULE}/tobe_backend.json`, 'old');
    put(`${POOL}/l1/answer20-draft.json`, 'old');
    await refused(`@@agentPlannerL4 ${MODULE}`, missing);
  }
});

void test('/l4files does not go with the other commands, and /answers goes only with it', async () => {
  for (const option of ['/adopt', '/apply', '/seal', '/implemented', '/languages en', '/candidate']) {
    const invocation = parsePlInvocation(`${MODULE} /l4files ${option}`);
    assert.equal(invocation.module, MODULE, option);
    assert.match(plL4FilesRefusal(invocation), /\/l4files does not go with/, option);
  }
  assert.equal(parsePlInvocation(`/l4files ${MODULE} /answers`).module, MODULE);
  assert.equal(plL4FilesRefusal(parsePlInvocation(`${MODULE} /l4files /answers /fast`)), '');
  assert.match(plL4FilesRefusal(parsePlInvocation(`${MODULE} /answers`)), /only with \/l4files/);

  reset();
  const before = snapshot();
  const { intents } = await begin(`@@agentPlannerL4 ${MODULE} /l4files /apply`);
  assert.match(String((intents[1] as mls.msg.AgentIntentAddStep & { step: mls.msg.AIResultStep }).step.result), /does not go with \/apply/);
  assert.equal(snapshot(), before);
});

void test('a conversation that closes on the first round: screens, answers, done', async () => {
  reset();
  // What is left of an earlier run: none of it may survive.
  put(`${MODULE}/tobe_frontend.json`, 'old');
  put(`${MODULE}/tobe_backend.json`, 'old');
  for (const path of ['l2/frontend20-draft.json', 'l1/answer20-draft.json', 'l2/frontend20/open-2.json', 'l1/answer20/round-3.json']) put(`${POOL}/${path}`, 'old');
  put(`${POOL}/l2/web/menu.json`, {});

  const engine = await talk();
  assert.equal(engine.failure, '');
  assert.deepEqual(engine.ran, ['l4files', 'frontend20', 'l4files-wait-1', 'answer20', 'l4files-wait-2']);
  assert.deepEqual(engine.calls.map(call => call.args), [
    { moduleName: MODULE, l4Files: true, round: 1 },
    { moduleName: MODULE, l4Files: true, round: 1 },
  ]);
  assert.match(lastStatus(engine), /done after round 1: nothing open/);
  assert.equal(all(engine.root).some(step => step.planning?.planId === 'l4files-done'), true);
  assert.equal((await readTobeFrontendPlan(MODULE))?.pages.length, 2);
  assert.equal((await readTobeBackendPlan(MODULE))?.answers.length, 3);
  for (const path of ['l2/frontend20-draft.json', 'l1/answer20-draft.json', 'l2/frontend20/open-2.json', 'l1/answer20/round-3.json']) {
    assert.equal(has(`${POOL}/${path}`), false, path);
  }
  assert.equal(has(`${POOL}/l2/web/menu.json`), true);
});

void test('three rounds: only screen acts go back, and what is left stays in tobe_backend', async () => {
  reset();
  const seen: unknown[] = [];
  const doubt: PlanDoubt = { answerId: 'web.books.fix', first: cannot('web.books.fix'), second: canIf('web.books.fix', 'backend') };
  const engine = await talk({
    l1: id => id === 'web.books.add' ? cannot(id) : id === 'web.books.fix' ? cannot(id) : id === 'web.loans.lend' ? canIf(id, 'screen') : can(id),
    events: [cannot('event.bookAdded')],
    doubts: { 1: [doubt] },
    run: async (side, args) => {
      if (args.file) seen.push(json(`${POOL}/${args.file}`));
      return false;
    },
  });
  assert.equal(engine.failure, '');
  assert.deepEqual(sequence(engine), ['frontend20', 'answer20', 'frontend20-2', 'answer20-2', 'frontend20-3', 'answer20-3']);
  assert.deepEqual(engine.calls.map(call => call.args.file), [
    undefined, undefined, 'l2/frontend20/open-2.json', 'l1/answer20/input-2.json', 'l2/frontend20/open-3.json', 'l1/answer20/input-3.json',
  ]);
  assert.deepEqual(seen[0], { round: 2, items: [cannot('web.books.add'), doubt, canIf('web.loans.lend', 'screen')], offers: [] });
  const reply = (answerId: string): PlanReply => ({ answerId, reply: 'It is on the screen.' });
  assert.deepEqual(seen[1], { round: 2, changed: [], replies: ['web.books.add', 'web.books.fix', 'web.loans.lend'].map(reply) });
  assert.match(lastStatus(engine), /after round 3: 3 act\(s\) still open/);
  assert.equal((await readTobeBackendPlan(MODULE))?.answers.some(row => row.answerId === 'event.bookAdded'), true);
});

void test('a cannot with no screen, or a condition of the backend, opens no round', async () => {
  reset();
  const engine = await talk({ l1: id => canIf(id, 'backend'), events: [cannot('event.bookAdded')] });
  assert.deepEqual(sequence(engine), ['frontend20', 'answer20']);
  assert.match(lastStatus(engine), /nothing open/);
});

void test('offers alone go back once, and when nothing changes the backend is not called again', async () => {
  reset();
  let asked: { items: unknown[]; offers: unknown[] } | undefined;
  const engine = await talk({
    l1: id => offered(id),
    run: async (side, args) => {
      if (side === 'l2' && args.file) asked = json(`${POOL}/${args.file}`);
      return false;
    },
  });
  assert.equal(engine.failure, '');
  assert.deepEqual(sequence(engine), ['frontend20', 'answer20', 'frontend20-2']);
  assert.deepEqual(asked?.items, []);
  assert.deepEqual(asked?.offers[0], { answerId: 'web.books.add', text: 'Search by title.', basis: ['ontology.Book'] });
  assert.equal(asked?.offers.length, 3);
  assert.equal(has(`${POOL}/l1/answer20/input-2.json`), false);
});

void test('offers that change an act are answered, and the offers of the second round open no other', async () => {
  reset();
  const next = plan(page('books', ['add', 'fix']), page('loans', ['lend']));
  next.pages[0].does[0].expects = 'Found by its title.';
  const engine = await talk({ l2: { 2: { plan: next, changed: ['web.books.add'] } }, l1: id => offered(id) });
  assert.equal(engine.failure, '');
  assert.deepEqual(sequence(engine), ['frontend20', 'answer20', 'frontend20-2', 'answer20-2']);
  assert.deepEqual(json<{ changed: string[] }>(`${POOL}/l1/answer20/input-2.json`).changed, ['web.books.add']);
});

void test('an act removed in an offers round still reaches the backend, which drops its answer', async () => {
  reset();
  const engine = await talk({ l2: { 2: { plan: plan(page('books', ['add']), page('loans', ['lend'])) } }, l1: id => offered(id) });
  assert.deepEqual(sequence(engine), ['frontend20', 'answer20', 'frontend20-2', 'answer20-2']);
  assert.equal((await readTobeBackendPlan(MODULE))?.answers.length, 2);
});

void test('label, icon, order, withoutScreen and a removed act are not changes; an act changed out of `changed` is an error', async () => {
  const stillOpen = (id: string, round: number): PlanAnswer => round === 1 && id === 'web.books.add' ? cannot(id) : can(id);
  reset();
  const cosmetic: FrontendPlanDraft = {
    pages: [page('loans', ['lend'], { label: 'Loans', icon: 'clock', description: 'Who has what.' }), page('books', ['add'])],
    withoutScreen: [{ from: 'Book.delete', why: 'Kept.' }],
  };
  const fine = await talk({ l2: { 2: { plan: cosmetic } }, l1: stillOpen });
  assert.equal(fine.failure, '');
  assert.deepEqual(sequence(fine), ['frontend20', 'answer20', 'frontend20-2', 'answer20-2']);

  reset();
  const silent = plan(page('books', ['add', 'fix']), page('loans', ['lend'], { actors: ['reader'] }));
  const wrong = await talk({ l2: { 2: { plan: silent } }, l1: stillOpen });
  assert.match(wrong.failure, /did not list in 'changed': web\.loans\.lend/);
  assert.deepEqual(sequence(wrong), ['frontend20', 'answer20', 'frontend20-2']);
});

void test('a change in what a page shows of a record the read one points to has to be in `changed`', async () => {
  const screen = (field: string): FrontendPlanDraft => {
    const first = page('books', ['add', 'fix']);
    first.does[0] = { ...first.does[0], kind: 'see', from: ['Book.read.byId'] };
    first.shows = [{ what: 'Where it is', entity: 'Shelf', fields: [field] }];
    return plan(first);
  };
  const talkOver = async (changed: string[]): Promise<Engine> => {
    reset();
    return talk({
      l2: { 1: { plan: screen('Shelf.id'), changed: [] }, 2: { plan: screen('Shelf.version'), changed } },
      l1: (id, round) => round === 1 && id === 'web.books.fix' ? cannot(id) : can(id),
    });
  };
  assert.match((await talkOver([])).failure, /did not list in 'changed': web\.books\.add/);
  const listed = await talkOver(['web.books.add']);
  assert.equal(listed.failure, '');
  assert.deepEqual(json<{ changed: string[] }>(`${POOL}/l1/answer20/input-2.json`).changed, ['web.books.add']);
});

void test('a finished step with a child still open does not end the round; the round file does', async () => {
  reset();
  const engine = await talk({
    run: async (side, args, step, task) => {
      if (side !== 'l2' || step.planning!.planId !== 'frontend20') return false;
      // A correction is scheduled and the step itself completes, as the planners do.
      task.apply([{
        type: 'add-step', messageId: '', threadId: '', taskId: '', parentStepId: 1,
        step: { ...step, stepId: 0, status: 'waiting_human_input', planning: { ...step.planning!, planId: 'frontend20-repair-1' } },
      }]);
      return true;
    },
  });
  assert.equal(engine.failure, '');
  assert.deepEqual(engine.ran, ['l4files', 'frontend20', 'l4files-wait-1', 'frontend20-repair-1', 'l4files-wait-2', 'answer20', 'l4files-wait-3']);
});

void test('everything finished and no round file: the task fails saying which side and round, also over an old file', async () => {
  reset();
  put(`${POOL}/l2/frontend20/round-1.json`, { round: 1, changed: [], replies: [], warnings: [] });
  const old = await talk({ run: async () => true });
  assert.match(old.failure, /agentPlannerL2 finished round 1 without l4\/townLibrary\/pool\/l2\/frontend20\/round-1\.json: it may not handle the l4Files step yet/);
  assert.deepEqual(sequence(old), ['frontend20']);

  reset();
  const backend = await talk({ run: async side => side === 'l1' });
  assert.match(backend.failure, /agentPlannerL1 finished round 1 without .*l1\/answer20\/round-1\.json/);

  reset();
  const other = await talk({
    run: async side => {
      if (side === 'l2') put(`${POOL}/l2/frontend20/round-1.json`, { round: 2, changed: [], replies: [], warnings: [] });
      return side === 'l2';
    },
  });
  assert.match(other.failure, /'round' must be 1/);
});

void test('/answers: only the first round of the backend, over the screens on disk', async () => {
  reset();
  await writeTobeFrontendPlan(markFrontend(MODULE, 'web', FIRST, null));
  put(`${MODULE}/tobe_backend.json`, 'old');
  put(`${POOL}/l1/answer20-draft.json`, 'old');
  put(`${POOL}/l1/answer20/input-2.json`, 'old');
  put(`${POOL}/l2/frontend20-draft.json`, 'kept');
  put(`${POOL}/l2/frontend20/round-1.json`, 'kept');
  const screens = files[`${PROJECT}_4_${MODULE}/tobe_frontend.json`].content;

  const engine = await talk({ l1: id => offered(cannot(id).answerId) }, `@@agentPlannerL4 ${MODULE} /l4files /answers`);
  assert.equal(engine.failure, '');
  assert.deepEqual(sequence(engine), ['answer20']);
  assert.equal(files[`${PROJECT}_4_${MODULE}/tobe_frontend.json`].content, screens);
  assert.equal(files[`${PROJECT}_4_${POOL}/l2/frontend20-draft.json`].content, 'kept');
  assert.equal(files[`${PROJECT}_4_${POOL}/l2/frontend20/round-1.json`].content, 'kept');
  assert.equal(has(`${POOL}/l1/answer20-draft.json`), false);
  assert.equal(has(`${POOL}/l1/answer20/input-2.json`), false);
  assert.equal((await readTobeBackendPlan(MODULE))?.answers.length, 3);
});

void test('entry: /answers needs tobe_frontend.json, and /l4files does not plan over ready screens; nothing is touched', async () => {
  reset();
  await refused(`@@agentPlannerL4 ${MODULE} /l4files /answers`, /\/answers needs l4\/townLibrary\/tobe_frontend\.json/);
  put(`${MODULE}/frontend.json`, {});
  put(`${MODULE}/tobe_frontend.json`, 'pending');
  await refused(`@@agentPlannerL4 ${MODULE} /l4files`, /has ready screens/);
});
