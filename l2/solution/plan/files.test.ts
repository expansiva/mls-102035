/// <mls fileReference="_102035_/l2/solution/plan/files.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import test from 'node:test';

import * as fs from '/_102035_/l2/solution/fs.js';
import { readImproveNotes } from '/_102035_/l2/solution/improve/notes.js';
import * as plan from '/_102035_/l2/solution/plan/files.js';
import { readEffortVersion } from '/_102035_/l2/solution/plan/effortList.js';
import {
  BACKEND_PLAN_SCHEMA_VERSION,
  FRONTEND_PLAN_SCHEMA_VERSION,
  TOBE_PLAN_SCHEMA_VERSION,
  type BackendPlanFile,
  type FrontendPlanFile,
  type PlanAction,
  type PlanAnswer,
  type PlanConversationEnd,
  type PlanPageDraft,
  type PlanTask,
  type TobeBackendFile,
  type TobeFrontendFile,
} from '/_102035_/l2/solution/plan/types.js';

const PROJECT = 109999;
const MODULE = 'toolClub';
const FOUR = ['frontend_web', 'backend', 'tobe_frontend_web', 'tobe_backend'];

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
const written: string[] = [];
const deleted: string[] = [];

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

/** The write that fails, by the name of the file, to stop a closing in the middle. */
let breakAt = '';

(globalThis as unknown as { mls: unknown }).mls = {
  actualProject: PROJECT,
  events: { addEventListener() {}, removeEventListener() {}, dispatch() {}, fireFileAction() {} },
  stor: {
    files,
    getKeyToFile: keyOf,
    addOrUpdateFile: async (info: Info) => storFile(info, ''),
    localStor: {
      setContent: async (file: StorFile, value: { content: string }) => {
        if (file.shortName === breakAt) throw new Error('disk full');
        written.push(file.shortName);
        file.content = value.content;
      },
      deleteFile: async (file: StorFile) => {
        deleted.push(`${file.folder}/${file.shortName}${file.extension}`);
        delete files[keyOf(file)];
      },
    },
  },
};

function put(path: string, content: unknown): void {
  const slash = path.lastIndexOf('/');
  const name = path.slice(slash + 1);
  const dot = name.indexOf('.');
  storFile(
    { project: PROJECT, level: 4, folder: path.slice(0, slash), shortName: name.slice(0, dot), extension: name.slice(dot) },
    typeof content === 'string' ? content : JSON.stringify(content),
  );
}

const has = (path: string): boolean => Object.keys(files).includes(`${PROJECT}_4_${path}`);
const content = (name: string): string => files[`${PROJECT}_4_${MODULE}/${name}.json`].content;
const four = (): string[] => FOUR.map(content);

/** Two settings journeys, one for each who keeps a table, and one of the business. */
function putJourneys(): void {
  const defs = (path: string, value: unknown): void =>
    put(`${MODULE}/journeys/${path}.defs.ts`, `export const data = ${JSON.stringify(value, null, 2)} as const;\n`);
  const journey = (journeyId: string, actorRef: string, steps: string[], extra: Record<string, unknown> = {}): void =>
    defs(journeyId, { journeyId, ...extra, business: { actorRef, steps: steps.map(stepId => ({ stepId })) } });
  defs('index', { journeys: ['lendTool', 'settingsCoordinator', 'settingsClerk'].map(journeyId => ({ journeyId })) });
  journey('lendTool', 'clerk', ['pick', 'lend']);
  journey('settingsCoordinator', 'coordinator', ['seeTools', 'retireTool'], {
    group: 'settings', tables: [{ entity: 'Tool', maintenance: 'CRUD' }],
  });
  journey('settingsClerk', 'clerk', ['seeMembers'], {
    group: 'settings', tables: [{ entity: 'Member', maintenance: 'CRUD' }],
  });
}

function reset(): void {
  for (const key of Object.keys(files)) delete files[key];
  written.length = 0;
  deleted.length = 0;
  breakAt = '';
  fs.setModuleRoot(MODULE, null);
  putJourneys();
}

function action(actionId: string, step: string, more: Partial<PlanAction> = {}): PlanAction {
  return { actionId, kind: 'do', steps: [step], from: ['Tool.update'], informs: [], ...more };
}

