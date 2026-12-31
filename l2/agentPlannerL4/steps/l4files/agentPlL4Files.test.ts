/// <mls fileReference="_102035_/l2/agentPlannerL4/steps/l4files/agentPlL4Files.test.ts" enhancement="_blank"/>

/**
 * The conversation of `/l4files` run step by step: a small task tree applies the intents, and the two planners
 * are scripted here, writing in `pool/` what each side delivers. Nothing of 102020 or 102021 is imported.
 */

import assert from 'node:assert/strict';
import test from 'node:test';

import { createAgent } from '/_102035_/l2/agentPlannerL4/agentPlannerL4.js';
import { buildPlPlannedSteps, listPlArtifacts, parsePlInvocation, plL4FilesRefusal } from '/_102035_/l2/agentPlannerL4/helpers/plCore.js';
import { logRegisters } from '/_102035_/l2/agentPlannerL4/steps/l4files/finish.js';
import { closePlConversation } from '/_102035_/l2/agentPlannerL4/steps/l4files/finish.js';
import { addLogLines, closeLog, openLog } from '/_102035_/l2/solution/log/store.js';
import type { ModuleLog } from '/_102035_/l2/solution/log/types.js';
import { markL4Result, prepareL4Change, sealL4Revision } from '/_102035_/l2/solution/candidate/moduleRevision.js';
import { applyL4Revision } from '/_102035_/l2/solution/candidate/moduleApply.js';
import { plApplyText } from '/_102035_/l2/agentPlannerL4/helpers/plApply.js';
import { plImplementedText, type PlImplementedDependencies } from '/_102035_/l2/agentPlannerL4/helpers/plImplemented.js';
import { readClose } from '/_102035_/l2/solution/candidate/closePendencies.js';
import type { ReleaseArchiveFile } from '/_102035_/l2/solution/candidate/releaseArchive.js';
import { effortMatchesCurrent } from '/_102035_/l2/solution/candidate/effortFreshness.js';
import { MODULE_LOG_SCHEMA_VERSION, type ModuleLog, type ModuleLogLayer, type ModuleLogLine } from '/_102035_/l2/solution/log/types.js';
import { validateChangeEffort } from '/_102035_/l2/solution/gates/changeEffort/gate.js';
import type { ChangeEffortFile } from '/_102035_/l2/solution/poolPlan.js';
import { implementationReadiness } from '/_102035_/l2/solution/candidate/implementationReadiness.js';
import { displayPath, moduleFolder, setModuleRoot } from '/_102035_/l2/solution/fs.js';
import { effortTestFile, effortWhy, readEffortTest, readEffortVersion, writeEffortList } from '/_102035_/l2/solution/plan/effortList.js';
import { finishTobePlan, readPlanScreens } from '/_102035_/l2/solution/plan/files.js';
import {
  BACKEND_PLAN_SCHEMA_VERSION,
  FRONTEND_PLAN_SCHEMA_VERSION,
  TOBE_PLAN_SCHEMA_VERSION,
  PLAN_MENU_ITEM,
  planAnswerId,
  planContractPath,
  planPageItem,
  type BackendPlanFile,
  type FrontendPlanDraft,
  type FrontendPlanFile,
  type PlanAnswer,
  type PlanDoubt,
  type PlanUnanswered,
  type PlanFrontendRound,
  type PlanNote,
  type PlanRemoved,
  type PlanReply,
  type PlanStepArgs,
  type PlanEffortItem,
  type PlanEffortList,
  type PlanTask,
  type PlanTobeFile,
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

const poolFiles = (): string[] => Object.keys(files).filter(key => key.startsWith(`${PROJECT}_4_${POOL}/`));
const has = (path: string): boolean => Object.keys(files).includes(`${PROJECT}_4_${path}`);
const json = <T>(path: string): T => JSON.parse(files[`${PROJECT}_4_${path}`].content) as T;
const snapshot = (): string => JSON.stringify(Object.entries(files).map(([key, file]) => [key, file.content, file.status]));

const defs = (path: string, value: unknown): void =>
  put(`${MODULE}/${path}.defs.ts`, `export const data = ${JSON.stringify(value, null, 2)} as const;\n`);

const journey = (journeyId: string, steps: [string, string, string][], more: Record<string, unknown> = {}): void =>
  defs(`journeys/${journeyId}`, {
    journeyId, ...more,
    business: { actorRef: 'librarian', steps: steps.map(([stepId, effect, entity]) => ({ stepId, kind: 'act', effect, entity, title: stepId })) },
  });

const events = (ids: string[]): void => defs('integration', { inbound: [], outbound: ids.map(id => ({ id })), plugins: [] });

/** The L4 the conversation reads: a book is on a shelf, and the librarian keeps both. */
function putL4(): void {
  const entity = (entityId: string, capabilities: string[], relationships: Record<string, unknown>): void => defs(`ontology/${entityId}`, {
    schemaVersion: '2026-09-17-ns5-ontology-v3.1', entityId, kind: 'entity', title: entityId,
    record: { fields: { id: { type: 'uuid', derived: true }, name: { type: 'string' } } },
    capabilities: Object.fromEntries(capabilities.map(capability => [capability, 'Does it.'])), relationships,
  });
  defs('access', {
    actors: [{ actorId: 'librarian' }, { actorId: 'reader' }],
    grants: [{ grantId: 'keep', actorRef: 'librarian', entityRefs: ['Book', 'Shelf'], dataScope: { mode: 'organization' }, disclosure: { mode: 'fullRecord' } }],
  });
  defs('rules', { schemaVersion: '2026-09-16-ns5-rules-v2', rules: {} });
  defs('workflows', { processes: [] });
  events([]);
  defs('journeys/index', { journeys: [{ journeyId: 'lending' }] });
  journey('lending', [['addBook', 'create', 'Book'], ['fixBook', 'update', 'Book'], ['lendBook', 'update', 'Book']]);
  defs('ontology/index', { schemaVersion: '2026-09-17-ns5-ontology-v3.1', entities: [{ entityId: 'Book' }, { entityId: 'Shelf' }] });
  entity('Book', ['read.byId', 'create', 'update'], { shelf: { relationshipId: 'bookShelf', to: 'Shelf', via: 'Book.shelfId', mode: 'fk', cardinality: 'N:1', title: 'Shelf' } });
  entity('Shelf', ['read.byId', 'create'], {});
}

function reset(planners = ['agentPlannerL2', 'agentPlannerL1']): void {
  for (const key of Object.keys(files)) delete files[key];
  setModuleRoot(MODULE, null);
  put(`${MODULE}/module.defs.ts`, '');
  putL4();
  put('config.json', { workspaceDependencies: ['102020', '102021'], projects: { '102020': {}, '102021': {} } }, 5);
  for (const name of planners) put(`${name}/${name}.ts`, '', 2);
  for (const name of ['agentEffortL2', 'agentEffortL1']) put(`${name}/${name}.ts`, '', 2);
  put('project.json', { masters: { frontend: { masterProject: 102020 }, backend: { masterProject: 102021 } } }, 5);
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
type Action = Draft['does'][number];

const ACTIONS: Record<string, [string, string]> = {
  add: ['Book.create', 'lending.addBook'],
  fix: ['Book.update', 'lending.fixBook'],
  lend: ['Book.update', 'lending.lendBook'],
  addShelf: ['Shelf.create', 'settingsLibrarian.addShelf'],
};

function action(actionId: string, change: Record<string, unknown> = {}): Action {
  const [from, step] = ACTIONS[actionId];
  return { actionId, kind: 'do', from: [from], steps: [step], informs: [], order: [], detail: '', ...change } as Action;
}

function page(pageId: string, actionIds: string[], change: Record<string, unknown> = {}): Draft {
  return {
    pageId, label: pageId, icon: 'book', actors: ['librarian'], explain: { short: 'A page.', more: 'Use it.' }, shows: [],
    does: actionIds.map(actionId => action(actionId)), ...change,
  } as Draft;
}

// The fixture has one capability no action of the default screens uses: said here, or every run has its line.
const plan = (...pages: Draft[]): FrontendPlanDraft => ({ pages, withoutScreen: [{ from: 'Shelf.create', why: 'Kept elsewhere.' }] });
const FIRST = plan(page('books', ['add', 'fix']), page('loans', ['lend']));

// The two operations of the shelves screen cite its rule: a changed rule reaches by the place, not by the entity.
const base = (answerId: string) => ({ answerId, kind: 'do' as const, basis: answerId.startsWith('web.shelves.') ? ['rules.shelfRule'] : [], does: 'Does it.', reads: [], writes: ['Book'] });
const can = (answerId: string): PlanAnswer => ({ ...base(answerId), answer: 'can' });
const cannot = (answerId: string): PlanAnswer =>
  ({ ...base(answerId), answer: 'cannot', missing: { what: `no field for ${answerId}`, where: 'l4', nearest: 'Book', whyNot: 'No field.' } });
const canIf = (answerId: string): PlanAnswer =>
  ({ ...base(answerId), answer: 'canIf', condition: { owner: 'screen', text: 'Only one.' } });
const offered = (answerId: string): PlanAnswer =>
  ({ ...can(answerId), offers: [{ text: 'Search by title.', basis: ['ontology.Book.name'] }] });
const note = (subject: string, item?: string): PlanNote => ({
  subject, l4Names: [], l4Says: 'Nothing.', decided: 'Left out.', ifWrong: 'Nothing.', l4ShouldSay: 'It.', importance: 'could',
  ...(item ? { item } : {}),
});

/** What the frontend side does in a round. */
interface Screens {
  plan?: FrontendPlanDraft;
  changed?: string[];
  replies?: PlanReply[];
  removed?: PlanRemoved[];
}

type Side = 'l2' | 'l1';
/** `skip`: the step ends with no round file. `fail`: the step fails. */
type Outcome = boolean | 'skip' | 'fail';

interface Script {
  /** By round; a round left out keeps the plan, changes nothing and replies to every open act. */
  l2?: Record<number, Screens>;
  /** The answer of an action in a round; `can` when left out, none at all when null. */
  l1?: (answerId: string, round: number) => PlanAnswer | null;
  /** What the backend says of an action with no answer; `noAnswer` when left out. */
  why?: Pick<PlanUnanswered, 'cause' | 'codes'>;
  /** Events the module publishes: answered by the backend, with no screen. */
  events?: string[];
  doubts?: Record<number, PlanDoubt[]>;
  screenNotes?: PlanNote[];
  /** What the backend says it took out, with the reason. */
  gone?: PlanRemoved[];
  /** Replaces what a side's step does. */
  run?: (side: Side, args: PlanStepArgs, step: mls.msg.AIAgentStep, engine: Engine) => Promise<Outcome>;
  /** `fail`: the effort step fails. `skip`: it ends with no `effortList.json`. Left out: the list of s1.3. */
  effort?: (side: Side) => Promise<Outcome | void> | Outcome | void;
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
  /** What each side was handed in `file`: the pool does not survive a good conversation. */
  asked: Record<string, unknown>;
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
    root, memory: {}, calls: [], asked: {}, ran: [], statuses: [], failure: '',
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

/** The `pool/` of the root in use: the module, or the version under review. */
const rootPool = (): string => `${moduleFolder(MODULE)}/pool`;

function screensSide(args: PlanStepArgs, script: Script): void {
  const scripted = script.l2?.[args.round];
  const ready = (): FrontendPlanDraft => json<FrontendPlanFile>(`${args.candidate}/frontend_web.json`);
  const before = args.round > 1 ? json<PlanFrontendRound>(`${rootPool()}/l2/frontend20/round-${args.round - 1}.json`).plan
    : args.candidate ? ready() : FIRST;
  const next = scripted?.plan ?? before;
  const open = args.file && !(args.candidate && args.round === 1) ? json<{ items?: { answerId: string }[] }>(`${rootPool()}/${args.file}`).items ?? [] : [];
  put(`${rootPool()}/l2/frontend20/round-${args.round}.json`, {
    round: args.round,
    changed: scripted?.changed ?? (args.round === 1 && !args.candidate ? next.pages.flatMap(row => row.does.map(each => planAnswerId('web', row.pageId, each.actionId))) : []),
    replies: scripted?.replies ?? open.map(item => ({ answerId: item.answerId, reply: 'It is on the screen.' })),
    removed: scripted?.removed ?? [],
    warnings: [],
    plan: { frontend: 'web', pages: next.pages, withoutScreen: next.withoutScreen },
    notes: script.screenNotes ?? [],
  });
}

async function backendSide(args: PlanStepArgs, script: Script): Promise<void> {
  const screens = await readPlanScreens(MODULE, args.round);
  const ids = [
    ...screens.pages.flatMap(row => row.does.map(each => planAnswerId('web', row.pageId, each.actionId))),
    ...(script.events ?? []).map(id => `event.${id}`),
  ];
  const answers = ids.map(id => script.l1 ? script.l1(id, args.round) : can(id)).filter((answer): answer is PlanAnswer => !!answer);
  const answered = answers.map(answer => answer.answerId);
  put(`${rootPool()}/l1/answer20/round-${args.round}.json`, {
    round: args.round, removed: script.gone ?? [], answered, doubts: script.doubts?.[args.round] ?? [], warnings: [], answers, tables: [{ entity: 'Book' }],
    unanswered: ids.filter(id => !answered.includes(id)).map(answerId => ({ answerId, ...(script.why ?? { cause: 'noAnswer' }), reason: 'The model gave no answer.' })),
  });
}

/** The list s1.3 describes, written by the test. Nothing of it is in the agent. */
async function effortSide(side: Side): Promise<void> {
  const version = await readEffortVersion(MODULE);
  const test = await readEffortTest(MODULE);
  const why = effortWhy(version.changes);
  const tasks = version.tobeFrontend?.tasks ?? [];
  const pages = (version.frontend?.pages ?? []).map(page => planPageItem(page.pageId));
  const list: PlanEffortList = side === 'l1'
    ? {
      side,
      all: !test,
      items: test
        ? test.l1.map(item => ({ item: item.startsWith('page:') ? item : planPageItem(item), do: 'change' as const, why }))
        : [{ item: 'server', do: 'change' as const, why }],
      ...(test ? { testFile: { path: displayPath(effortTestFile(MODULE)), left: pages.filter(item => !test.l1.includes(item) && !test.l1.includes(item.slice('page:'.length))) } } : {}),
    }
    : test
      ? {
        side,
        all: false,
        items: test.l2.map(item => ({ item, do: 'change' as const, why })),
        testFile: { path: displayPath(effortTestFile(MODULE)), left: pages.filter(item => !test.l2.includes(item) && !test.l2.includes(item.slice('page:'.length))) },
      }
      : { side, all: true, items: l2Items(pages, tasks, why) };
  await writeEffortList(MODULE, list);
}

function l2Items(pages: string[], tasks: PlanTask[], why: string): PlanEffortItem[] {
  const items: PlanEffortItem[] = pages.map(item => {
    const task = tasks.find(row => row.item === item);
    return { item, do: task?.do ?? 'change', why: task?.why || why };
  });
  for (const task of tasks) {
    if (items.some(row => row.item === task.item)) continue;
    if (task.do === 'remove' || task.item === PLAN_MENU_ITEM || task.item.startsWith('register:')) {
      items.push({ item: task.item, do: task.do, why: task.why });
    }
  }
  return items;
}

async function talk(script: Script = {}, command = `@@agentPlannerL4 ${MODULE} /l4files`): Promise<Engine> {
  if (script.events) events(script.events);
  const { engine, context, intents } = await begin(command);
  const message = intents.find((intent): intent is mls.msg.AgentIntentAddMessageAI => intent.type === 'add-message-ai')!;
  Object.assign(engine.memory, message.request.longTermMemory);
  engine.apply(intents.filter(intent => intent !== message));

  for (let turn = 0; turn < 60 && !engine.failure; turn += 1) {
    const steps = all(engine.root);
    const over = (planId: string): boolean => steps.some(step => step.planning?.planId === planId && step.status === 'completed');
    const step = steps.find((item): item is mls.msg.AIAgentStep => item !== engine.root && item.type === 'agent'
      && item.status !== 'completed' && item.status !== 'failed'
      && (item.status !== 'waiting_dependency' || item.planning!.dependsOn.every(over)));
    if (!step) break;
    const planId = step.planning!.planId;
    engine.ran.push(planId);
    if (step.agentName === 'agentPlannerL4') {
      engine.apply(await createAgent().beforePromptStep!(AGENT, context, engine.root, step, 1));
      continue;
    }
    if (step.agentName === 'agentEffortL2' || step.agentName === 'agentEffortL1') {
      const side = step.agentName === 'agentEffortL2' ? 'l2' : 'l1';
      const args = JSON.parse(String(step.prompt)) as PlanStepArgs;
      engine.calls.push({ side, planId, args });
      const outcome = await script.effort?.(side);
      if (outcome !== 'fail' && outcome !== 'skip') await effortSide(side);
      step.status = outcome === 'fail' ? 'failed' : 'completed';
      if (outcome === 'fail') engine.failure = `task failed: step ${planId}`;
      continue;
    }
    const side = step.agentName === 'agentPlannerL2' ? 'l2' : 'l1';
    const args = JSON.parse(String(step.prompt)) as PlanStepArgs;
    engine.calls.push({ side, planId, args });
    if (args.file) engine.asked[args.file] = json(`${rootPool()}/${args.file}`);
    const outcome = await script.run?.(side, args, step, engine);
    if (!outcome) {
      if (side === 'l2') screensSide(args, script);
      else await backendSide(args, script);
    }
    step.status = outcome === 'fail' ? 'failed' : 'completed';
    // The task server fails the task with the step: the wait is never released and nothing else runs.
    if (outcome === 'fail') engine.failure = `task failed: step ${planId}`;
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
  oldModule();
  await refused(`@@agentPlannerL4 ${MODULE} /l4files`, /is still of the previous way/);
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

void test('/l4files does not go with the other commands, and /answers no longer exists', async () => {
  for (const option of ['/adopt', '/apply', '/seal', '/implemented', '/languages en']) {
    const invocation = parsePlInvocation(`${MODULE} /l4files ${option}`);
    assert.equal(invocation.module, MODULE, option);
    assert.match(plL4FilesRefusal(invocation), /\/l4files does not go with/, option);
  }
  for (const command of [`${MODULE} /answers`, `${MODULE} /l4files /answers`, `/l4files ${MODULE} /answers /fast`]) {
    reset();
    await refused(`@@agentPlannerL4 ${command}`, /The \/answers option no longer exists: run @@agentPlannerL4 townLibrary \/l4files\./);
  }
  oldModule();
  await refused(`@@agentPlannerL4 ${MODULE} /answers`, /no longer exists/);
});

const NAMES = ['frontend_web', 'backend', 'tobe_frontend_web', 'tobe_backend'] as const;
/** The four plan files, byte for byte; null when one is not there. */
const four = (): (string | null)[] => NAMES.map(name => files[`${PROJECT}_4_${MODULE}/${name}.json`]?.content ?? null);
const frontendDef = (): FrontendPlanFile => json(`${MODULE}/frontend_web.json`);
const backendDef = (): BackendPlanFile => json(`${MODULE}/backend.json`);
const screenTasks = (): PlanTobeFile => json(`${MODULE}/tobe_frontend_web.json`);
const serverTasks = (): PlanTobeFile => json(`${MODULE}/tobe_backend.json`);
const operationIds = (): string[] => backendDef().operations.map(row => row.operationId);
const items = (file: PlanTobeFile): string[] => file.tasks.map(task => `${task.do} ${task.item}`);
const failures = (file: PlanTobeFile): Record<string, string> =>
  Object.fromEntries(file.tasks.flatMap(task => task.failed ? [[task.item, task.failed]] : []));

/** Everything but `pool/`, so that a write outside it shows. */
const outsidePool = (): string => JSON.stringify(Object.entries(files)
  .filter(([key]) => !key.startsWith(`${PROJECT}_4_${POOL}/`) && key !== `${PROJECT}_4_${MODULE}/log.json`).map(([key, file]) => [key, file.content, file.status]).sort());

const logOf = (): ModuleLog => json<ModuleLog>(`${MODULE}/log.json`);
const logged = (): [string, string, string, string | undefined][] =>
  logOf().lines.map(line => [line.item, line.type, line.todo, line.command]);

const ALL = ['web.books.add', 'web.books.fix', 'web.loans.lend'];

/** Three rounds: every action stays `cannot`. */
const LONG: Script = { l1: id => cannot(id) };
const LONG_SEQUENCE = ['frontend20', 'answer20', 'frontend20-2', 'answer20-2', 'frontend20-3', 'answer20-3'];

void test('a conversation that closes on the first round writes the four files in the new form', async () => {
  reset();
  // What is left of an earlier conversation: none of it may survive.
  for (const path of ['l2/frontend20-draft.json', 'l1/answer20-draft.json', 'l2/frontend20/open-2.json', 'l1/answer20/round-3.json']) put(`${POOL}/${path}`, 'old');
  put(`${POOL}/l2/web/old.json`, {});

  const engine = await talk();
  assert.equal(engine.failure, '');
  assert.deepEqual(engine.ran, ['l4files', 'frontend20', 'l4files-wait-1', 'answer20', 'l4files-wait-2']);
  assert.deepEqual(engine.calls.map(call => call.args), [
    { moduleName: MODULE, l4Files: true, round: 1 },
    { moduleName: MODULE, l4Files: true, round: 1 },
  ]);
  assert.match(lastStatus(engine), /done after round 1: 6 task\(s\) to do; no failure\.$/);
  assert.equal(all(engine.root).some(step => step.planning?.planId === 'l4files-done'), true);
  assert.equal(frontendDef().schemaVersion, FRONTEND_PLAN_SCHEMA_VERSION);
  assert.deepEqual(frontendDef().pages.map(row => row.contract), ['books', 'loans'].map(id => planContractPath(MODULE, 'web', id)));
  assert.equal(backendDef().schemaVersion, BACKEND_PLAN_SCHEMA_VERSION);
  assert.deepEqual(backendDef().operations[0], {
    operationId: 'web.books.add', kind: 'do', basis: [], does: 'Does it.', reads: [], writes: ['Book'],
  });
  assert.deepEqual(backendDef().tables, [{ entity: 'Book' }]);
  assert.deepEqual(screenTasks(), {
    schemaVersion: TOBE_PLAN_SCHEMA_VERSION, moduleName: MODULE, notes: [],
    tasks: ['books', 'loans'].map((id): PlanTask => ({ item: `page:${id}`, do: 'create', why: 'new in the plan' })),
  });
  assert.deepEqual(items(serverTasks()), [...ALL.map(id => `create operation:${id}`), 'create table:Book']);
  assert.deepEqual(poolFiles(), []);
});

void test('during the rounds nothing leaves pool/: with no file and with the four of an earlier conversation', async () => {
  for (const earlier of [false, true]) {
    reset();
    if (earlier) assert.equal((await talk()).failure, '');
    const before = outsidePool();
    let seen = 0;
    const engine = await talk({
      ...LONG,
      run: async () => {
        assert.equal(outsidePool(), before);
        seen += 1;
        return false;
      },
    });
    assert.equal(engine.failure, '');
    assert.equal(seen, 6);
    assert.notEqual(outsidePool(), before);
  }
});

void test('a failure in the first round leaves the four files byte for byte as they were, pool/ stays and the log says why', async () => {
  for (const earlier of [false, true]) {
    for (const [at, planId] of LONG_SEQUENCE.slice(0, 2).entries()) {
      for (const outcome of ['skip', 'fail'] as const) {
        reset();
        if (earlier) assert.equal((await talk()).failure, '');
        const before = four();
        const where = `${planId} ${outcome} earlier=${earlier}`;
        const engine = await talk({ ...LONG, run: async (_side, _args, step) => step.planning!.planId === planId ? outcome : false });
        assert.equal(sequence(engine).length, at + 1, where);
        assert.deepEqual(four(), before, where);
        if (outcome === 'skip') {
          assert.match(engine.failure, /finished round \d without/, where);
          assert.deepEqual(logged(), [['module', 'error', 'again', undefined]], where);
          assert.deepEqual(logOf().running, [], where);
        } else {
          assert.equal(engine.failure, `task failed: step ${planId}`, where);
          assert.deepEqual(logged(), [], where);
          assert.equal(logOf().running.length, 1, where);
        }
      }
    }
  }
});

void test('a later round that does not come stops the task and leaves the four plan files as they were', async () => {
  for (const planId of LONG_SEQUENCE.slice(2)) {
    for (const outcome of ['skip', 'fail'] as const) {
      reset();
      const where = `${planId} ${outcome}`;
      const before = four();
      const engine = await talk({ ...LONG, run: async (_side, _args, step) => step.planning!.planId === planId ? outcome : false });
      assert.deepEqual(four(), before, where);
      assert.equal(engine.statuses.some(status => status.startsWith('l4files done')), false, where);
      if (outcome === 'skip') assert.match(engine.failure, /finished round \d without/, where);
      else assert.equal(engine.failure, `task failed: step ${planId}`, where);
    }
  }
});
void test('a screen that does not pass the check is left out, or the one of before stays, with a line for it', async () => {
  const wrong: Script = { l2: { 1: { plan: plan(page('books', ['add'], { actors: ['nobody'] }), page('loans', ['lend'])) } } };
  for (const earlier of [false, true]) {
    reset();
    if (earlier) assert.equal((await talk()).failure, '');
    const engine = await talk(wrong);
    assert.equal(engine.failure, '', `earlier=${earlier}`);
    assert.deepEqual(frontendDef().pages.map(row => row.pageId), earlier ? ['books', 'loans'] : ['loans']);
    const lines = logOf().lines.filter(line => line.item === 'page:books');
    assert.deepEqual(lines.map(line => [line.type, line.command]), [['error', undefined]]);
    assert.match(lines[0].why, /L4PLAN_UNKNOWN_ACTOR pages\[books\]/);
    assert.equal(screenTasks().tasks.some(task => task.do === 'remove'), false);
  }
});

void test('an answer that does not pass the check is left out: the action is a task with a failure and one line', async () => {
  reset();
  const engine = await talk({ l1: id => id === 'web.books.fix' ? { ...can(id), basis: ['rules.none'] } : can(id) });
  assert.equal(engine.failure, '');
  assert.deepEqual(operationIds(), ['web.books.add', 'web.loans.lend']);
  assert.match(failures(serverTasks())['operation:web.books.fix'], /L4PLAN_UNKNOWN_BASIS/);
  assert.deepEqual(logged(), [['operation:web.books.fix', 'error', 'again', undefined]]);
});

void test('a module closed with a journey on data it does not have is planned to the end, with the lines', async () => {
  reset();
  journey('lending', [['addBook', 'create', 'Book'], ['fixBook', 'update', 'Book'], ['lendBook', 'update', 'Book'], ['haunt', 'create', 'Ghost']]);
  const ghost = page('ghosts', ['add'], { does: [action('add', { from: ['Ghost.create'], steps: ['lending.haunt'] })] });
  const engine = await talk({ l2: { 1: { plan: plan(...FIRST.pages, ghost) } } });
  assert.equal(engine.failure, '');
  assert.deepEqual(frontendDef().pages.map(row => row.pageId), ['books', 'loans']);
  assert.deepEqual(operationIds(), ALL);
  assert.deepEqual(logged().map(row => row.slice(0, 3)), [['page:ghosts', 'error', 'again'], ['module:lending.haunt', 'error', 'l4']]);
});

void test('a round file that is not whole in the first round: nothing is written', async () => {
  const wrong: [Script, RegExp][] = [
    [{ run: async side => {
      if (side !== 'l2') return false;
      put(`${POOL}/l2/frontend20/round-1.json`, { round: 1, changed: [], replies: [], warnings: [], notes: [] });
      return true;
    } }, /'plan' is not the whole plan of screens/],
    [{ run: async side => {
      if (side !== 'l1') return false;
      put(`${POOL}/l1/answer20/round-1.json`, { round: 1, answered: [], doubts: [], warnings: [] });
      return true;
    } }, /'answers' is not a list/],
  ];
  for (const [script, expected] of wrong) {
    reset();
    assert.equal((await talk()).failure, '');
    const before = four();
    const engine = await talk(script);
    assert.match(engine.failure, expected);
    assert.deepEqual(four(), before);
    assert.notDeepEqual(poolFiles(), []);
  }
});

void test('the log: empty lists after a good run; a run that dies stays open; without the L4 the run says why', async () => {
  reset();
  assert.equal((await talk()).failure, '');
  assert.deepEqual([logOf().running, logOf().lines], [[], []]);

  reset();
  await assert.rejects(talk({ run: async () => { throw new Error('gone'); } }), /gone/);
  assert.deepEqual(logOf().running.map(run => [run.agent, run.taskId]), [['agentPlannerL4', 'task-1']]);
  await openLog({ project: PROJECT, moduleName: MODULE, layer: 'l4', agent: 'other', command: 'x', taskId: 'task-2', clear: 'all' });
  assert.deepEqual(logged(), [['run', 'abend', 'again', '@@agentPlannerL4 townLibrary']]);

  reset();
  delete files[`${PROJECT}_4_${MODULE}/access.defs.ts`];
  const engine = await talk();
  assert.match(engine.failure, /access/);
  assert.equal(four().every(file => file === null), true);
  assert.deepEqual(logged(), [['module', 'error', 'again', undefined]]);
  assert.match(logOf().lines[0].why, /access/);
});

void test('the stopped line of this planner leaves when the run resumes and closes, and another line with item module stays', async () => {
  reset();
  const failed = await talk({ run: async () => 'skip' });
  assert.match(failed.failure, /finished round \d without .*Restarting this step only reads again: repeat the command\./);
  const stopped = logOf().lines.find(line => line.agent === 'agentPlannerL4' && line.item === 'module');
  assert.equal(stopped?.what, 'The planning stopped before it ended.');
  await addLogLines(PROJECT, MODULE, 'l4', [{
    type: 'warning', agent: 'other', item: 'module', what: 'kept', where: `l4/${MODULE}`, why: 'other', todo: 'again',
  }]);
  const again = await talk();
  assert.equal(again.failure, '');
  const lines = logOf().lines;
  assert.equal(lines.some(line => line.agent === 'agentPlannerL4' && line.what === 'The planning stopped before it ended.'), false);
  assert.deepEqual(lines.filter(line => line.agent === 'other').map(line => [line.item, line.what]), [['module', 'kept']]);
});

void test('three rounds: only screen acts go back; a condition is an operation with a failure, a cannot is only a failure', async () => {
  reset();
  const seen: unknown[] = [];
  const doubt: PlanDoubt = { answerId: 'web.books.fix', first: cannot('web.books.fix'), second: canIf('web.books.fix') };
  const noted = { ...cannot('web.books.add'), notes: [note('a shelf of its own')] };
  const engine = await talk({
    l1: id => id === 'web.books.add' ? noted : id === 'web.books.fix' ? cannot(id) : id === 'web.loans.lend' ? canIf(id) : cannot(id),
    events: ['bookAdded'],
    doubts: { 1: [doubt] },
    run: async (_side, args) => {
      if (args.file) seen.push(json(`${POOL}/${args.file}`));
      return false;
    },
  });
  assert.equal(engine.failure, '');
  assert.deepEqual(sequence(engine), LONG_SEQUENCE);
  assert.deepEqual(engine.calls.map(call => call.args.file), [
    undefined, undefined, 'l2/frontend20/open-2.json', 'l1/answer20/input-2.json', 'l2/frontend20/open-3.json', 'l1/answer20/input-3.json',
  ]);
  assert.deepEqual(seen[0], { round: 2, items: [noted, doubt, canIf('web.loans.lend')], offers: [] });
  const reply = (answerId: string): PlanReply => ({ answerId, reply: 'It is on the screen.' });
  assert.deepEqual(seen[1], { round: 2, changed: [], replies: ALL.map(reply) });
  assert.match(lastStatus(engine), /after round 3: .*4 with a failure: .*notes: a shelf of its own\./);
  assert.deepEqual(operationIds(), ['web.loans.lend']);
  assert.deepEqual(failures(serverTasks()), {
    'operation:web.books.add': 'no field for web.books.add',
    'operation:web.books.fix': 'no field for web.books.fix',
    'operation:web.loans.lend': 'Only one.',
    'operation:event.bookAdded': 'no field for event.bookAdded',
  });
  assert.equal(serverTasks().tasks.every(task => task.do === 'create'), true);
});

void test('a cannot with no screen opens no round', async () => {
  reset();
  const engine = await talk({ l1: id => id.startsWith('event.') ? cannot(id) : can(id), events: ['bookAdded'] });
  assert.deepEqual(sequence(engine), ['frontend20', 'answer20']);
  assert.match(lastStatus(engine), /1 with a failure: operation:event\.bookAdded/);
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
  assert.deepEqual(asked?.offers[0], { answerId: 'web.books.add', text: 'Search by title.', basis: ['ontology.Book.name'] });
  assert.equal(asked?.offers.length, 3);
  assert.equal(engine.asked['l1/answer20/input-2.json'], undefined);
  assert.deepEqual(operationIds(), ALL);
  assert.equal('offers' in backendDef().operations[0], false);
});

void test('what has no answer opens no round by itself', async () => {
  reset();
  const engine = await talk({ l1: id => id === 'web.loans.lend' ? null : can(id) });
  assert.equal(engine.failure, '');
  assert.deepEqual(sequence(engine), ['frontend20', 'answer20']);
});

void test('screens back with nothing changed: the backend is asked again for what it left without an answer', async () => {
  reset();
  const engine = await talk({ l1: (id, round) => id !== 'web.loans.lend' ? offered(id) : round === 1 ? null : can(id) });
  assert.equal(engine.failure, '');
  assert.deepEqual(sequence(engine), ['frontend20', 'answer20', 'frontend20-2', 'answer20-2']);
  assert.deepEqual(engine.asked['l1/answer20/input-2.json'], { round: 2, changed: [], replies: [] });
  assert.deepEqual(operationIds(), ALL);
  assert.deepEqual(failures(serverTasks()), {});
  assert.deepEqual(poolFiles(), []);
});

void test('offers that change an act are answered, and the offers of the second round open no other', async () => {
  reset();
  const next = plan(page('books', ['add', 'fix']), page('loans', ['lend']));
  next.pages[0].does[0] = action('add', { detail: 'Found by its title.' });
  const engine = await talk({ l2: { 2: { plan: next, changed: ['web.books.add'] } }, l1: id => offered(id) });
  assert.equal(engine.failure, '');
  assert.deepEqual(sequence(engine), ['frontend20', 'answer20', 'frontend20-2', 'answer20-2']);
  assert.deepEqual((engine.asked['l1/answer20/input-2.json'] as { changed: string[] }).changed, ['web.books.add']);
  assert.equal((frontendDef().pages[0].does[0] as { detail?: string }).detail, 'Found by its title.');
});

void test('an act removed in an offers round still reaches the backend, which drops its answer', async () => {
  reset();
  const engine = await talk({ l2: { 2: { plan: plan(page('books', ['add']), page('loans', ['lend'])) } }, l1: id => offered(id) });
  assert.deepEqual(sequence(engine), ['frontend20', 'answer20', 'frontend20-2', 'answer20-2']);
  assert.deepEqual(operationIds(), ['web.books.add', 'web.loans.lend']);
});

void test('label, icon, order, withoutScreen and a removed act are not changes; an act changed out of `changed` is an error', async () => {
  const stillOpen = (id: string, round: number): PlanAnswer => round === 1 && id === 'web.books.add' ? cannot(id) : can(id);
  reset();
  const cosmetic: FrontendPlanDraft = {
    pages: [page('loans', ['lend'], { label: 'Loans', icon: 'clock' }), page('books', ['add'])],
    withoutScreen: [{ from: 'lending.fixBook', why: 'Kept.' }],
  };
  const fine = await talk({ l2: { 2: { plan: cosmetic } }, l1: stillOpen });
  assert.equal(fine.failure, '');
  assert.deepEqual(sequence(fine), ['frontend20', 'answer20', 'frontend20-2', 'answer20-2']);
  assert.deepEqual(frontendDef().pages.map(row => row.pageId), ['loans', 'books']);
  assert.deepEqual(frontendDef().withoutScreen, cosmetic.withoutScreen);

  reset();
  // Who does an action is told by its steps.
  const moved = page('loans', ['lend']);
  moved.does[0].steps = ['borrow.lend'];
  const silent = plan(page('books', ['add', 'fix']), moved);
  const wrong = await talk({ l2: { 2: { plan: silent } }, l1: stillOpen });
  assert.match(wrong.failure, /did not list in 'changed': web\.loans\.lend/);
  assert.deepEqual(sequence(wrong), ['frontend20', 'answer20', 'frontend20-2']);
  assert.equal(wrong.statuses.some(status => status.startsWith('l4files done')), false);
});

void test('a change in what a page shows of a record the read one points to has to be in `changed`', async () => {
  const screen = (field: string): FrontendPlanDraft => {
    const first = page('books', ['add', 'fix'], { shows: [{ entity: 'Shelf', fields: [field] }] });
    first.does[0] = action('add', { kind: 'see', from: ['Book.read.byId'] });
    return plan(first);
  };
  const talkOver = async (changed: string[]): Promise<Engine> => {
    reset();
    return talk({
      l2: { 1: { plan: screen('Shelf.id'), changed: [] }, 2: { plan: screen('Shelf.name'), changed } },
      l1: (id, round) => round === 1 && id === 'web.books.fix' ? cannot(id)
        : id === 'web.books.add' ? { ...can(id), reads: ['Shelf'] } : can(id),
    });
  };
  assert.match((await talkOver([])).failure, /did not list in 'changed': web\.books\.add/);
  const listed = await talkOver(['web.books.add']);
  assert.equal(listed.failure, '');
  assert.deepEqual((listed.asked['l1/answer20/input-2.json'] as { changed: string[] }).changed, ['web.books.add']);
});

void test('a finished step with a child still open does not end the round; the round file does', async () => {
  reset();
  const engine = await talk({
    run: async (side, _args, step, task) => {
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

// The host may arm a step at its creation, before what `dependsOn` names is over.
void test('a wait step run before its planner writes nothing and waits again', async () => {
  reset();
  const { engine, context, intents } = await begin(`@@agentPlannerL4 ${MODULE}`);
  const message = intents.find((intent): intent is mls.msg.AgentIntentAddMessageAI => intent.type === 'add-message-ai')!;
  Object.assign(engine.memory, message.request.longTermMemory);
  engine.apply(intents.filter(intent => intent !== message));
  const step = (planId: string): mls.msg.AIAgentStep => all(engine.root).find(item => item.planning?.planId === planId) as mls.msg.AIAgentStep;
  const run = async (planId: string): Promise<void> => engine.apply(await createAgent().beforePromptStep!(AGENT, context, engine.root, step(planId), 1));
  await run('l4files');
  const before = outsidePool();
  await run('l4files-wait-1');
  await run('l4files-wait-2');
  assert.equal(engine.failure, '');
  assert.equal(step('l4files-wait-3').status, 'waiting_dependency');
  assert.deepEqual(step('l4files-wait-3').planning?.dependsOn, ['frontend20']);
  assert.equal(outsidePool(), before);
  assert.deepEqual(poolFiles(), []);
});

void test('everything finished and no round file: the task fails saying which side and round, also over an old file', async () => {
  reset();
  put(`${POOL}/l2/frontend20/round-1.json`, { round: 1, changed: [], replies: [], warnings: [] });
  const old = await talk({ run: async () => 'skip' });
  assert.match(old.failure, /agentPlannerL2 finished round 1 without l4\/townLibrary\/pool\/l2\/frontend20\/round-1\.json: it may not handle the l4Files step yet/);
  assert.deepEqual(sequence(old), ['frontend20']);

  reset();
  const backend = await talk({ run: async side => side === 'l1' });
  assert.match(backend.failure, /agentPlannerL1 finished round 1 without .*l1\/answer20\/round-1\.json/);

  reset();
  const other = await talk({
    run: async side => {
      if (side === 'l2') put(`${POOL}/l2/frontend20/round-1.json`, { round: 2 });
      return side === 'l2';
    },
  });
  assert.match(other.failure, /'round' must be 1/);
});

void test('running again over a plan with nothing done works: the same four, or the new plan with no task left over', async () => {
  reset();
  assert.equal((await talk()).failure, '');
  const first = four();
  assert.equal((await talk()).failure, '');
  assert.deepEqual(four(), first);

  const smaller = plan(page('books', ['add', 'fix']));
  assert.equal((await talk({ l2: { 1: { plan: smaller } } })).failure, '');
  assert.deepEqual(frontendDef().pages.map(row => row.pageId), ['books']);
  assert.deepEqual(operationIds(), ['web.books.add', 'web.books.fix']);
  assert.deepEqual(items(screenTasks()), ['create page:books']);
  assert.deepEqual(items(serverTasks()), ['create operation:web.books.add', 'create operation:web.books.fix', 'create table:Book']);
});

void test('what was not done keeps the operation of before, and the next good answer clears the failure', async () => {
  reset();
  assert.equal((await talk()).failure, '');
  const before = backendDef().operations;
  assert.equal((await talk({ l1: id => id === 'web.books.add' ? cannot(id) : can(id) })).failure, '');
  assert.deepEqual(backendDef().operations, before);
  assert.deepEqual(failures(serverTasks()), { 'operation:web.books.add': 'no field for web.books.add' });

  assert.equal((await talk({ l1: id => id === 'web.books.fix' ? canIf(id) : can(id) })).failure, '');
  assert.deepEqual(failures(serverTasks()), { 'operation:web.books.fix': 'Only one.' });
  assert.equal((await talk()).failure, '');
  assert.deepEqual(failures(serverTasks()), {});
});

void test('over a plan with a ready item it refuses, with nothing touched', async () => {
  for (const [name, item] of [['tobe_frontend_web', 'page:books'], ['tobe_backend', 'operation:web.loans.lend'], ['tobe_backend', 'table:Book']]) {
    reset();
    assert.equal((await talk()).failure, '');
    // The item was concluded: its task left.
    const file = json<PlanTobeFile>(`${MODULE}/${name}.json`);
    put(`${MODULE}/${name}.json`, { ...file, tasks: file.tasks.filter(task => task.item !== item) });
    put(`${POOL}/l1/answer20-draft.json`, 'kept');
    await refused(`@@agentPlannerL4 ${MODULE} /l4files`, new RegExp(`has ready (screens|items), done or being changed \\(no open 'create' task\\): ${item}\\.`));
  }
});

void test('a plan file that cannot be read, or of the 3.7 form, stops the entry by name with nothing touched', async () => {
  reset();
  put(`${MODULE}/frontend_web.json`, { schemaVersion: '2026-12-22-frontend-v1', moduleName: MODULE, frontend: 'web', pages: [], withoutScreen: [] });
  const before = snapshot();
  await assert.rejects(begin(`@@agentPlannerL4 ${MODULE}`), /cannot read l4\/townLibrary\/frontend_web\.json: schemaVersion must be/);
  assert.equal(snapshot(), before);
});

void test('writing again over the same rounds gives the same four, also after a write that stopped half way', async () => {
  const script: Script = { l1: id => id === 'web.books.add' ? cannot(id) : id === 'web.books.fix' ? canIf(id) : can(id), screenNotes: [note('covers', 'page:books')] };
  const stor = (globalThis as unknown as { mls: { stor: { localStor: { setContent: (file: StorFile, value: { content: string }) => Promise<void> } } } }).mls.stor.localStor;
  const good = stor.setContent;
  const clean = async (): Promise<(string | null)[]> => {
    reset();
    // A good end removes pool/: the rounds are kept here as they were at the write, to be written again.
    const rounds: Record<string, StorFile> = {};
    stor.setContent = async (file, value) => {
      if (NAMES.includes(file.shortName) && file.folder === MODULE) for (const key of poolFiles()) rounds[key] = { ...files[key] };
      await good(file, value);
    };
    try {
      assert.equal((await talk({ ...script, l1: id => id === 'web.loans.lend' ? null : script.l1!(id, 1) })).failure, '');
    } finally {
      stor.setContent = good;
    }
    Object.assign(files, rounds);
    return four();
  };
  const expected = await clean();
  await closePlConversation(MODULE, { screens: 3, backend: 3 });
  assert.deepEqual(four(), expected);

  for (const broken of NAMES) {
    reset();
    stor.setContent = async (file, value) => {
      if (file.shortName === broken && file.folder === MODULE) throw new Error('disk is full');
      await good(file, value);
    };
    try {
      const engine = await talk({ ...script, l1: id => id === 'web.loans.lend' ? null : script.l1!(id, 1) }).catch((error: unknown) => ({ failure: String(error) }));
      assert.match(engine.failure, /disk is full/, broken);
    } finally {
      stor.setContent = good;
    }
    // A file that was being created stays empty: it is taken out, as the disk has none.
    for (const name of NAMES) if (files[`${PROJECT}_4_${MODULE}/${name}.json`]?.content === '') delete files[`${PROJECT}_4_${MODULE}/${name}.json`];
    await closePlConversation(MODULE, { screens: 3, backend: 3 });
    assert.deepEqual(four(), expected, broken);
  }
});

void test('notes: the side that noted, the item set by code, listed by subject in the result', async () => {
  reset();
  const engine = await talk({
    l1: id => id === 'web.books.add' ? { ...can(id), notes: [note('shelf order')] } : can(id),
    screenNotes: [note('covers', 'page:books')],
  });
  assert.equal(engine.failure, '');
  assert.deepEqual(screenTasks().notes, [note('covers', 'page:books')]);
  assert.deepEqual(serverTasks().notes, [note('shelf order', 'operation:web.books.add')]);
  assert.equal('notes' in backendDef().operations[0], false);
  assert.deepEqual(result(engine).notes, [{ subject: 'covers', item: 'page:books' }, { subject: 'shelf order', item: 'operation:web.books.add' }]);
  assert.match(lastStatus(engine), /notes: covers; shelf order\./);
});

void test('the settings page: the table of a settings journey gets maintenance, and empty values are not written', async () => {
  reset();
  defs('journeys/index', { journeys: [{ journeyId: 'lending' }, { journeyId: 'settingsLibrarian' }] });
  journey('settingsLibrarian', [['addShelf', 'create', 'Shelf']], { group: 'settings', tables: [{ entity: 'Shelf', maintenance: 'CRUD' }] });
  const settings = page('settings', [], { shows: [{ entity: 'Shelf', fields: ['Shelf.name'] }] });
  settings.does = [
    action('addShelf', { informs: [{ what: '', field: 'Shelf.name', required: true }] }),
    action('addShelf', { actionId: 'seeShelves', kind: 'see', from: ['Shelf.read.byId'] }),
  ];
  const engine = await talk({
    l2: { 1: { plan: plan(...FIRST.pages, settings) } },
    l1: id => id === 'web.settings.seeShelves' ? { ...can(id), reads: ['Shelf'] } : can(id),
  });
  assert.equal(engine.failure, '');
  const written = frontendDef().pages[2];
  assert.deepEqual(written.shows, [{ entity: 'Shelf', fields: ['Shelf.name'], maintenance: 'CRUD' }]);
  assert.deepEqual(written.does[0], {
    actionId: 'addShelf', kind: 'do', from: ['Shelf.create'], steps: ['settingsLibrarian.addShelf'],
    informs: [{ field: 'Shelf.name', required: true }],
  });
});

type Removed = [number, number, string];

/** Gives the stor the folder removal of the program that holds the disk, for one test. */
async function withRemoveDir(held: string[], run: (removed: Removed[]) => Promise<void>): Promise<void> {
  const stor = (globalThis as unknown as { mls: { stor: { localStor: Record<string, unknown> } } }).mls.stor.localStor;
  const removed: Removed[] = [];
  stor.removeDir = (project: number, level: number, folder: string) => { removed.push([project, level, folder]); return held; };
  try {
    await run(removed);
  } finally {
    delete stor.removeDir;
  }
}

const result = (engine: Engine): { unanswered: string[]; notes: unknown[] } =>
  JSON.parse(String((all(engine.root).find(step => step.planning?.planId === 'l4files-done') as mls.msg.AIResultStep).result));

void test('a good conversation changes only the four files, opens nothing of pipeline/ and removes pool/', async () => {
  reset();
  const opened: string[] = [];
  const watch = (path: string, level = 4): void => {
    put(path, `${path} stays`, level);
    const file = files[`${PROJECT}_${level}_${path}`];
    file.getContent = file.getValueInfo = async () => { opened.push(path); return { content: '' } as never; };
  };
  watch(`${MODULE}/pipeline/changes/c1/change.json`);
  watch(`${MODULE}/pipeline/changes/c1/pool/kept.json`);
  watch(`${MODULE}/poolside/kept.json`);
  watch('otherModule/pool/l2/kept.json');
  watch(`${MODULE}/pool/kept.json`, 2);
  const live = (): Record<string, string> => Object.fromEntries(Object.entries(files)
    .filter(([key, file]) => file.status !== 'deleted' && !key.startsWith(`${PROJECT}_4_${POOL}/`))
    .map(([key, file]) => [key, file.content]));
  const before = live();
  put(`${POOL}/l4/old.json`, 'old');

  await withRemoveDir([], async removed => {
    const engine = await talk(LONG, `@@agentPlannerL4 ${MODULE}`);
    assert.equal(engine.failure, '');
    assert.deepEqual(result(engine).unanswered, []);
    assert.deepEqual(removed, [[PROJECT, 4, POOL]]);
  });
  assert.deepEqual(poolFiles(), []);
  const after = live();
  const changed = [...new Set([...Object.keys(before), ...Object.keys(after)])].filter(key => before[key] !== after[key]);
  assert.deepEqual(changed.sort(), ['backend', 'frontend_web', 'log', 'tobe_backend', 'tobe_frontend_web']
    .map(name => `${PROJECT}_4_${MODULE}/${name}.json`));
  assert.deepEqual(opened, []);
});

void test('an act left without an answer: the four are written with the reason, and pool/ goes', async () => {
  reset();
  await withRemoveDir([], async removed => {
    const engine = await talk({ l1: id => id === 'web.loans.lend' ? null : cannot(id) });
    assert.equal(engine.failure, '');
    assert.deepEqual(sequence(engine), LONG_SEQUENCE);
    assert.match(lastStatus(engine), /1 without an answer: web\.loans\.lend\./);
    assert.doesNotMatch(lastStatus(engine), /pool\/ kept/);
    assert.deepEqual(result(engine).unanswered, ['web.loans.lend']);
    assert.ok(removed.length > 0);
  });
  assert.equal(failures(serverTasks())['operation:web.loans.lend'], 'no answer came for this action');
  assert.deepEqual(poolFiles(), []);
});

void test('the cause and the codes of the backend side reach failed whole', async () => {
  reset();
  await withRemoveDir([], async () => {
    const why = { cause: 'refused' as const, codes: ['L4PLAN_UNKNOWN_FIELD', 'L4PLAN_FIELD_DENIED'] };
    const engine = await talk({ why, l1: id => id === 'web.loans.lend' ? null : cannot(id) });
    assert.equal(engine.failure, '');
  });
  assert.equal(failures(serverTasks())['operation:web.loans.lend'],
    'the answer was refused in every attempt (L4PLAN_UNKNOWN_FIELD, L4PLAN_FIELD_DENIED)');
});

void test('a pool/ that cannot be removed leaves the plan standing, and the message says the file', async () => {
  reset();
  await withRemoveDir([`${POOL}/unknown.bak`], async () => {
    const engine = await talk();
    assert.equal(engine.failure, '');
    assert.match(lastStatus(engine), /no failure\. pool\/ was not fully removed: townLibrary\/pool\/unknown\.bak\./);
    assert.deepEqual(operationIds(), ALL);
  });
});

/* The review of a version: `/candidate` of a module with the four files. */

const SHELVING: Record<string, [string, string]> = { shelve: ['Shelf.create', 'lending.shelve'], seeShelf: ['Shelf.read.byId', 'lending.shelve'] };
Object.assign(ACTIONS, SHELVING);
const shelves = page('shelves', ['shelve', 'seeShelf']);
shelves.does[1] = action('seeShelf', { kind: 'see' });
const WHOLE = plan(page('books', ['add', 'fix']), page('loans', ['lend']), shelves);
/** A label and an answer whose text changed: a menu task and an operation task, under the first change. */
function workScript(base: Script = {}, label = 'Shelves now', said = 'Shelves it now.'): Script {
  const next = structuredClone(WHOLE);
  next.pages[2] = { ...next.pages[2], label };
  const prior = base.l1;
  return {
    ...base,
    l2: { ...base.l2, 1: { ...base.l2?.[1], plan: next } },
    l1: id => id === 'web.shelves.shelve'
      ? { ...(prior ? prior(id, 1) : can(id)), does: said }
      : (prior ? prior(id, 1) : can(id)),
  };
}
const SHELF_RULE = 'A shelf has a name.';

const rules = (text: string): void => defs('rules', { schemaVersion: '2026-09-16-ns5-rules-v2', rules: { shelfRule: text } });

/** A module planned by the conversation, with a note and an open offer of the past, and the layers asked for. */
async function planned(layers: (1 | 2)[] = [1, 2], script: Script = {}): Promise<void> {
  reset();
  defs('module', { schemaVersion: '2026-09-10-ns5-module-v2', moduleName: MODULE });
  journey('lending', [['addBook', 'create', 'Book'], ['fixBook', 'update', 'Book'], ['lendBook', 'update', 'Book'], ['shelve', 'create', 'Shelf']]);
  defs('ontology/Shelf', {
    schemaVersion: '2026-09-17-ns5-ontology-v3.1', entityId: 'Shelf', kind: 'entity', title: 'Shelf', rules: ['shelfRule'],
    record: { fields: { id: { type: 'uuid', derived: true }, name: { type: 'string' } } },
    capabilities: { 'read.byId': 'Does it.', create: 'Does it.' }, relationships: {},
  });
  rules(SHELF_RULE);
  // What the seal of a version asks of every fixed file.
  for (const path of ['access', 'workflows', 'integration', 'journeys/index', 'journeys/lending']) {
    const file = files[`${PROJECT}_4_${MODULE}/${path}.defs.ts`];
    file.content = file.content.replace('{', '{ "schemaVersion": "fixture",');
  }
  const engine = await talk({ l2: { 1: { plan: WHOLE } }, screenNotes: [note('covers', 'page:books')], ...script });
  assert.equal(engine.failure, '');
  if (layers.includes(2)) put(`${MODULE}/web/books.ts`, 'done', 2);
  if (layers.includes(1)) put(`${MODULE}/web/books.ts`, 'done', 1);
}

/** Seals a version of the module with `edit` applied to its copy; returns the command and the version root. */
async function version(edit?: (planRoot: string) => void): Promise<{ command: string; root: string }> {
  setModuleRoot(MODULE, null);
  await prepareL4Change(PROJECT, MODULE);
  edit?.(`${MODULE}/tobe/plan`);
  const sealed = await sealL4Revision(PROJECT, MODULE, null);
  // What the review does before `/apply`: the sealed revision is the result of the change.
  await markL4Result(PROJECT, MODULE, sealed.revisionId);
  const relative = `pipeline/changes/${sealed.changeId}/revisions/${sealed.revisionId}/l4`;
  // Defs are finished: a task without `failed` would refuse the version. A failure stays.
  for (const name of ['tobe_frontend_web', 'tobe_backend'] as const) {
    const key = `${PROJECT}_4_${MODULE}/${name}.json`;
    const file = files[key];
    if (!file) continue;
    const plan = JSON.parse(file.content) as PlanTobeFile;
    plan.tasks = plan.tasks.filter(task => !!task.failed);
    if (!plan.tasks.length && !plan.notes.length) delete files[key];
    else file.content = `${JSON.stringify(plan, null, 2)}\n`;
  }
  return { command: `@@agentPlannerL4 ${MODULE} /candidate ${relative}`, root: `${MODULE}/${relative}` };
}

const newRule = (planRoot: string): void => put(`${planRoot}/rules.defs.ts`,
  `export const data = ${JSON.stringify({ schemaVersion: '2026-09-16-ns5-rules-v2', rules: { shelfRule: 'A shelf has a unique name.' } })} as const;\n`);

const raw = (path: string): string | null => files[`${PROJECT}_4_${path}`]?.content ?? null;
const planOf = (root: string): (string | null)[] => NAMES.map(name => raw(`${root}/${name}.json`));
/** A missing `tobe_` is no task and no note: writing one empty deletes it. */
const tasksOf = (root: string, side: 'frontend' | 'backend'): PlanTobeFile => {
  const name = side === 'frontend' ? 'tobe_frontend_web' : 'tobe_backend';
  const text = raw(`${root}/${name}.json`);
  if (text === null) return { schemaVersion: TOBE_PLAN_SCHEMA_VERSION, moduleName: MODULE, tasks: [], notes: [] };
  return JSON.parse(text) as PlanTobeFile;
};
/** What the effort list writes when there is no test file: every screen, `change`, under the change. */
const everyScreen = (why: string): PlanTask[] =>
  ['page:books', 'page:loans', 'page:shelves'].map(item => ({ item, do: 'change' as const, why }));
/** The module without its pipeline and its copy: what only `/apply` may change. */
const moduleOnly = (): string => JSON.stringify(Object.entries(files)
  .filter(([key]) => !key.includes(`_${MODULE}/pipeline/`) && !key.includes(`_${MODULE}/tobe/`)).map(([key, file]) => [key, file.content]).sort());

void test('a changed rule reaches one screen: with two answers that say the same, the server task is the rule, and the plan is byte for byte the same', async () => {
  await planned();
  const before = four();
  const { command, root } = await version(newRule);
  const untouched = moduleOnly();
  const engine = await talk({ l1: id => offered(id) }, command);
  assert.equal(engine.failure, '');
  assert.deepEqual(sequence(engine), ['frontend20', 'answer20', 'effort-l2', 'effort-l1']);
  assert.deepEqual(engine.calls.filter(call => call.args.file).map(call => [call.args.file, call.args.candidate]),
    [['l2/frontend20/changes-1.json', root], ['l1/answer20/input-1.json', root]]);
  const changes = engine.asked['l2/frontend20/changes-1.json'] as { round: number; items: { changeId: string }[] };
  assert.deepEqual([changes.round, changes.items.map(item => item.changeId)], [1, ['rule:shelfRule']]);
  assert.deepEqual(engine.asked['l1/answer20/input-1.json'], { round: 1, changed: [], replies: [], removed: [], items: changes.items });
  assert.deepEqual(tasksOf(root, 'frontend').tasks, everyScreen('changed rule:shelfRule'));
  assert.deepEqual(tasksOf(root, 'backend').tasks, [{ item: 'server', do: 'change', why: 'changed rule:shelfRule' }]);
  assert.match(lastStatus(engine), /Server: the whole server/);
  assert.deepEqual([tasksOf(root, 'frontend').notes, tasksOf(root, 'backend').notes], [[], []]);
  assert.deepEqual(planOf(root).slice(0, 2), before.slice(0, 2));
  assert.equal(moduleOnly(), untouched);
  assert.equal(has(`${root}/pool/l1/web/l4diff.json`) && has(`${root}/pool/l2/web/l4diff.json`), true);
  assert.deepEqual(Object.keys(files).filter(key => key.includes(`${root}/pool/l2/frontend20/`) || key.includes(`${root}/pool/l1/answer20/`)), []);
});

void test('l4_p4_497 s2: round 1 keeps every id the screen side listed in changed, and writes no reached', async () => {
  await planned();
  const { command } = await version(newRule);
  const next = structuredClone(WHOLE);
  next.pages[0].does[1] = action('fix', { detail: 'Now it asks the shelf.' });
  next.pages[0].does.push({ ...action('add'), actionId: 'note' });
  const engine = await talk({
    l2: { 1: {
      plan: next,
      changed: ['web.shelves.shelve', 'web.books.fix', 'web.books.note'],
    } },
  }, command);
  assert.equal(engine.failure, '');
  const input = engine.asked['l1/answer20/input-1.json'] as { changed: string[]; reached?: string[] };
  assert.deepEqual(input.changed, ['web.shelves.shelve', 'web.books.fix', 'web.books.note']);
  assert.equal(input.reached, undefined);
});

const addFresh = (planRoot: string): void => put(`${planRoot}/rules.defs.ts`,
  `export const data = ${JSON.stringify({ schemaVersion: '2026-09-16-ns5-rules-v2', rules: { shelfRule: SHELF_RULE, freshRule: 'A fresh one.' } })} as const;\n`);

void test('l4_p4_492 s1: round 1 reaches mark the screen that is still there; a later round does not repeat the field', async () => {
  await planned();
  const { command, root } = await version(addFresh);
  const doubt: PlanDoubt = { answerId: 'web.books.fix', first: cannot('web.books.fix'), second: canIf('web.books.fix') };
  const engine = await talk({
    l2: {
      2: { changed: [] },
    },
    doubts: { 1: [doubt] },
  }, command);
  assert.equal(engine.failure, '');
  assert.deepEqual(tasksOf(root, 'frontend').tasks, everyScreen('added rule:freshRule'));
  assert.deepEqual(tasksOf(root, 'backend').tasks.filter(task => task.item.startsWith('rule:') || task.item.startsWith('field:')), []);
});

void test('l4_p4_492 s1: no line for a new rule marks no screen and names both warnings', async () => {
  await planned();
  const { command, root } = await version(addFresh);
  const engine = await talk({}, command);
  assert.equal(engine.failure, '');
  assert.deepEqual(tasksOf(root, 'frontend').tasks, everyScreen('added rule:freshRule'));
  assert.deepEqual(tasksOf(root, 'backend').tasks.filter(task => task.item.startsWith('rule:') || task.item.startsWith('field:')), []);
  assert.doesNotMatch(engine.statuses.at(-1) ?? '', /new rule that no screen/);
});

void test('l4_p4_492 s1: an empty reach is the warning of today and not the one of a missing line', async () => {
  await planned();
  const { command, root } = await version(addFresh);
  const engine = await talk({}, command);
  assert.equal(engine.failure, '');
  assert.deepEqual(tasksOf(root, 'frontend').tasks, everyScreen('added rule:freshRule'));
  assert.deepEqual(tasksOf(root, 'backend').tasks.filter(task => task.item.startsWith('rule:') || task.item.startsWith('field:')), []);
});

void test('after the first round of a version, `changed` is the one of the screen side', async () => {
  await planned();
  const { command } = await version(newRule);
  // A doubt of the backend side opens the second round.
  const doubt: PlanDoubt = { answerId: 'web.books.fix', first: cannot('web.books.fix'), second: canIf('web.books.fix') };
  const engine = await talk({ l2: { 2: { changed: ['web.shelves.shelve'] } }, doubts: { 1: [doubt] } }, command);
  assert.equal(engine.failure, '');
  const input = engine.asked['l1/answer20/input-2.json'] as { changed: string[]; reached?: string[] };
  assert.deepEqual([input.changed, input.reached], [['web.shelves.shelve'], undefined]);
});

void test('a screen and its action taken out are a remove with the reason each side gave', async () => {
  await planned();
  const { command, root } = await version(newRule);
  const engine = await talk({
    l2: { 1: { plan: plan(page('books', ['add', 'fix']), shelves), removed: [{ id: 'loans', why: 'No more lending.' }] } },
    gone: [{ id: 'web.loans.lend', why: 'Its screen is gone.' }],
  }, command);
  assert.equal(engine.failure, '');
  assert.deepEqual(tasksOf(root, 'frontend').tasks.filter(task => task.do === 'remove'), [{ item: 'page:loans', do: 'remove', why: 'No more lending.' }]);
  assert.deepEqual(tasksOf(root, 'backend').tasks, [{ item: 'server', do: 'change', why: 'changed rule:shelfRule' }]);
});

void test('nothing changed in the L4: no task', async () => {
  await planned();
  const before = four();
  const { command, root } = await version();
  const engine = await talk({}, command);
  assert.equal(engine.failure, '');
  assert.deepEqual([tasksOf(root, 'frontend').tasks, tasksOf(root, 'backend').tasks], [[], []]);
  assert.deepEqual(planOf(root).slice(0, 2), before.slice(0, 2));
});

void test('a task with a failure is copied into the version; one without failed refuses it by name', async () => {
  await planned([1, 2], { l1: id => id === 'web.books.fix' ? cannot(id) : can(id) });
  const { command, root } = await version();
  assert.equal((await talk({ l1: id => id === 'web.books.fix' ? cannot(id) : can(id) }, command)).failure, '');
  assert.deepEqual(tasksOf(root, 'backend').tasks.map(task => [task.item, !!task.failed]), [['operation:web.books.fix', true]]);

  put(`${MODULE}/tobe_backend.json`, {
    schemaVersion: TOBE_PLAN_SCHEMA_VERSION, moduleName: MODULE,
    tasks: [{ item: 'operation:web.books.add', do: 'create', why: 'w' }], notes: [],
  });
  await refused(command, /still has tasks: l1: operation:web\.books\.add/);
});

void test('a side that fails leaves no plan in the version and the module as it was', async () => {
  for (const [planId, outcome] of [['frontend20', 'skip'], ['frontend20', 'fail'], ['answer20', 'skip'], ['answer20', 'fail']] as const) {
    await planned();
    const { command, root } = await version(newRule);
    const untouched = moduleOnly();
    const engine = await talk({ run: async (_side, _args, step) => step.planning!.planId === planId ? outcome : false }, command);
    if (outcome === 'fail') {
      // No wait runs after a failed task, so the copies stay in the version; `/apply` refuses it.
      assert.equal(engine.failure, `task failed: step ${planId}`, `${planId} ${outcome}`);
      setModuleRoot(MODULE, null);
      const said = await plApplyText(MODULE, { ownerId: 'u', project: PROJECT, approveImprove: async () => undefined as never });
      assert.match(said, /^refused: l4\.apply_effort_missing/, `${planId} ${outcome}`);
    } else {
      assert.notEqual(engine.failure, '', `${planId} ${outcome}`);
      assert.deepEqual(planOf(root), [null, null, null, null], `${planId} ${outcome}`);
    }
    assert.equal(moduleOnly(), untouched);
  }
});

void test('in a version an action changed out of `changed` is an error, against the frontend_web.json of the root', async () => {
  await planned();
  const { command, root } = await version(newRule);
  const next = structuredClone(WHOLE);
  next.pages[1].does[0] = action('lend', { detail: 'Only the ones on the shelf.' });
  const engine = await talk({ l2: { 1: { plan: next } } }, command);
  assert.match(engine.failure, /did not list in 'changed': web\.loans\.lend/);
  assert.deepEqual(planOf(root), [null, null, null, null]);
});

void test('only a sealed version with its base is reviewed; a module of the previous way goes as before with /candidate', async () => {
  await planned();
  for (const command of [`${MODULE} /candidate`, `${MODULE} /l4files /candidate`]) {
    await refused(`@@agentPlannerL4 ${command}`, /takes the root of a sealed revision .*"townLibrary\/tobe\/plan" is not one/);
  }
  const { command, root } = await version(newRule);
  setModuleRoot(MODULE, null);
  const base = JSON.parse(files[`${PROJECT}_4_${root.replace(/\/l4$/, '')}/manifest.json`].content) as { baseId: string };
  delete files[`${PROJECT}_4_${MODULE}/pipeline/releases/${base.baseId}/l4/module.defs.ts`];
  await refused(command, new RegExp(`Release ${base.baseId} of "${MODULE}" is missing`));

  oldModule();
  put(`${MODULE}/tobe/plan/pipeline/pipeline.json`, { flowId: 'agentNewSolution5', moduleName: MODULE, status: 'complete', steps: {} });
  const before = snapshot();
  const { intents } = await begin(`@@agentPlannerL4 ${MODULE} /candidate`);
  const [message, ...steps] = intents as [mls.msg.AgentIntentAddMessageAI, ...mls.msg.AgentIntentAddStep[]];
  assert.deepEqual(message.request.longTermMemory, { taskName: 'plannerL4', flowName: 'agentPlannerL4', moduleName: MODULE, candidate: `${MODULE}/tobe/plan` });
  assert.deepEqual(steps.map(intent => intent.step), buildPlPlannedSteps(MODULE));
  assert.equal(snapshot(), before);
});

const effortPath = (root: string): string => `${root}/pool/l4/changeEffort.json`;
const effortOf = (root: string): ChangeEffortFile => json(effortPath(root));
/** The effort as `/apply` and the screen take it: whole by the gate and current with the sealed version. */
async function checkedEffort(root: string): Promise<ChangeEffortFile> {
  const effort = effortOf(root);
  const checked = validateChangeEffort(effort);
  assert.deepEqual(checked.ok ? [] : checked.issues, []);
  setModuleRoot(MODULE, null);
  assert.equal(await effortMatchesCurrent(PROJECT, MODULE, effort), true);
  return effort;
}
const apply = () => {
  setModuleRoot(MODULE, null);
  return applyL4Revision(PROJECT, MODULE, 'someone');
};

void test('the effort of a version is written from its tasks and /apply asks for the four commands', async () => {
  await planned();
  const { command, root } = await version(newRule);
  assert.equal((await talk(workScript(), command)).failure, '');
  const effort = await checkedEffort(root);
  assert.deepEqual([effort.base.candidateRoot, effort.status], [root, 'simple']);
  assert.deepEqual(effort.perItem.map(row => [row.item, row.answers.map(answer => [answer.master.kind, answer.status, answer.regenerateDefs.map(unit => `${unit.kind}:${unit.id}`)])]), [
    ['rule:shelfRule', [['l2', 'computed', ['page:books', 'page:loans', 'page:shelves', 'shared:menu']], ['l1', 'computed', ['shared:server']]]],
  ]);
  assert.deepEqual([...new Set(effort.merged.regenerateDefs.map(unit => unit.project))], ['102020', '102021']);
  assert.equal(effort.merged.regenerateDefs.find(unit => unit.kind === 'shared')?.path, `l4/${MODULE}/frontend_web.json`);
  const applied = await apply();
  assert.deepEqual([applied.pendingCommands, applied.completed], [4, false]);
});

void test('a removal is a remove unit, and a task no change reaches goes under the first item', async () => {
  const taken: Script = {
    l2: { 1: { plan: plan(page('books', ['add', 'fix']), shelves), removed: [{ id: 'loans', why: 'No more lending.' }] } },
    gone: [{ id: 'web.loans.lend', why: 'Its screen is gone.' }],
  };
  await planned();
  const done = await version(newRule);
  assert.equal((await talk(taken, done.command)).failure, '');
  assert.deepEqual((await checkedEffort(done.root)).merged.remove.map(unit => `${unit.kind}:${unit.id}`).sort(),
    ['page:loans']);

  // The server list is the whole server: the creations of the layer that is not finished do not stay.
  await planned([2]);
  const open = await version(newRule);
  assert.equal((await talk({}, open.command)).failure, '');
  const effort = await checkedEffort(open.root);
  assert.deepEqual(effort.perItem.map(row => row.item), ['rule:shelfRule']);
  const named = [
    ...effort.merged.create.map(unit => `${unit.kind}:${unit.id}`),
    ...effort.merged.regenerateDefs.map(unit => `${unit.kind}:${unit.id}`),
  ];
  assert.equal(named.includes('shared:server'), true);
  assert.equal(named.includes('table:book') || named.includes('usecase:web.books.add'), false);
});

void test('a task with a failure is an abend with its reason, and /apply refuses it', async () => {
  await planned();
  const { command, root } = await version(newRule);
  assert.equal((await talk({ l1: id => id === 'web.shelves.shelve' ? cannot(id) : can(id) }, command)).failure, '');
  const effort = await checkedEffort(root);
  assert.equal(effort.status, 'blocked');
  assert.deepEqual(effort.merged.abend.map(row => [row.item, row.reason]),
    [['rule:shelfRule', 'operation:web.shelves.shelve: no field for web.shelves.shelve']]);
  await assert.rejects(apply(), /l4\.implementation_blocked/);
});

void test('a failure of before that no change reaches stays in tobe_ and out of the effort: /apply goes on', async () => {
  const failing: Script = { l1: id => id === 'web.books.fix' ? cannot(id) : can(id) };
  await planned([1, 2], failing);
  const { command, root } = await version(newRule);
  assert.equal((await talk(failing, command)).failure, '');
  assert.deepEqual(tasksOf(root, 'backend').tasks.filter(task => task.failed).map(task => task.item), ['operation:web.books.fix']);
  const effort = await checkedEffort(root);
  assert.equal(effort.status, 'simple');
  assert.deepEqual(effort.merged.regenerateDefs.map(unit => `${unit.kind}:${unit.id}`), ['page:books', 'page:loans', 'page:shelves', 'shared:server']);
  assert.ok((await apply()).pendingCommands > 0);
});

void test('a changed rule that only the entity cites gives the rule task alone, with no warning', async () => {
  const uncited: Script = { l1: id => ({ ...can(id), basis: [] }) };
  await planned([1, 2], uncited);
  const { command, root } = await version(newRule);
  assert.equal((await talk(uncited, command)).failure, '');
  assert.deepEqual(tasksOf(root, 'frontend').tasks, everyScreen('changed rule:shelfRule'));
  assert.deepEqual(tasksOf(root, 'backend').tasks.filter(task => task.item.startsWith('rule:') || task.item.startsWith('field:')), []);
});

void test('a failure of before that a change reaches is still an abend', async () => {
  const failing: Script = { l1: id => id === 'web.shelves.shelve' ? cannot(id) : can(id) };
  await planned([1, 2], failing);
  const { command, root } = await version(newRule);
  assert.equal((await talk(failing, command)).failure, '');
  const effort = await checkedEffort(root);
  assert.deepEqual([effort.status, effort.merged.abend], ['simple', []]);
});

void test('a version with no task is applied and completed at once', async () => {
  await planned();
  const { command, root } = await version();
  assert.equal((await talk({}, command)).failure, '');
  const effort = await checkedEffort(root);
  assert.deepEqual([effort.request.items, effort.perItem], [[], []]);
  const applied = await apply();
  assert.deepEqual([applied.pendingCommands, applied.completed], [0, true]);
});

void test('a conversation that dies after the preparation leaves no effort of before: /apply refuses', async () => {
  await planned();
  const { command, root } = await version(newRule);
  assert.equal((await talk({}, command)).failure, '');
  assert.equal(has(effortPath(root)), true);
  const { engine, context, intents } = await begin(command);
  const message = intents.find((intent): intent is mls.msg.AgentIntentAddMessageAI => intent.type === 'add-message-ai')!;
  Object.assign(engine.memory, message.request.longTermMemory);
  engine.apply(intents.filter(intent => intent !== message));
  const first = all(engine.root).find((item): item is mls.msg.AIAgentStep => item.type === 'agent' && item.planning?.planId === 'l4files')!;
  engine.apply(await createAgent().beforePromptStep!(AGENT, context, engine.root, first, 1));
  assert.equal(engine.failure, '');
  assert.equal(has(effortPath(root)), false);
  await assert.rejects(apply(), /l4\.apply_effort_missing/);
});

void test('l4_p4_502 s2 a layer with a task and no failure is refused by name; with none it is reviewed', async () => {
  for (const [level, file, item] of [[2, 'tobe_frontend_web', 'page:books'], [1, 'tobe_backend', 'operation:web.books.add']] as const) {
    await planned();
    const { command, root } = await version(newRule);
    put(`${MODULE}/${file}.json`, {
      schemaVersion: TOBE_PLAN_SCHEMA_VERSION, moduleName: MODULE,
      tasks: [{ item, do: 'change', why: 'w' }], notes: [],
    });
    await refused(command, new RegExp(`still has tasks: l${level}: ${item}`));
    delete files[`${PROJECT}_4_${MODULE}/${file}.json`];
    assert.equal((await talk({}, command)).failure, '', `l${level}`);
    assert.equal(has(effortPath(root)), true);
  }
});

/* The close of a version and of the creation in `releases/`. */

const implemented = (confirm: boolean, more: PlImplementedDependencies = {}): Promise<string> => {
  setModuleRoot(MODULE, null);
  return plImplementedText(MODULE, confirm, { ownerId: 'someone', readiness: async () => ({ state: 'done', verified: true }), ...more });
};
const under = (folder: string, level = 4): string[] => Object.keys(files).filter(key => key.startsWith(`${PROJECT}_${level}_${MODULE}/${folder}`)).sort();
const releaseFile = (n: number): ReleaseArchiveFile => json(`${MODULE}/releases/release-${n}.json`);
const l4Defs = (): Record<string, string> => Object.fromEntries(Object.entries(files)
  .filter(([key]) => key.startsWith(`${PROJECT}_4_${MODULE}/`) && key.endsWith('.defs.ts') && !/\/(pipeline|tobe|pool)\//.test(key))
  .map(([key, file]) => [key.slice(`${PROJECT}_4_${MODULE}/`.length), file.content]).sort());
const planBytes = (): Record<string, string | null> => Object.fromEntries(NAMES.map(name => [`${name}.json`, raw(`${MODULE}/${name}.json`)]));
const moduleTasks = (): unknown[] => (['frontend', 'backend'] as const).map(side => [tasksOf(MODULE, side).tasks, tasksOf(MODULE, side).notes]);
const EMPTY = [[[], []], [[], []]];

/** A version with the new rule, reviewed and applied: the four live commands are pending. */
async function appliedVersion(edit: ((planRoot: string) => void) | undefined = newRule, label = 'Shelves now', said = 'Shelves it now.'): Promise<void> {
  const { command } = await version(edit);
  assert.equal((await talk(workScript({}, label, said), command)).failure, '');
  assert.equal((await apply()).pendingCommands, 4);
}

/** Every write of a release file goes wrong, by refusing or by keeping other bytes; returns the undo. */
function brokenReleases(how: 'throw' | 'truncate'): () => void {
  const stor = (globalThis as unknown as { mls: { stor: { localStor: { setContent: (file: StorFile, value: { content: string }) => Promise<void> } } } }).mls.stor.localStor;
  const real = stor.setContent;
  stor.setContent = async (file, value) => {
    if (file.folder !== `${MODULE}/releases`) return real(file, value);
    if (how === 'throw') throw new Error('disk full');
    return real(file, { content: value.content.slice(0, 20) });
  };
  return () => { stor.setContent = real; };
}

void test('from the request to the close: the three folders go, release-1 gives the before back byte for byte and a second version opens', async () => {
  await planned();
  put(`${MODULE}/tobe/integration/shop--sold.defs.ts`, 'incoming request');
  const defsBefore = l4Defs();
  delete defsBefore['tobe/integration/shop--sold.defs.ts'];
  // A version starts only with no task left open, so the plan from before has no such task.
  for (const name of ['tobe_frontend_web', 'tobe_backend'] as const) {
    const key = `${PROJECT}_4_${MODULE}/${name}.json`;
    const file = files[key];
    if (!file) continue;
    const plan = JSON.parse(file.content) as PlanTobeFile;
    plan.tasks = plan.tasks.filter(task => !!task.failed);
    if (!plan.tasks.length && !plan.notes.length) delete files[key];
    else file.content = `${JSON.stringify(plan, null, 2)}\n`;
  }
  const before = planBytes();
  await appliedVersion();
  assert.equal(under('releases/').length, 0);
  const said = await implemented(true);
  assert.ok(said.includes(`"release":{"files":["l4/${MODULE}/releases/release-1.json"]`), said);
  assert.deepEqual([under('pipeline/'), under('pool/'), under('tobe/')], [[], [], [`${PROJECT}_4_${MODULE}/tobe/integration/shop--sold.defs.ts`]]);
  const release = releaseFile(1);
  assert.deepEqual([release.origin, release.confirmedBy, release.appliedBy, release.items.map(item => item.changeId)],
    ['version', 'someone', 'someone', ['rule:shelfRule']]);
  assert.deepEqual(release.before, { defs: release.before!.defs, plan: before });
  assert.deepEqual(Object.entries(release.before!.defs).filter(([path, source]) => defsBefore[path] !== source), []);
  assert.deepEqual(Object.keys(release.before!.defs).sort(), Object.keys(defsBefore));
  assert.deepEqual(release.tobe.frontend.tasks, [...everyScreen('changed rule:shelfRule'), { item: 'menu', do: 'change', why: 'changed in the plan' }]);
  assert.deepEqual(moduleTasks(), EMPTY);
  setModuleRoot(MODULE, null);
  assert.equal(listPlArtifacts(MODULE).some(path => path.startsWith('releases/')), false);
  // Repeating closes nothing and writes nothing.
  const done = snapshot();
  assert.match(await implemented(true), /^refused: l4\.implemented_nothing_to_close/);
  assert.equal(snapshot(), done);
  await appliedVersion(planRoot => put(`${planRoot}/rules.defs.ts`,
    `export const data = ${JSON.stringify({ schemaVersion: '2026-09-16-ns5-rules-v2', rules: { shelfRule: 'A shelf has a number.' } })} as const;\n`), 'Shelves again', 'Shelves it once more.');
  // The seal an undo goes back to does not hold what was closed.
  const sealed = under('pipeline/application/').map(key => files[key].content).join('');
  assert.deepEqual([sealed.includes('frontend_web.json'), sealed.includes('releases/release-1')], [true, false]);
});

const planNote = (subject: string) => ({
  subject, l4Names: [] as string[], l4Says: 'Nothing.', decided: 'Kept.', ifWrong: 'Little.', l4ShouldSay: 'More.', importance: 'could' as const,
});

void test('l4_p4_502 s2 a close with a note in tobe_ finishes, on a version and on a creation', async () => {
  await planned();
  await appliedVersion();
  const screens = tasksOf(MODULE, 'frontend');
  put(`${MODULE}/tobe_frontend_web.json`, { ...screens, notes: [planNote('covers')] });
  assert.match(await implemented(true), /"files":\["l4\/.*\/releases\/release-1\.json"\]/);
  assert.equal(has(`${MODULE}/tobe_frontend_web.json`), false);
  assert.match(files[`${PROJECT}_2_${MODULE}/improve.defs.ts`].content, /"subject": "covers"/);

  await created();
  put(`${MODULE}/tobe_backend.json`, { ...tasksOf(MODULE, 'backend'), notes: [planNote('server')] });
  assert.match(await implemented(true), /^implemented: .*"origin":"creation"/);
  assert.equal(tasksOf(MODULE, 'backend').notes.length, 0);
  assert.match(files[`${PROJECT}_1_${MODULE}/improve.defs.ts`].content, /"subject": "server"/);
});

void test('a version with no command is closed by /apply', async () => {
  await planned();
  const { command } = await version();
  assert.equal((await talk({}, command)).failure, '');
  assert.deepEqual((await apply()).release?.files, [`l4/${MODULE}/releases/release-1.json`]);
  assert.deepEqual([under('pipeline/'), under('pool/'), under('tobe/')], [[], [], []]);
});

void test('a release file that is not written, or not read back the same, deletes and empties nothing; the command again closes', async () => {
  for (const how of ['throw', 'truncate'] as const) {
    await planned();
    await appliedVersion();
    const mend = brokenReleases(how);
    const tasks = moduleTasks();
    assert.match(await implemented(true), how === 'throw' ? /"releaseNotClosed":"disk full/ : /"releaseNotClosed":"release\.write_not_verified/);
    mend();
    assert.deepEqual(moduleTasks(), tasks);
    assert.equal(under('pipeline/changes/').some(key => key.endsWith('/confirmation.json')), true, how);
    assert.equal(under('pool/l4/').length > 0, true, how);
    assert.deepEqual(logged(), [['module:release', 'warning', 'again', undefined]], how);
    assert.match(await implemented(false), /^pending: the applied version .* was not closed/);
    assert.match(await implemented(true), /^implemented: .*"release":\{"files"/);
    assert.deepEqual(logged(), [], how);
    assert.deepEqual([under('pipeline/'), under('pool/'), under('tobe/'), moduleTasks()], [[], [], [], EMPTY]);
    assert.equal(releaseFile(how === 'throw' ? 1 : 2).origin, 'version');
  }
});

void test('an Improve round that did not close cleans nothing and the answer says so', async () => {
  await planned();
  await appliedVersion();
  const said = await implemented(true, { closeImprove: async () => { throw new Error('round unreadable'); } });
  assert.match(said, /^implemented: .*"releaseNotClosed":"round unreadable\. Nothing more was cleaned/);
  assert.equal(under('releases/').length, 0);
  assert.equal(under('pipeline/changes/').length > 0, true);
});

const json5 = (name: string): Record<string, unknown> => JSON.parse(files[keyOf({ project: PROJECT, level: 5, folder: '', shortName: name.split('.')[0], extension: '.json' })].content) as Record<string, unknown>;

/** The defs of a layer and the code they ask for: nothing missing to the owner of the layer. */
function built(level: 1 | 2): void {
  if (level === 1) {
    const l5 = json5('project.json');
    put('project.json', { ...l5, modules: [{ moduleName: MODULE, backend: { backendControllers: 'controllers', routeKeys: [] } }] }, 5);
    return put(`${MODULE}/web/books.defs.ts`, 'defs', 1);
  }
  // A page of the plan with no def is a lack of the layer: every page of the plan is materialized.
  for (const { pageId } of frontendDef().pages) {
    for (const folder of ['shared', 'desktop/page11', 'mobile/page11']) put(`${MODULE}/web/${folder}/${pageId}.defs.ts`, 'defs', 2);
    for (const path of [`shared/${pageId}.ts`, `shared/${pageId}Dts.txt`, `desktop/page11/${pageId}.ts`, `mobile/page11/${pageId}.ts`]) put(`${MODULE}/web/${path}`, 'done', 2);
  }
}

/** What the defs commands leave when they end: each `tobe_` keeps only its failures, or goes away. */
async function defsDone(): Promise<void> {
  setModuleRoot(MODULE, null);
  await finishTobePlan(MODULE, 'l2', []);
  await finishTobePlan(MODULE, 'l1', []);
}

/** The creation of a module whose layers have their defs and were materialized. */
async function created(script: Script = {}): Promise<void> {
  await planned([1, 2], script);
  defs('module', { schemaVersion: '2026-09-10-ns5-module-v2', moduleName: MODULE, sourcePrompt: 'A town library.' });
  built(1);
  built(2);
  await defsDone();
}

void test('the creation of a materialized module closes: the tobe_ go to release-1, a failure stays, repeating writes nothing', async () => {
  await created({ l1: id => id === 'web.books.fix' ? cannot(id) : can(id) });
  put(`${MODULE}/pipeline/other/receipt.json`, {}, 4);
  const tasks = moduleTasks();
  const before = snapshot();
  assert.match(await implemented(false), /^pending: the creation .* can be closed\. With a failure, they stay in tobe_: operation:web\.books\.fix/);
  assert.equal(snapshot(), before);
  const said = await implemented(true);
  assert.match(said, /^implemented: .*"origin":"creation".*Files left in pipeline\//);
  assert.ok(said.includes(`l4/${MODULE}/pipeline/other/receipt.json`), said);
  const release = releaseFile(1);
  assert.deepEqual([release.origin, release.request, release.before, release.confirmedBy], ['creation', 'A town library.', null, 'someone']);
  assert.deepEqual([[release.tobe.frontend.tasks, release.tobe.frontend.notes], [release.tobe.backend.tasks, release.tobe.backend.notes]], tasks);
  assert.deepEqual([tasksOf(MODULE, 'frontend').tasks, tasksOf(MODULE, 'backend').tasks.map(task => task.item)], [[], ['operation:web.books.fix']]);
  assert.equal(under('pipeline/other/').length, 1);
  const done = snapshot();
  assert.match(await implemented(true), /^refused: l4\.implemented_nothing_to_close/);
  assert.equal(snapshot(), done);
});

type ModuleLogFixtureLine = Pick<ModuleLogLine, 'item' | 'type'>;

/** A log as its owner leaves it. */
function putLog(layer: ModuleLogLayer, lines: ModuleLogFixtureLine[], running: ModuleLog['running'] = []): void {
  const log: ModuleLog = {
    schemaVersion: MODULE_LOG_SCHEMA_VERSION, moduleName: MODULE, layer, running,
    lines: lines.map(line => ({
      ...line, id: `agent:${line.item}`, agent: 'agent', what: 'w', where: 'x', why: 'y', todo: 'again' as const, at: '2026-12-25T00:00:00.000Z',
    })),
  };
  put(`${MODULE}/${layer === 'l4' ? 'log' : `log_${layer}`}.json`, log);
}

const removeFile = (level: number, path: string): void => { delete files[`${PROJECT}_${level}_${MODULE}/${path}`]; };
const logOfLayer = (layer: 'log' | 'log_l1' | 'log_l2'): ModuleLog => json(`${MODULE}/${layer}.json`);
const answerOf = (said: string): { pending: number; lines: ModuleLogLine[] } =>
  JSON.parse(said.slice('implemented: '.length, said.lastIndexOf('}') + 1)) as { pending: number; lines: ModuleLogLine[] };

/** The two closes: of the creation, and of an applied version with the four live commands (the code is asked, nothing is injected). */
const CLOSES = [
  { name: 'creation', refused: /^refused: (l4\.implemented_not_finished: |l[12]\/|\[moduleLog\])/u, prepare: async () => { await created(); }, close: () => implemented(true) },
  {
    name: 'version', refused: /^refused: (l4\.implemented_not_ready: |l[12]\/|\[moduleLog\])/u,
    prepare: async () => {
      await planned();
      await appliedVersion();
      built(1);
      built(2);
      // The defs of the version are finished: no task without `failed`.
      for (const name of ['tobe_frontend_web', 'tobe_backend'] as const) {
        const key = `${PROJECT}_4_${MODULE}/${name}.json`;
        const file = files[key];
        if (!file) continue;
        const plan = JSON.parse(file.content) as PlanTobeFile;
        plan.tasks = plan.tasks.filter(task => !!task.failed);
        if (!plan.tasks.length && !plan.notes.length) delete files[key];
        else file.content = `${JSON.stringify(plan, null, 2)}\n`;
      }
    },
    close: () => implemented(true, { readiness: implementationReadiness }),
  },
] as const;

/** `spoil` makes the close refuse with `expected`, with nothing written. */
async function closeRefuses(spoil: () => void, expected: string): Promise<void> {
  for (const { name, refused: prefix, prepare, close } of CLOSES) {
    await prepare();
    spoil();
    const before = snapshot();
    const said = await close();
    assert.match(said, prefix, name);
    assert.ok(said.includes(expected), `${name}: ${said}`);
    assert.equal(snapshot(), before, name);
  }
}

/** `spoil` leaves the module closable, with these items pending. */
async function closesWith(spoil: () => void, items: string[], check: (name: string) => void = () => {}): Promise<void> {
  for (const { name, prepare, close } of CLOSES) {
    await prepare();
    spoil();
    const said = await close();
    assert.match(said, /^implemented: /u, `${name}: ${said}`);
    const answer = answerOf(said);
    assert.deepEqual([answer.pending, answer.lines.map(line => line.item).sort()], [items.length, [...items].sort()], name);
    assert.deepEqual(releaseFile(1).logs, { l4: has(`${MODULE}/log.json`) ? logOfLayer('log') : null,
      l2: has(`${MODULE}/log_l2.json`) ? logOfLayer('log_l2') : null, l1: has(`${MODULE}/log_l1.json`) ? logOfLayer('log_l1') : null }, name);
    check(name);
  }
}

void test('p4_462 s6 a running line or the folder of an agent refuses both closes and says what to run', async () => {
  for (const level of [1, 2] as const) {
    const run = { agent: `agentMaterializeL${level}`, command: '@@again', taskId: 't9', startedAt: '2026-12-25T00:00:00.000Z' };
    await closeRefuses(() => putLog(`l${level}`, [], [run]),
      `l${level} of ${MODULE}: agentMaterializeL${level} (task t9) is generating or stopped; run @@again`);
    for (const close of CLOSES) {
      await close.prepare();
      put(`${MODULE}/pipeline/agentMaterializeL${level}/pipeline.json`, {}, level);
      const said = await close.close();
      const expected = `l${level}/${MODULE}/pipeline/agentMaterializeL${level}/ is still there: it is generating or it stopped; run @@agentMaterializeL${level} `;
      assert.match(said, close.refused, close.name);
      assert.ok(said.includes(expected), `${close.name}: ${said}`);
    }
    // Only the creation names the folder of the defs: a version asks each of its commands. The server defs go
    // on by `/stage`: with no option they would design one route.
    const [creation] = CLOSES;
    await creation.prepare();
    put(`${MODULE}/pipeline/agentDefsL${level}/stages.json`, {}, level);
    const said = await creation.close();
    assert.ok(said.includes(`l${level}/${MODULE}/pipeline/agentDefsL${level}/ is still there: it is generating or it stopped; run @@agentDefsL${level} ${MODULE}${level === 1 ? ' /stage.' : '.'}`), said);
  }
});

void test('p4_462 s6 a layer with no defs refuses both closes', async () => {
  await closeRefuses(() => removeFile(1, 'web/books.defs.ts'), `l1/${MODULE}/ has no defs`);
  await closeRefuses(() => frontendDef().pages.forEach(({ pageId }) => ['shared', 'desktop/page11', 'mobile/page11']
    .forEach(folder => removeFile(2, `web/${folder}/${pageId}.defs.ts`))), `l2/${MODULE}/ has no defs`);
});

void test('p4_462 s6 an error of the question or a log that cannot be read refuses both closes, with the path', async () => {
  await closeRefuses(() => {
    put(`${MODULE}/journeys/aboutModule.defs.ts`, 'x');
    const journey = files[`${PROJECT}_4_${MODULE}/journeys/aboutModule.defs.ts`];
    journey.getValueInfo = async () => { throw new Error('no value'); };
    journey.getContent = async () => { throw new Error('content lost'); };
  }, `l2/${MODULE}/: content lost`);
  await closeRefuses(() => put(`${MODULE}/log_l1.json`, 'not json'), `log file is unreadable: l4/${MODULE}/log_l1.json`);
});

void test('p4_462 s6 what is missing and every log tells: closes with the pending of the logs', async () => {
  await closesWith(() => {
    removeFile(2, 'web/desktop/page11/books.ts');
    putLog('l2', [{ item: 'page:books', type: 'error' }, { item: 'help', type: 'warning' }]);
    putLog('l1', [{ item: 'operation:web.books.add', type: 'abend' }]);
  }, ['page:books', 'operation:web.books.add'], name => {
    // The planner of the L4 opens its log; the close adds no line of its own to it.
    assert.deepEqual(has(`${MODULE}/log.json`) ? logOfLayer('log').lines : [], [], name);
  });
});

void test('p4_462 s6 what is missing and no log tells, in a module with no log: an error line in the L4 log, and it closes', async () => {
  await closesWith(() => {
    removeFile(1, 'web/books.ts');
    removeFile(2, 'web/desktop/page11/books.ts');
  }, ['page:books', 'books'], name => {
    assert.deepEqual(logOfLayer('log').lines.map(line => [line.agent, line.item, line.type, line.todo, line.what]), [
      ['closeCheckL2', 'page:books', 'error', 'generator', 'Left incomplete: books desktop.'],
      ['closeCheckL1', 'books', 'error', 'generator', 'Left incomplete: books.'],
    ], name);
  });
});

void test('p4_462 s6 nothing missing and no error in the logs: closes ready, and an old line of the close leaves', async () => {
  await closesWith(() => putLog('l2', [{ item: 'help', type: 'warning' }]), []);
  await closesWith(() => {
    putLog('l4', []);
    const log = logOfLayer('log');
    log.lines.push({ id: 'closeCheckL1:books', agent: 'closeCheckL1', item: 'books', type: 'error', what: 'w', where: 'x', why: 'y', todo: 'generator', at: 'a' });
    put(`${MODULE}/log.json`, log);
  }, [], name => assert.deepEqual(logOfLayer('log').lines, [], name));
});

void test('l4_p4_502 the plan says the layers of a creation, not the tobe_: one the plan has nothing in is not asked', async () => {
  for (const level of [1, 2] as const) {
    await planned([level]);
    defs('module', { schemaVersion: '2026-09-10-ns5-module-v2', moduleName: MODULE });
    built(level);
    await defsDone();
    const name = level === 1 ? 'frontend_web' : 'backend';
    const empty = level === 1 ? { pages: [] } : { operations: [], tables: [] };
    put(`${MODULE}/${name}.json`, { ...json<Record<string, unknown>>(`${MODULE}/${name}.json`), ...empty });
    assert.match(await implemented(true), /^implemented: .*"origin":"creation"/, `l${level}`);
  }
});

void test('l4_p4_502 a task with no failure refuses the close of a creation by its name', async () => {
  await created();
  const task: PlanTask = { item: 'page:books', do: 'change', why: 'w' };
  put(`${MODULE}/tobe_frontend_web.json`, { ...tasksOf(MODULE, 'frontend'), tasks: [task] });
  const before = snapshot();
  assert.equal(await implemented(true), `refused: l4.implemented_not_finished: l2/${MODULE}: page:books (run @@agentDefsL2 ${MODULE}). Nothing was written.`);
  assert.equal(snapshot(), before);
});

void test('p4_462 a gap is compared with the log item by item: its path and name say nothing', async () => {
  await created();
  putLog('l1', [{ item: 'table:library_books', type: 'error' }, { item: 'books', type: 'error' }]);
  const path = `l1/${MODULE}/persistence/books.ts`;
  const gaps = [
    { name: 'BooksAdapter.save', path, reason: 'not generated', item: 'table:library_books' },
    // Its name and its file match a line and its item does not: it is another lack.
    { name: 'books', path: 'x', reason: 'not generated', item: 'operation:web.books.add' },
  ];
  const reading = await readClose(PROJECT, MODULE, [1], { moduleGaps: async () => gaps });
  assert.deepEqual(reading.unlogged[0].entries.map(entry => entry.item), ['operation:web.books.add']);
  assert.equal(reading.pending, 3);
});

void test('l4_p4_502 a creation close that stops after the version is written finishes on repeat, with one version', async () => {
  await created();
  put(`${MODULE}/tobe_backend.json`, { ...tasksOf(MODULE, 'backend'), notes: [planNote('server')] });
  const stor = (globalThis as unknown as { mls: { stor: { localStor: { setContent: (file: StorFile, value: { content: string }) => Promise<void> } } } }).mls.stor.localStor;
  const real = stor.setContent;
  stor.setContent = async (file, value) => {
    if (file.shortName === 'improve') throw new Error('disk full');
    return real(file, value);
  };
  assert.equal(await implemented(true), 'refused: disk full');
  stor.setContent = real;
  // The stop is before the notebook is written: the mock made the file before refusing its content.
  removeFile(1, 'improve.defs.ts');
  assert.equal(under('releases/').length, 1);
  assert.match(await implemented(true), /^implemented: .*"files":\["l4\/[^"]*release-1\.json"\]/);
  assert.equal(under('releases/').length, 1);
  assert.equal(has(`${MODULE}/tobe_backend.json`), false);
});

void test('a creation release that is not written empties nothing', async () => {
  await created();
  const tasks = moduleTasks();
  const mend = brokenReleases('throw');
  assert.equal(await implemented(true), 'refused: disk full');
  mend();
  assert.deepEqual(moduleTasks(), tasks);
  const cut = brokenReleases('truncate');
  assert.match(await implemented(true), /^refused: release\.write_not_verified/);
  cut();
  assert.match(await implemented(true), /^implemented: .*"origin":"creation".*release-2\.json/);
});

void test('a module of the previous way answers /implemented as before and nothing is touched', async () => {
  oldModule();
  const before = snapshot();
  assert.equal(await implemented(true), 'refused: l4.implemented_no_applied_change');
  assert.equal(snapshot(), before);
});

void test('a change that is open and not applied is not closed', async () => {
  await planned();
  await version(newRule);
  const before = snapshot();
  setModuleRoot(MODULE, null);
  assert.equal(await implemented(true), 'refused: l4.implemented_no_applied_change');
  assert.equal(snapshot(), before);
});

const FAILING: Script = { l1: id => id === 'web.books.fix' ? cannot(id) : can(id) };
const failedItems = (file: PlanTobeFile | ReleaseArchiveFile['tobe']['backend']): string[] => file.tasks.filter(task => task.failed).map(task => task.item);

/** The old failure is in `tobe_`, alone, and in the release; no note is left. */
function assertFailureKept(): void {
  assert.deepEqual(tasksOf(MODULE, 'backend').tasks.map(task => [task.item, !!task.failed]), [['operation:web.books.fix', true]]);
  assert.deepEqual([tasksOf(MODULE, 'frontend').tasks, tasksOf(MODULE, 'frontend').notes, tasksOf(MODULE, 'backend').notes], [[], [], []]);
  assert.deepEqual(failedItems(releaseFile(1).tobe.backend), ['operation:web.books.fix']);
}

async function failingVersion(edit?: (planRoot: string) => void): Promise<void> {
  await planned([1, 2], FAILING);
  const { command } = await version(edit);
  assert.equal((await talk(edit ? workScript(FAILING) : FAILING, command)).failure, '');
}

void test('closing a version keeps in tobe_ an old failure no change reaches, and the answer lists it', async () => {
  await failingVersion(newRule);
  assert.equal((await apply()).pendingCommands, 4);
  assert.match(await implemented(true), /"failed":\["operation:web\.books\.fix"\]/);
  assertFailureKept();
});

void test('the same with no command pending, closed by /apply', async () => {
  await failingVersion();
  const applied = await apply();
  assert.deepEqual([applied.pendingCommands, applied.release?.failed], [0, ['operation:web.books.fix']]);
  assertFailureKept();
});

void test('a close that stops after reducing the tobe_ and before deleting, repeated, writes no second release', async () => {
  await failingVersion(newRule);
  await apply();
  const stor = (globalThis as unknown as { mls: { stor: { localStor: { deleteFile: (file: StorFile) => Promise<void> } } } }).mls.stor.localStor;
  const real = stor.deleteFile;
  // Nothing of what the close deletes leaves; the completion before it still deletes its own.
  stor.deleteFile = async file => {
    if (new RegExp(`^${MODULE}/(pool|pipeline/(changes|releases))(/|$)`, 'u').test(file.folder)) throw new Error('interrupted');
    return real(file);
  };
  try { await implemented(true); } finally { stor.deleteFile = real; }
  assertFailureKept();
  assert.equal(under('pipeline/changes/').some(key => key.endsWith('/confirmation.json')), true);
  assert.match(await implemented(true), /"files":\["l4\/.*\/releases\/release-1\.json"\]/);
  assert.deepEqual([under('releases/'), under('pipeline/'), under('pool/')], [[`${PROJECT}_4_${MODULE}/releases/release-1.json`], [], []]);
  assertFailureKept();
});

void test('something of pool/ or tobe/ that does not leave keeps pipeline/ whole; the command again ends clean', async () => {
  const stor = (globalThis as unknown as { mls: { stor: { localStor: { deleteFile: (file: StorFile) => Promise<void> } } } }).mls.stor.localStor;
  for (const folder of ['pool', 'tobe']) {
    await planned();
    await appliedVersion();
    // Completed and nothing cleaned yet, so that `pipeline/` can be compared byte for byte.
    await implemented(true, { closeImprove: async () => { throw new Error('not yet'); } });
    put(`${MODULE}/${folder}/left.json`, {});
    const pipeline = (): unknown[] => under('pipeline/').map(key => [key, files[key].content]);
    const before = pipeline();
    const real = stor.deleteFile;
    stor.deleteFile = async file => {
      if (file.shortName === 'left') throw new Error('locked');
      return real(file);
    };
    let said = '';
    try { said = await implemented(true); } finally { stor.deleteFile = real; }
    assert.ok(said.includes(`"stayed":["l4/${MODULE}/${folder}/left.json"]`), said);
    assert.ok(said.includes(`"repeat":"@@agentPlannerL4 ${MODULE} /implemented /confirm"`), said);
    assert.deepEqual(pipeline(), before, folder);
    const again = await implemented(true);
    assert.equal(again.includes('"repeat"'), false, again);
    assert.deepEqual([under('pipeline/'), under('pool/'), under('tobe/'), under('releases/')],
      [[], [], [], [`${PROJECT}_4_${MODULE}/releases/release-1.json`]]);
  }
});

void test('a grant of an actor that does none of the screens reaches no screen, answer or table', async () => {
  await planned();
  const { command, root } = await version(planRoot => defs(`${planRoot.slice(MODULE.length + 1)}/access`, {
    actors: [{ actorId: 'librarian' }, { actorId: 'reader' }],
    grants: [
      { grantId: 'keep', actorRef: 'librarian', entityRefs: ['Book', 'Shelf'], dataScope: { mode: 'organization' }, disclosure: { mode: 'fullRecord' } },
      { grantId: 'browse', actorRef: 'reader', entityRefs: ['Book', 'Shelf'], dataScope: { mode: 'organization' }, disclosure: { mode: 'fullRecord' } },
    ],
  }));
  const engine = await talk({ l1: id => offered(id) }, command);
  assert.equal(engine.failure, '');
  const changes = engine.asked['l2/frontend20/changes-1.json'] as { items: { changeId: string }[] };
  assert.deepEqual(changes.items.map(item => item.changeId), ['grant:browse']);
  assert.deepEqual([tasksOf(root, 'frontend').tasks, tasksOf(root, 'backend').tasks], [everyScreen('added grant:browse'), [{ item: 'server', do: 'change', why: 'added grant:browse' }]]);
});

function registerL4(): void {
  defs('journeys/index', { journeys: [{ journeyId: 'lending' }, { journeyId: 'settingsLibrarian' }] });
  defs('journeys/settingsLibrarian', {
    journeyId: 'settingsLibrarian', group: 'settings',
    business: { actorRef: 'librarian', steps: [{ stepId: 'keepShelf', kind: 'crud', entity: 'Shelf', title: 'Shelves' }] },
  });
  defs('ontology/Shelf', {
    schemaVersion: '2026-09-17-ns5-ontology-v3.1', entityId: 'Shelf', kind: 'entity', title: 'Shelf', displayField: 'name',
    storage: { target: 'moduleDatabase', table: 'shelf' }, relationships: {}, capabilities: { 'read.byId': 'Reads.' },
    record: { fields: { id: { type: 'uuid', derived: true }, name: { type: 'string', required: true },
      labels: { type: 'object', collection: true, required: true, fields: { text: { type: 'string' } } } } },
  });
}

function settingsPage(): Draft {
  return page('settings', [], {
    registers: [{ entity: 'Shelf', title: 'Shelves', singular: 'Shelf', explain: 'Keeps.', confirm: 'Sure?' }],
  });
}

void test('registers: written by code in backend.json, with a line in the log for what stayed out', async () => {
  reset();
  registerL4();
  const engine = await talk({ l2: { 1: { plan: { ...plan(...FIRST.pages, settingsPage()), withoutScreen: [] } } } });
  assert.equal(engine.failure, '');
  const backend = json<{ registers: { entity: string; pageId: string; rules: unknown[] }[] }>(`${MODULE}/backend.json`);
  assert.deepEqual(backend.registers.map(row => [row.entity, row.pageId, row.rules]), [['Shelf', 'settings', []]]);
  // The backend side of this test says nothing of the rules.
  assert.match(lastStatus(engine), /without an answer: register:Shelf/);
  const log = json<ModuleLog>(`${MODULE}/log.json`);
  assert.deepEqual(log.lines.map(line => [line.item, line.type, line.todo]), [['register:Shelf', 'error', 'again']]);
  assert.match(log.lines[0].why, /objectList: Shelf\.labels\nrules: noAnswer/);
  // The field that stayed out is named.
  assert.match((log.lines[0] as { what: string }).what, /^labels: /);
  // Nothing to send again: `/l4files` refuses a module that is ready.
  assert.equal(log.lines[0].command, undefined);
});

void test('/apply writes in the log of the module the register lines of the plan that became the one of it', async () => {
  reset();
  registerL4();
  assert.equal((await talk({ l2: { 1: { plan: { ...plan(...FIRST.pages, settingsPage()), withoutScreen: [] } } } })).failure, '');
  delete files[`${PROJECT}_4_${MODULE}/log.json`];
  const said = await plApplyText(MODULE, {
    ownerId: 'u', project: PROJECT, approveImprove: async () => undefined as never, apply: async () => ({}) as never,
  });
  assert.equal(said, `applied: {"moduleName":"${MODULE}"}`);
  assert.deepEqual(logged().map(row => row.slice(0, 2)), [['register:Shelf', 'error']]);
  assert.match(logOf().lines[0].why, /objectList: Shelf\.labels\n/);
});

void test('a refused entry does not touch the log of the module', async () => {
  reset();
  assert.equal((await talk()).failure, '');
  await openLog({ project: PROJECT, moduleName: MODULE, layer: 'l4', agent: 'agentPlannerL4', taskId: 'task-9', command: 'x', clear: [] });
  await addLogLines(PROJECT, MODULE, 'l4', [{ type: 'error', agent: 'agentPlannerL4', item: 'page:books', what: 'w', where: 'f', why: 'y', todo: 'again' }]);
  await closeLog(PROJECT, MODULE, 'l4', 'task-9');
  const before = files[`${PROJECT}_4_${MODULE}/log.json`];
  delete files[`${PROJECT}_2_agentPlannerL2/agentPlannerL2.ts`];
  const engine = await talk();
  assert.equal(files[`${PROJECT}_4_${MODULE}/log.json`], before, engine.failure);
});

void test('a work of the day with no screen is a line of the ready module, and a version goes on with it', async () => {
  const work: [string, string, string][] = [['lendBook', 'update', 'Book']];
  reset();
  defs('journeys/index', { journeys: [{ journeyId: 'lending' }, { journeyId: 'settingsLibrarian' }, { journeyId: 'returning' }] });
  journey('returning', work);
  defs('journeys/settingsLibrarian', {
    journeyId: 'settingsLibrarian', group: 'settings',
    business: { actorRef: 'librarian', steps: [{ stepId: 'keepShelf', kind: 'crud', entity: 'Shelf', title: 'Shelves' }] },
  });
  const engine = await talk();
  assert.equal(engine.failure, '');
  const line = logOf().lines.find(row => row.item.includes('L4PLAN_WORK_JOURNEY'));
  assert.deepEqual([line?.type, line?.why], ['error', 'L4PLAN_WORK_JOURNEY journeys.returning'], JSON.stringify(logged()));
});

void test('a version whose plan is reproved says it first, /apply refuses it, the module stays, and it can be asked again', async () => {
  await planned();
  const { command } = await version(newRule);
  const untouched = moduleOnly();
  const apply = () => plApplyText(MODULE, { ownerId: 'u', project: PROJECT, approveImprove: async () => undefined as never });

  const reproved = await talk({ l1: id => ({ ...offered(id), basis: ['rules.none'] }) }, command);
  assert.match(reproved.failure, /^The plan of this version did not pass the check.*Ask again\. .*L4PLAN_UNKNOWN_BASIS/);
  assert.match(await apply(), /^refused:/);
  assert.equal(moduleOnly(), untouched);

  const stopped = await talk({ l2: { 1: { plan: WHOLE } }, run: async side => side === 'l1' ? 'fail' : false }, command);
  assert.equal(stopped.failure, 'task failed: step answer20');
  assert.match(await apply(), /^refused:/);
  assert.equal(moduleOnly(), untouched);

  const again = await talk({ l1: id => offered(id) }, command);
  assert.equal(again.failure, '');
  assert.match(await apply(), /^applied:/);
});

void test('a built register with a line of its own does not hush what else of it has no place', async () => {
  reset();
  registerL4();
  defs('ontology/Shelf', {
    schemaVersion: '2026-09-17-ns5-ontology-v3.1', entityId: 'Shelf', kind: 'entity', title: 'Shelf', displayField: 'name',
    storage: { target: 'moduleDatabase', table: 'shelf' }, relationships: {}, capabilities: { 'read.byId': 'Reads.' },
    record: { fields: { id: { type: 'uuid', derived: true }, name: { type: 'string', required: true },
      labels: { type: 'object', collection: true, fields: { text: { type: 'string' } } } } },
    transitions: [{ transitionId: 'archive', from: ['open'], to: 'archived', by: ['librarian'], description: 'Archives.' }],
  });
  const engine = await talk({ l2: { 1: { plan: { ...plan(...FIRST.pages, settingsPage()), withoutScreen: [] } } } });
  assert.equal(engine.failure, '');
  const items = logOf().lines.map(line => line.item);
  assert.ok(items.includes('register:Shelf') && items.includes('module:L4PLAN_NO_PLACE:Shelf.archive'), items.join(', '));
});


void test('what the cut leaves broken is checked once and said: the screen taken out and what now lacks it', async () => {
  reset();
  registerL4();
  const wrong = { ...settingsPage(), actors: ['nobody'] };
  const engine = await talk({ l2: { 1: { plan: { ...plan(...FIRST.pages, wrong), withoutScreen: [] } } } });
  assert.equal(engine.failure, '');
  assert.deepEqual(frontendDef().pages.map(row => row.pageId), ['books', 'loans']);
  const lines = logOf().lines;
  assert.equal(lines.find(line => line.item === 'page:settings')?.type, 'error');
  const lacking = lines.find(line => line.item === 'navigation');
  assert.equal(lacking?.type, 'error', JSON.stringify(logged()));
  assert.match(lacking!.why, /L4PLAN_SETTINGS_PAGE pages/);
});

void test('a screen of before that is kept and no longer serves has that added to its line', async () => {
  reset();
  assert.equal((await talk()).failure, '');
  // The L4 changed: a book is no longer corrected, and the new `books` screen is refused.
  const file = files[`${PROJECT}_4_${MODULE}/ontology/Book.defs.ts`];
  file.content = file.content.replace(/\s*"update": "Does it\.",?/, '').replace(/,(\s*\})/g, '$1');
  const engine = await talk({ l2: { 1: { plan: plan(page('books', ['add'], { actors: ['nobody'] }), page('loans', ['lend'])) } } });
  assert.equal(engine.failure, '');
  const books = logOf().lines.filter(line => line.item === 'page:books');
  assert.equal(books.length, 1, JSON.stringify(logged()));
  assert.match(books[0].why, /L4PLAN_UNKNOWN_ACTOR pages\[books\]/);
  assert.match(books[0].why, /L4PLAN_UNKNOWN_FROM pages\[books\]/);
});

void test('p4_464 a field the platform requires and the L4 lacks is an error of the L4', async () => {
  await planned();
  defs('module', { schemaVersion: '2026-09-10-ns5-module-v2', moduleName: MODULE });
  await logRegisters(MODULE, [{ entity: 'Member', reason: 'platformField', field: 'Member.details.person.privacyConsent', required: true }], [], new Set());
  const line = json<{ lines: Array<{ item: string; type: string; todo: string }> }>(`${MODULE}/log.json`).lines.find(row => row.item === 'register:Member')!;
  assert.deepEqual([line.type, line.todo], ['error', 'l4']);
});

void test('l4_p4_497 s3: a version with a change asks both effort agents, joins the lists and then drops the files', async () => {
  await planned();
  const { command, root } = await version(newRule);
  const engine = await talk({}, command);
  assert.equal(engine.failure, '');
  assert.deepEqual(sequence(engine), ['frontend20', 'answer20', 'effort-l2', 'effort-l1']);
  assert.deepEqual(engine.calls.at(-1)?.args, { moduleName: MODULE, effort: true, candidate: root });
  assert.deepEqual(tasksOf(root, 'frontend').tasks.map(task => task.item), ['page:books', 'page:loans', 'page:shelves']);
  assert.deepEqual(tasksOf(root, 'backend').tasks.map(task => task.item), ['server']);
  const effort = json<ChangeEffortFile>(`${root}/pool/l4/changeEffort.json`);
  assert.equal(effort.lists?.l1.items[0].item, 'server');
  assert.equal(effort.lists?.l2.all, true);
  assert.match(lastStatus(engine), /Screens: every screen \(3\)/);
  assert.match(lastStatus(engine), /Server: the whole server/);
  assert.equal(has(`${MODULE}/tobe/effortTest.json`), false);
  assert.equal(has(`${root}/pool/l2/effortList.json`) || has(`${root}/pool/l1/effortList.json`), false);
});

void test('l4_p4_497 s3: a creation and a version with no change call neither effort agent', async () => {
  reset();
  const created = await talk();
  assert.equal(created.failure, '');
  assert.deepEqual(sequence(created), ['frontend20', 'answer20']);
  await planned();
  const { command } = await version();
  const same = await talk({}, command);
  assert.equal(same.failure, '');
  assert.deepEqual(sequence(same), ['frontend20', 'answer20']);
});

void test('l4_p4_497 s3: a test file puts page tasks in place of the server tasks and is deleted after the effort', async () => {
  await planned();
  put(`${MODULE}/tobe/effortTest.json`, { l2: ['page:books'], l1: ['page:books'] });
  const { command, root } = await version(newRule);
  const engine = await talk({}, command);
  assert.equal(engine.failure, '');
  assert.deepEqual(tasksOf(root, 'frontend').tasks.map(task => `${task.do} ${task.item}`), ['change page:books']);
  assert.deepEqual(tasksOf(root, 'backend').tasks.map(task => task.item), ['page:books']);
  assert.equal(has(`${MODULE}/tobe/effortTest.json`), false);
  assert.match(lastStatus(engine), /test file .* left out: page:loans, page:shelves/);
});

void test('l4_p4_497 s3: a close task with failed keeps it on the list item, or stays when the list has no such item', async () => {
  await planned();
  put(`${MODULE}/tobe_frontend_web.json`, {
    schemaVersion: TOBE_PLAN_SCHEMA_VERSION, moduleName: MODULE, notes: [],
    tasks: [{ item: 'page:books', do: 'change', why: 'open', failed: 'still open' }],
  });
  put(`${MODULE}/tobe/effortTest.json`, { l2: ['page:books', 'page:gone'], l1: ['page:books'] });
  const { command, root } = await version(newRule);
  const engine = await talk({ l1: id => id === 'web.books.fix' ? cannot(id) : can(id) }, command);
  assert.equal(engine.failure, '');
  assert.equal(tasksOf(root, 'frontend').tasks.find(task => task.item === 'page:books')?.failed, 'still open');
  assert.match(tasksOf(root, 'backend').tasks.find(task => task.item === 'operation:web.books.fix')?.failed ?? '', /web\.books\.fix/);
  assert.equal(tasksOf(root, 'backend').tasks.some(task => task.item === 'server'), false);
});

void test('l4_p4_497 s3: an effort step that fails, or that ends with no file, leaves no plan in the version', async () => {
  for (const effort of ['fail', 'skip'] as const) {
    await planned();
    const { command, root } = await version(newRule);
    const before = moduleOnly();
    const engine = await talk({ effort: () => effort }, command);
    assert.equal(moduleOnly(), before);
    if (effort === 'fail') assert.equal(engine.failure, 'task failed: step effort-l2');
    else {
      assert.match(engine.failure, /cannot read/);
      assert.equal(has(`${root}/frontend_web.json`), false);
      assert.equal(has(`${MODULE}/tobe/effortTest.json`), false);
    }
  }
});

void test('l4_p4_497 s3: a missing effort agent, or an effortTest that cannot be read, refuses before the first step', async () => {
  await planned();
  delete files[`${PROJECT}_2_agentEffortL1/agentEffortL1.ts`];
  const { command } = await version(newRule);
  await refused(command, /agentEffortL1 not available in this project: a version needs both effort agents/);

  await planned();
  put(`${MODULE}/tobe/effortTest.json`, { l2: [] });
  const again = await version(newRule);
  await refused(again.command, /effortTest\.json is missing 'l1'/);

  await planned();
  put(`${MODULE}/tobe/effortTest.json`, '{');
  const broken = await version(newRule);
  await refused(broken.command, /cannot read l4\/townLibrary\/tobe\/effortTest\.json/);
});

void test('l4_p4_497 s3: the list of a run that died is not read in the repeat', async () => {
  await planned();
  const { command, root } = await version(newRule);
  const died = await talk({ effort: side => (side === 'l1' ? 'fail' : undefined) }, command);
  assert.equal(died.failure, 'task failed: step effort-l1');
  assert.equal(has(`${root}/pool/l2/effortList.json`), true);
  setModuleRoot(MODULE, null);
  const again = await talk({ effort: side => (side === 'l2' ? 'skip' : undefined) }, command);
  assert.match(again.failure, /cannot read .*effortList\.json/);
  assert.equal(has(`${root}/frontend_web.json`), false);
});