function screen(pageId: string, actors: string[], does: PlanAction[], shows: PlanPageDraft['shows'] = []): PlanPageDraft {
  return { pageId, label: pageId, icon: 'wrench', actors, explain: { short: 'What for.', more: 'When.' }, shows, does };
}

/** As the screen side writes a page: every field of the strict tool, the empty ones included. */
const toolSettings = (): PlanPageDraft => screen('settingsCoordinator', ['coordinator'], [
  action('listTools', 'settingsCoordinator.seeTools', {
    kind: 'see', from: ['Tool.locate.byText'], order: [], detail: '',
    informs: [{ what: '', field: 'Tool.name', required: false }, { what: 'A period', field: null, required: false }],
  }),
  action('retireTool', 'settingsCoordinator.retireTool', { detail: 'Also the ones out of use.', order: ['Tool.name'] }),
], [
  { entity: 'Tool', fields: ['Tool.name'] },
  { entity: 'Loan', fields: ['Loan.dueDate'] },
]);

const memberSettings = (): PlanPageDraft => screen('settingsClerk', ['clerk'], [
  action('listMembers', 'settingsClerk.seeMembers', { kind: 'see', from: ['Member.locate.users'] }),
], [
  { entity: 'Member', fields: ['Member.name'] },
  // Kept by the coordinator, not by the clerk: no mark here.
  { entity: 'Tool', fields: ['Tool.name'] },
]);

const settings = (): PlanPageDraft[] => [toolSettings(), memberSettings()];

const loans = (): PlanPageDraft => screen('loans', ['clerk'], [action('lend', 'lendTool.lend', { from: ['Loan.create'] })],
  [{ entity: 'Tool', maintenance: 'CRUD', fields: ['Tool.name'] }]);

function can(answerId: string, more: Partial<PlanAnswer> = {}): PlanAnswer {
  return { answerId, kind: 'do', answer: 'can', basis: [], does: '', reads: [], writes: ['Tool'], ...more } as PlanAnswer;
}

const IDS = ['web.loans.lend', 'web.settingsCoordinator.listTools', 'web.settingsCoordinator.retireTool', 'web.settingsClerk.listMembers'];

function ending(more: Partial<PlanConversationEnd> = {}): PlanConversationEnd {
  return {
    moduleName: MODULE,
    screens: { frontend: 'web', pages: [loans(), ...settings()], withoutScreen: [{ from: 'Loan.delete', why: 'Kept.' }] },
    notes: [],
    answers: IDS.map(id => can(id)),
    tables: [{ entity: 'Loan' }, { entity: 'Tool' }],
    unanswered: [],
    ...more,
  };
}

const note = (subject: string) =>
  ({ subject, l4Names: [], l4Says: 'Nothing.', decided: 'Kept.', ifWrong: 'Little.', l4ShouldSay: 'More.', importance: 'could' as const });

const tasksOf = (file: TobeFrontendFile | TobeBackendFile | null) => (file?.tasks ?? []).map(task => `${task.do} ${task.item}`);

void test('each of the four files goes and comes back as written', async () => {
  reset();
  const frontend: FrontendPlanFile = {
    schemaVersion: FRONTEND_PLAN_SCHEMA_VERSION, moduleName: MODULE, frontend: 'web',
    pages: [{ ...loans(), contract: 'l2/toolClub/web/contracts/loans.defs.ts' }], withoutScreen: [{ from: 'Loan.delete', why: 'Kept.' }],
  };
  const backend: BackendPlanFile = {
    schemaVersion: BACKEND_PLAN_SCHEMA_VERSION, moduleName: MODULE,
    operations: [{ operationId: 'web.loans.lend', kind: 'do', basis: [], does: '', reads: [], writes: ['Loan'] }],
    tables: [{ entity: 'Loan' }],
  };
  const tobeFrontend: TobeFrontendFile = {
    schemaVersion: TOBE_PLAN_SCHEMA_VERSION, moduleName: MODULE,
    tasks: [{ item: 'page:loans', do: 'create', why: 'new in the plan' }], notes: [note('screens')],
  };
  const tobeBackend: TobeBackendFile = {
    schemaVersion: TOBE_PLAN_SCHEMA_VERSION, moduleName: MODULE,
    tasks: [{ item: 'table:Loan', do: 'change', why: 'changed field:Loan.note', failed: 'no column type' }],
    notes: [{ ...note('backend'), item: 'operation:web.loans.lend' }],
  };
  await plan.writeFrontendPlan(frontend);
  await plan.writeBackendPlan(backend);
  await plan.writeTobeFrontendPlan(tobeFrontend);
  await plan.writeTobeBackendPlan(tobeBackend);

  assert.deepEqual(await plan.readFrontendPlan(MODULE), frontend);
  assert.deepEqual(await plan.readBackendPlan(MODULE), backend);
  assert.deepEqual(await plan.readTobeFrontendPlan(MODULE), tobeFrontend);
  assert.deepEqual(await plan.readTobeBackendPlan(MODULE), tobeBackend);
  for (const name of FOUR) assert.equal(has(`${MODULE}/${name}.json`), true, name);
});

void test('a backend.json of this version that still writes refuses on an operation is read', async () => {
  reset();
  put(`${MODULE}/backend.json`, {
    schemaVersion: BACKEND_PLAN_SCHEMA_VERSION,
    moduleName: MODULE,
    operations: [{
      operationId: 'web.loans.lend', kind: 'do', basis: ['rules.oneAtATime'], does: '',
      refuses: [{ when: 'The tool is out', says: 'It is out.' }],
      reads: [], writes: ['Loan'],
    }],
    tables: [{ entity: 'Loan' }],
  });
  assert.deepEqual((await plan.readBackendPlan(MODULE))?.operations[0], {
    operationId: 'web.loans.lend', kind: 'do', basis: ['rules.oneAtATime'], does: '',
    refuses: [{ when: 'The tool is out', says: 'It is out.' }],
    reads: [], writes: ['Loan'],
  });
});

void test('writing a tobe_ with no task and no note deletes it', async () => {
  reset();
  const empty: TobeFrontendFile = { schemaVersion: TOBE_PLAN_SCHEMA_VERSION, moduleName: MODULE, tasks: [], notes: [] };
  await plan.writeTobeFrontendPlan({ ...empty, tasks: [{ item: 'menu', do: 'change', why: 'changed in the plan' }] });
  await plan.writeTobeFrontendPlan(empty);
  await plan.writeTobeBackendPlan(empty);
  assert.equal(await plan.readTobeFrontendPlan(MODULE), null);
  assert.equal(await plan.readTobeBackendPlan(MODULE), null);
  assert.deepEqual(deleted, [`${MODULE}/tobe_frontend_web.json`]);
});

void test('a file that is not there is null; one that cannot be read is an error with its name', async () => {
  reset();
  assert.equal(await plan.readTobeFrontendPlan(MODULE), null);
  const tobe = { schemaVersion: TOBE_PLAN_SCHEMA_VERSION, moduleName: MODULE, tasks: [], notes: [] };
  const broken: [string, RegExp][] = [
    ['', /cannot read l4\/toolClub\/tobe_frontend_web\.json/],
    ['{ "tasks": [', /tobe_frontend_web\.json/],
    ['{}', /schemaVersion/],
    [JSON.stringify({ ...tobe, tasks: {} }), /'tasks' is not a list/],
    [JSON.stringify({ ...tobe, notes: undefined }), /'notes' is not a list/],
    [JSON.stringify({ ...tobe, tasks: [{ do: 'create' }] }), /without 'item'/],
    [JSON.stringify({ ...tobe, tasks: [{ item: 'page:loans', do: 'new' }] }), /'page:loans' has no valid 'do'/],
  ];
  for (const [text, expected] of broken) {
    put(`${MODULE}/tobe_frontend_web.json`, text);
    await assert.rejects(plan.readTobeFrontendPlan(MODULE), expected);
  }
  put(`${MODULE}/frontend_web.json`, { schemaVersion: '2026-12-22-frontend-v1', moduleName: MODULE, frontend: 'web', pages: [], withoutScreen: [] });
  await assert.rejects(plan.readFrontendPlan(MODULE), /schemaVersion must be '2026-12-23-frontend-v2'/);
  put(`${MODULE}/backend.json`, { schemaVersion: BACKEND_PLAN_SCHEMA_VERSION, moduleName: MODULE, answers: [], tables: [] });
  await assert.rejects(plan.readBackendPlan(MODULE), /'operations' is not a list/);
});

void test('a /candidate root is respected, and usesL4Files sees any of the four or no menu in the pool', async () => {
  reset();
  assert.equal(plan.usesL4Files(MODULE), true);
  put(`${MODULE}/pool/l2/web/menu.json`, {});
  assert.equal(plan.usesL4Files(MODULE), false);
  const root = `${MODULE}/candidate`;
  fs.setModuleRoot(MODULE, root);
  const empty: TobeFrontendFile = { schemaVersion: TOBE_PLAN_SCHEMA_VERSION, moduleName: MODULE, tasks: [], notes: [] };
  await plan.writeTobeFrontendPlan({ ...empty, tasks: [{ item: 'menu', do: 'change', why: 'changed in the plan' }] });
  assert.equal(has(`${root}/tobe_frontend_web.json`), true);
  assert.equal(has(`${MODULE}/tobe_frontend_web.json`), false);
  assert.equal(plan.usesL4Files(MODULE), true);
  await plan.writeTobeFrontendPlan(empty);
  assert.equal(has(`${root}/tobe_frontend_web.json`), false);
  assert.deepEqual(deleted, [`${root}/tobe_frontend_web.json`]);
  fs.setModuleRoot(MODULE, null);
  assert.equal(await plan.readTobeFrontendPlan(MODULE), null);
});

void test('closing writes the two tobe_ first, then the two definitions, and every item is to create', async () => {
  reset();
  await plan.writeClosedPlan(ending({ notes: [note('screens')], answers: [can(IDS[0], { notes: [note('one')] }), can(IDS[1]), can(IDS[2]), can(IDS[3])] }));
  // The host writes a new file twice: once to create it.
  assert.deepEqual(written.filter((name, index) => name !== written[index - 1]), ['tobe_frontend_web', 'tobe_backend', 'frontend_web', 'backend']);

  const frontend = (await plan.readFrontendPlan(MODULE))!;
  assert.deepEqual(frontend.pages.map(page => [page.pageId, page.contract]), [
    ['loans', 'l2/toolClub/web/contracts/loans.defs.ts'],
    ['settingsCoordinator', 'l2/toolClub/web/contracts/settingsCoordinator.defs.ts'],
    ['settingsClerk', 'l2/toolClub/web/contracts/settingsClerk.defs.ts'],
  ]);
  // The mark is of the settings pages only, whatever a draft said, and the empties are gone.
  assert.deepEqual(frontend.pages[0].shows, [{ entity: 'Tool', fields: ['Tool.name'] }]);
  assert.deepEqual(frontend.pages[1].shows, [
    { entity: 'Tool', maintenance: 'CRUD', fields: ['Tool.name'] },
    { entity: 'Loan', fields: ['Loan.dueDate'] },
  ]);
  assert.deepEqual(frontend.pages[2].shows, [
    { entity: 'Member', maintenance: 'CRUD', fields: ['Member.name'] },
    { entity: 'Tool', fields: ['Tool.name'] },
  ]);
  assert.deepEqual(frontend.pages[1].does[0], {
    actionId: 'listTools', kind: 'see', steps: ['settingsCoordinator.seeTools'], from: ['Tool.locate.byText'],
    informs: [{ field: 'Tool.name', required: false }, { what: 'A period', field: null, required: false }],
  });
  assert.equal(frontend.pages[1].does[1].detail, 'Also the ones out of use.');
  assert.deepEqual(frontend.pages[1].does[1].order, ['Tool.name']);

  const backend = (await plan.readBackendPlan(MODULE))!;
  assert.deepEqual(backend.operations[0], { operationId: IDS[0], kind: 'do', basis: [], does: '', reads: [], writes: ['Tool'] });
  const tobeFrontend = await plan.readTobeFrontendPlan(MODULE);
  const tobeBackend = await plan.readTobeBackendPlan(MODULE);
  assert.deepEqual(tasksOf(tobeFrontend), ['create page:loans', 'create page:settingsCoordinator', 'create page:settingsClerk']);
  assert.deepEqual(tasksOf(tobeBackend), [...IDS.map(id => `create operation:${id}`), 'create table:Loan', 'create table:Tool']);
  assert.deepEqual(tobeFrontend?.notes, [note('screens')]);
  assert.deepEqual(tobeBackend?.notes, [{ ...note('one'), item: `operation:${IDS[0]}` }]);
});

/** Everything done: the definition with no task. */
async function done(): Promise<void> {
  await plan.writeClosedPlan(ending());
  for (const write of [plan.writeTobeFrontendPlan, plan.writeTobeBackendPlan]) {
    await write({ schemaVersion: TOBE_PLAN_SCHEMA_VERSION, moduleName: MODULE, tasks: [], notes: [] });
  }
}

void test('what each answer becomes at the end: can, open canIf, cannot and no answer', async () => {
  reset();
  await done();
  const before = (await plan.readBackendPlan(MODULE))!.operations;
  await plan.writeClosedPlan(ending({
    answers: [
      can(IDS[0], { answer: 'canIf', condition: { owner: 'screen', text: 'Ask for the return date.' }, does: 'Lends.' } as Partial<PlanAnswer>),
      can(IDS[1], { answer: 'cannot', missing: { what: 'A search by text.', where: 'l4', nearest: '', whyNot: '' }, does: 'Other.' } as Partial<PlanAnswer>),
      can(IDS[3]),
    ],
    unanswered: [{ answerId: IDS[2], cause: 'callFailed', reason: 'the answer was cut' }],
  }));

  const operations = (await plan.readBackendPlan(MODULE))!.operations;
  assert.deepEqual(operations[0], { operationId: IDS[0], kind: 'do', basis: [], does: 'Lends.', reads: [], writes: ['Tool'] });
  assert.deepEqual(operations.filter(row => row.operationId !== IDS[3]).slice(1), before.slice(1, 3));
  assert.deepEqual((await plan.readTobeBackendPlan(MODULE))?.tasks, [
    { item: `operation:${IDS[0]}`, do: 'change', why: 'changed in the plan', failed: 'Ask for the return date.' },
    { item: `operation:${IDS[1]}`, do: 'change', why: 'not closed by the conversation', failed: 'A search by text.' },
    { item: `operation:${IDS[2]}`, do: 'change', why: 'not closed by the conversation', failed: 'the call to the model failed' },
  ]);
});

void test('a cannot or no answer with no operation before writes nothing in the definition, only the task', async () => {
  reset();
  await plan.writeClosedPlan(ending({
    answers: [can(IDS[0], { answer: 'cannot', missing: { what: 'A field.', where: 'l4', nearest: '', whyNot: '' } } as Partial<PlanAnswer>)],
    unanswered: [{ answerId: IDS[1], cause: 'noAnswer', reason: 'no reply' }],
  }));
  assert.deepEqual((await plan.readBackendPlan(MODULE))?.operations, []);
  const operationTasks = (await plan.readTobeBackendPlan(MODULE))!.tasks.filter(task => task.item.startsWith('operation:'));
  assert.deepEqual(operationTasks.map(task => [task.do, task.item, task.failed]), [
    ['create', `operation:${IDS[0]}`, 'A field.'],
    ['create', `operation:${IDS[1]}`, 'no answer came for this action'],
    // An action of a screen nobody spoke of is unanswered too.
    ['create', `operation:${IDS[2]}`, 'no answer came for this action'],
    ['create', `operation:${IDS[3]}`, 'no answer came for this action'],
  ]);

  // Answered later: still to create, and the failure does not stay.
  await plan.writeClosedPlan(ending());
  assert.deepEqual((await plan.readTobeBackendPlan(MODULE))?.tasks.filter(task => task.failed), []);
  assert.deepEqual(tasksOf(await plan.readTobeBackendPlan(MODULE)).filter(row => row.includes('operation:')).sort(),
    IDS.map(id => `create operation:${id}`).sort());
});

void test('the notes of an operation with no new answer stay; a new answer brings its own', async () => {
  reset();
  await plan.writeClosedPlan(ending({ answers: [can(IDS[0], { notes: [note('old')] }), can(IDS[1], { notes: [note('kept')] }), can(IDS[2])] }));
  await plan.writeClosedPlan(ending({ answers: [can(IDS[0], { notes: [note('new')] }), can(IDS[2])], unanswered: [{ answerId: IDS[1], cause: 'noAnswer', reason: 'no reply' }] }));
  assert.deepEqual((await plan.readTobeBackendPlan(MODULE))?.notes, [
    { ...note('new'), item: `operation:${IDS[0]}` },
    { ...note('kept'), item: `operation:${IDS[1]}` },
  ]);
});

void test('closing again gives the same four, byte for byte', async () => {
  reset();
  await done();
  const changed = ending({
    screens: { frontend: 'web', pages: settings(), withoutScreen: [] },
    answers: [can(IDS[1], { does: 'Lists.' }), can(IDS[3])],
    unanswered: [{ answerId: IDS[2], cause: 'noAnswer', reason: 'no reply' }],
    tables: [{ entity: 'Tool' }, { entity: 'Member' }],
  });
  await plan.writeClosedPlan(changed);
  const first = four();
  await plan.writeClosedPlan(changed);
  assert.deepEqual(four(), first);
  assert.deepEqual(tasksOf(await plan.readTobeFrontendPlan(MODULE)), ['remove page:loans']);
  assert.deepEqual(tasksOf(await plan.readTobeBackendPlan(MODULE)), [
    `change operation:${IDS[1]}`, `change operation:${IDS[2]}`, 'create table:Member', `remove operation:${IDS[0]}`, 'remove table:Loan',
  ]);
});

void test('a closing that stops in the middle and runs again ends the same, also when a create goes away', async () => {
  const second = ending({ screens: { frontend: 'web', pages: settings(), withoutScreen: [] }, answers: [can(IDS[1]), can(IDS[2]), can(IDS[3])], tables: [{ entity: 'Tool' }] });
  reset();
  await plan.writeClosedPlan(ending());
  await plan.writeClosedPlan(second);
  const whole = four();
  assert.deepEqual(tasksOf(await plan.readTobeFrontendPlan(MODULE)), ['create page:settingsCoordinator', 'create page:settingsClerk']);
  for (const at of ['tobe_backend', 'frontend_web', 'backend']) {
    reset();
    await plan.writeClosedPlan(ending());
    breakAt = at;
    await assert.rejects(plan.writeClosedPlan(second), /disk full/);
    breakAt = '';
    await plan.writeClosedPlan(second);
    assert.deepEqual(four(), whole, at);
  }
});

void test('a file of before that cannot be read stops the closing with nothing written', async () => {
  reset();
  await plan.writeClosedPlan(ending());
  put(`${MODULE}/backend.json`, '{');
  written.length = 0;
  await assert.rejects(plan.writeClosedPlan(ending()), /cannot read l4\/toolClub\/backend\.json/);
  assert.deepEqual(written, []);
});

void test('planning from scratch: with no definition, or with every item of it still to create', async () => {
  reset();
  assert.equal(await plan.planFromScratchRefusal(MODULE), '');
  await plan.writeClosedPlan(ending({ screens: { frontend: 'web', pages: [], withoutScreen: [] }, answers: [], tables: [] }));
  assert.equal(await plan.planFromScratchRefusal(MODULE), '');

  await plan.writeClosedPlan(ending({ unanswered: [{ answerId: IDS[0], cause: 'noAnswer', reason: 'no reply' }] }));
  assert.equal(await plan.planFromScratchRefusal(MODULE), '');

  const open = (await plan.readTobeBackendPlan(MODULE))!;
  // One item ready refuses; so does one being changed.
  await plan.writeTobeBackendPlan({ ...open, tasks: open.tasks.filter(task => task.item !== 'table:Tool') });
  assert.match(await plan.planFromScratchRefusal(MODULE), /^l4\/toolClub\/backend\.json has ready items.*no open 'create' task\): table:Tool\.$/);
  await plan.writeTobeBackendPlan({ ...open, tasks: open.tasks.map(task => task.item === 'table:Tool' ? { ...task, do: 'change' } : task) });
  assert.match(await plan.planFromScratchRefusal(MODULE), /table:Tool/);

  await done();
  assert.match(await plan.planFromScratchRefusal(MODULE), /^l4\/toolClub\/frontend_web\.json has ready screens.*: page:loans, page:settingsCoordinator, page:settingsClerk, operation:web\.loans\.lend, .* and 4 more\.$/);
});

const roundPath = `${MODULE}/pool/l2/frontend20/round-2.json`;

void test('the screens of a round come from its file, with contract and mark, never from the definition', async () => {
  reset();
  await plan.writeClosedPlan(ending());
  await assert.rejects(plan.readPlanScreens(MODULE, 2), /cannot read l4\/toolClub\/pool\/l2\/frontend20\/round-2\.json: it is missing/);
  for (const text of ['{', '{}', JSON.stringify({ plan: { pages: [] } }), JSON.stringify({ plan: { frontend: 'web', pages: [{ pageId: 'x' }] } })]) {
    put(roundPath, text);
    await assert.rejects(plan.readPlanScreens(MODULE, 2), /cannot read l4\/toolClub\/pool\/l2\/frontend20\/round-2\.json/, text);
  }
  put(roundPath, { round: 2, plan: { frontend: 'web', pages: settings(), withoutScreen: [] }, notes: [] });
  const screens = await plan.readPlanScreens(MODULE, 2);
  assert.equal(screens.frontend, 'web');
  assert.deepEqual(screens.pages.map(page => [page.pageId, page.contract]), [
    ['settingsCoordinator', 'l2/toolClub/web/contracts/settingsCoordinator.defs.ts'],
    ['settingsClerk', 'l2/toolClub/web/contracts/settingsClerk.defs.ts'],
  ]);
  assert.deepEqual(screens.pages.map(page => page.shows.map(row => row.maintenance)), [['CRUD', undefined], ['CRUD', undefined]]);
  assert.equal('detail' in screens.pages[0].does[0], false);
});

void test('the texts code writes are in the userLanguage of module.defs.ts', async () => {
  reset();
  put(`${MODULE}/module.defs.ts`, `export const data = ${JSON.stringify({ moduleName: MODULE, userLanguage: 'pt-BR' })} as const;\n`);
  await plan.writeClosedPlan(ending({ unanswered: [{ answerId: IDS[0], cause: 'noAnswer', reason: '' }] }));
  assert.deepEqual((await plan.readTobeFrontendPlan(MODULE))?.tasks.map(task => task.why), ['novo no plano', 'novo no plano', 'novo no plano']);
  const lend = (await plan.readTobeBackendPlan(MODULE))?.tasks.find(task => task.item === `operation:${IDS[0]}`);
  assert.deepEqual(lend, { item: `operation:${IDS[0]}`, do: 'create', why: 'novo no plano', failed: 'não veio resposta para esta ação' });
});

/** The journeys of the other tests have no schemaVersion: a note needs an L4 the release id can read. */
function quietJourneys(): void {
  for (const name of ['lendTool', 'settingsCoordinator', 'settingsClerk']) {
    delete files[`${PROJECT}_4_${MODULE}/journeys/${name}.defs.ts`];
  }
  put(`${MODULE}/journeys/index.defs.ts`, `export const data = ${JSON.stringify({ schemaVersion: 'fixture', journeys: [] })} as const;\n`);
}

function putCore(): void {
  const defs = (path: string, value: unknown): void =>
    put(`${MODULE}/${path}`, `export const data = ${JSON.stringify(value)} as const;\n`);
  defs('module.defs.ts', { schemaVersion: '2026-09-10-ns5-module-v2', moduleName: MODULE });
  defs('ontology/index.defs.ts', { schemaVersion: 'fixture', entities: [] });
  defs('rules.defs.ts', { schemaVersion: 'fixture' });
  defs('workflows.defs.ts', { schemaVersion: 'fixture' });
  defs('access.defs.ts', { schemaVersion: 'fixture' });
  defs('integration.defs.ts', { schemaVersion: 'fixture' });
}

const kept = (item: string, failed?: string): PlanTask =>
  ({ item, do: 'change', why: 'still open', ...(failed ? { failed } : {}) });

void test('finishTobePlan writes keep plus failed, moves the notes, and deletes what is left empty', async () => {
  reset();
  quietJourneys();
  putCore();
  await plan.writeFrontendPlan({
    schemaVersion: FRONTEND_PLAN_SCHEMA_VERSION, moduleName: MODULE, frontend: 'web', pages: [], withoutScreen: [],
  });
  const open: TobeFrontendFile = {
    schemaVersion: TOBE_PLAN_SCHEMA_VERSION, moduleName: MODULE,
    tasks: [kept('page:loans'), kept('page:old', 'it failed')],
    notes: [{ ...note('covers'), item: 'page:loans' }],
  };
  await plan.writeTobeFrontendPlan(open);
  await plan.finishTobePlan(MODULE, 'l2', [kept('page:gone', 'the screen failed')]);
  assert.deepEqual((await plan.readTobeFrontendPlan(MODULE))?.tasks.map(task => task.item), ['page:gone', 'page:old']);
  assert.deepEqual((await plan.readTobeFrontendPlan(MODULE))?.notes, []);
  const saved = await readImproveNotes(PROJECT, MODULE, 2);
  assert.equal(saved?.notes.length, 1);
  assert.equal(saved?.notes[0]?.producer, 'agentPlannerL4');
  assert.equal(saved?.notes[0]?.where, 'page:loans');
  assert.equal(saved?.notes[0]?.origin, 'model');

  // A malformed note is told in the console and does not hold the file.
  await plan.writeTobeFrontendPlan({ ...open, tasks: [], notes: [{ ...note('covers'), subject: '' }] });
  const told: unknown[][] = [];
  const real = console.error;
  console.error = (...args: unknown[]) => { told.push(args); };
  try {
    await plan.finishTobePlan(MODULE, 'l2', []);
  } finally {
    console.error = real;
  }
  assert.equal(told.length, 1);
  assert.equal(await plan.readTobeFrontendPlan(MODULE), null);

  await plan.writeTobeFrontendPlan({ ...open, tasks: [kept('page:loans')], notes: [] });
  await plan.finishTobePlan(MODULE, 'l2', []);
  assert.equal(await plan.readTobeFrontendPlan(MODULE), null);
});

void test('finishTobePlan does nothing without a plan, or without the file when keep is empty', async () => {
  reset();
  const orphan: TobeBackendFile = {
    schemaVersion: TOBE_PLAN_SCHEMA_VERSION, moduleName: MODULE,
    tasks: [kept('operation:one', 'open')], notes: [note('backend')],
  };
  await plan.writeTobeBackendPlan(orphan);
  await plan.finishTobePlan(MODULE, 'l1', []);
  assert.deepEqual(await plan.readTobeBackendPlan(MODULE), orphan);

  await plan.writeBackendPlan({ schemaVersion: BACKEND_PLAN_SCHEMA_VERSION, moduleName: MODULE, operations: [], tables: [] });
  quietJourneys();
  putCore();
  await plan.finishTobePlan(MODULE, 'l2', []);
  assert.equal(await plan.readTobeFrontendPlan(MODULE), null);
  await plan.finishTobePlan(MODULE, 'l1', [kept('page:missed', 'the screen failed')]);
  assert.deepEqual((await plan.readTobeBackendPlan(MODULE))?.tasks.map(task => task.item), ['page:missed', 'operation:one']);
  assert.deepEqual((await plan.readTobeBackendPlan(MODULE))?.notes, []);
});

void test('the effort reads an absent tobe_ beside its definition as no task', async () => {
  reset();
  await fs.writeJson({ ...fs.moduleFile(MODULE), folder: `${MODULE}/pool/l1/web`, shortName: 'l4diff', extension: '.json' }, { items: [] });
  assert.equal((await readEffortVersion(MODULE)).tobeBackend, null);
  await plan.writeBackendPlan({ schemaVersion: BACKEND_PLAN_SCHEMA_VERSION, moduleName: MODULE, operations: [], tables: [] });
  const version = await readEffortVersion(MODULE);
  assert.deepEqual([version.tobeBackend?.tasks, version.tobeFrontend], [[], null]);
});

void test('finishTobePlan acts on the module while the root is a version', async () => {
  reset();
  await plan.writeBackendPlan({ schemaVersion: BACKEND_PLAN_SCHEMA_VERSION, moduleName: MODULE, operations: [], tables: [] });
  const tobe: TobeBackendFile = { schemaVersion: TOBE_PLAN_SCHEMA_VERSION, moduleName: MODULE, tasks: [kept('operation:one')], notes: [] };
  await plan.writeTobeBackendPlan(tobe);
  fs.setModuleRoot(MODULE, 'candidate');
  try {
    await plan.writeTobeBackendPlan({ ...tobe, tasks: [kept('operation:version')] });
    await plan.finishTobePlan(MODULE, 'l1', []);
    assert.deepEqual((await plan.readTobeBackendPlan(MODULE))?.tasks.map(task => task.item), ['operation:version']);
  } finally {
    fs.setModuleRoot(MODULE, null);
  }
  assert.equal(await plan.readTobeBackendPlan(MODULE), null);
});
