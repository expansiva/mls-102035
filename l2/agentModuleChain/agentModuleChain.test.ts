/// <mls fileReference="_102035_/l2/agentModuleChain/agentModuleChain.test.ts" enhancement="_blank" />

/**
 * The real conductor, view and script over a memory store. The agents are pretend ones: each changes the module as the
 * real one does.
 */

import assert from 'node:assert/strict';
import test from 'node:test';

import { createAgent, summarizeChild, type ChildRun } from '/_102035_/l2/agentModuleChain/agentModuleChain.js';
import { readTaskRecord, runChain, smokeArgs, type RunChainOutcome } from '/_102035_/l2/agentModuleChain/nodejsRunChain.js';
import { readModuleView } from '/_102035_/l2/agentModuleChain/view.js';
import { plImplementedText } from '/_102035_/l2/agentPlannerL4/helpers/plImplemented.js';
import { L4_IMPLEMENTATION_SCHEMA, l1SmokeCommand } from '/_102035_/l2/solution/candidate/moduleImplementation.js';
import { L4_REVISION_SCHEMA, readCurrentL4ReleaseId } from '/_102035_/l2/solution/candidate/moduleRevision.js';
import { tobeArtifactFileInfo } from '/_102035_/l2/solution/candidate/tobePaths.js';
import type { Ns5FileInfo } from '/_102035_/l2/solution/fs.js';
import { prepareImproveCommandRequest } from '/_102035_/l2/solution/improve/commandRequest.js';
import { improveNotesInfo, replaceImproveNotes } from '/_102035_/l2/solution/improve/notes.js';
import { writeImproveContribution } from '/_102035_/l2/solution/improve/store.js';

const project = 102035;
const m = 'sample';
const output = `review-${'a'.repeat(32)}`;
const root = `pipeline/changes/c1/revisions/${output}/l4`;
const confirm = `@@agentPlannerL4 ${m} /implemented /confirm`;
const improve = `@@agentImproveSolution {"moduleName":"${m}","mode":"notes"}`;
const newRelease = `@@agentNewReleasePrompt {"moduleName":"${m}","improve":"must"}`;
const materializeL1 = `@@agentMaterializeL1 {"scope":"${m}"}`;
const materializeL2 = `@@agentMaterializeL2 ${m}`;
const report = `@@agentMaterializeL1 {"report":true,"scope":"${m}"}`;
const smoke = l1SmokeCommand(project, m);

type Level = 1 | 2 | 4;
type StoredFile = Ns5FileInfo & { status: string; versionRef: string; updatedAt: string; getContent: () => Promise<string>; getValueInfo: () => Promise<{ content: string }> };

function installStor() {
  const files: Record<string, StoredFile> = {};
  const contents = new Map<string, string>();
  const keyOf = (info: Ns5FileInfo) => `${info.project}:${info.level}:${info.folder || ''}:${info.shortName}${info.extension}`;
  const addOrUpdateFile = async (info: Ns5FileInfo) => {
    const key = keyOf(info);
    return files[key] = {
      project: info.project, level: info.level, folder: info.folder || '', shortName: info.shortName, extension: info.extension,
      status: 'unchanged', versionRef: '1', updatedAt: new Date().toISOString(),
      getContent: async () => contents.get(key) || '',
      getValueInfo: async () => ({ content: contents.get(key) || '' }),
    };
  };
  (globalThis as { mls?: unknown }).mls = {
    actualProject: project,
    stor: {
      files, getKeyToFile: keyOf, addOrUpdateFile,
      localStor: {
        setContent: async (file: Ns5FileInfo, value: { content: string }) => { contents.set(keyOf(file), value.content); },
        deleteFile: async (file: Ns5FileInfo) => { delete files[keyOf(file)]; },
      },
    },
    editor: { models: {}, getKeyModel: () => '' },
    events: { fireFileAction: () => undefined },
  };
  const put = async (level: Level, folder: string, shortName: string, extension: string, content: string) => {
    const info = { project, level, folder, shortName, extension };
    await addOrUpdateFile(info);
    contents.set(keyOf(info), content);
  };
  const json = (level: Level, folder: string, shortName: string, value: unknown) => put(level, folder, shortName, '.json', JSON.stringify(value));
  const remove = (level: Level, folder: string) => {
    for (const [key, file] of Object.entries(files)) {
      if (file.level === level && (file.folder === folder || file.folder.startsWith(`${folder}/`))) delete files[key];
    }
  };
  const has = (level: Level, folder: string, shortName: string, extension: string) => !!files[keyOf({ project, level, folder, shortName, extension })];
  return { files, contents, keyOf, put, json, remove, has };
}

/** What one test changes in the pretend agents. */
interface Script {
  /** The Improve run finds a Must. */
  must?: boolean;
  /** The L2 materialization runs, ends its task and writes that it failed. */
  l2Fails?: boolean;
  /** Answers instead of the agent; `null` leaves the agent to run. */
  answer?: (command: string) => Partial<ChildRun> | null;
}

function createWorld(script: Script = {}) {
  const stor = installStor();
  const commands: string[] = [];
  let candidate: unknown = { status: 'read', pointer: null, snapshot: null };
  let tasks = 0;

  const moduleDefs = async () => {
    const values: Array<[string, object]> = [
      ['module.defs.ts', { schemaVersion: '2026-09-10-ns5-module-v2', moduleName: m, sourcePrompt: 'a shop' }],
      ['journeys/index.defs.ts', { schemaVersion: 'fixture', journeys: [] }],
      ['ontology/index.defs.ts', { schemaVersion: 'fixture', entities: [] }],
      ...['rules', 'workflows', 'access', 'integration'].map(name => [`${name}.defs.ts`, { schemaVersion: 'fixture' }] as [string, object]),
    ];
    for (const [file, value] of values) {
      const info = tobeArtifactFileInfo(project, m, file as never, 'asis');
      await stor.put(4, info.folder, info.shortName, info.extension, `export const fixture = ${JSON.stringify(value)} as const;\n`);
    }
  };
  const plan = async () => {
    await stor.json(4, m, 'frontend', {});
    await stor.json(4, m, 'backend', {});
    await stor.json(4, m, 'tobe_frontend', { tasks: [{ item: 'menu' }], notes: [] });
    await stor.json(4, m, 'tobe_backend', { tasks: [{ item: 'usecase:x' }], notes: [] });
  };
  const notebook = async (where: string) => {
    await replaceImproveNotes(project, m, 1, { producer: 'seeds', units: [{ where, notes: [{
      subject: 'window', l4Names: [], l4Says: 'nothing', decided: 'one day', ifWrong: 'late', l4ShouldSay: 'the window', importance: 'must',
    }] }] });
  };
  const stages = async (n: number, complete = true) => {
    const rows = Array.from({ length: n }, (_, at) => ({ n: at + 1, ...(at + 1 === n && !complete ? { complete: false } : {}) }));
    await stor.json(1, `${m}/pipeline/agentDefsL1`, 'stages', { module: m, stages: rows });
  };
  const stageSix = async () => {
    stor.remove(1, `${m}/pipeline/agentDefsL1`);
    await stor.put(1, `${m}/layer_1_external`, 'assembly', '.defs.ts', 'export const a = {};');
  };
  const materialize1 = async () => {
    await stor.put(1, m, 'usecase', '.ts', 'export {};');
    await stor.json(1, `${m}/pipeline/agentMaterializeL1`, 'report', {
      moduleName: m, project, createdAt: new Date().toISOString(), status: 'partial', open: [], smoke: { code: 'SMOKE_PENDING' },
    });
    await notebook('seeds');
  };
  const runSmoke = async (blocks: string[] = []) => {
    await stor.json(1, `${m}/pipeline/agentMaterializeL1`, 'smoke', { createdAt: new Date().toISOString(), blocks });
  };

  const change = async (activeRevisionId: string, resultRevisionId: string | null) => {
    await stor.json(4, `${m}/pipeline/changes`, 'active', { changeId: 'c1' });
    await stor.json(4, `${m}/pipeline/changes/c1`, 'change', {
      schemaVersion: L4_REVISION_SCHEMA, project, moduleName: m, changeId: 'c1', baseId: 'b1', activeRevisionId, resultRevisionId,
    });
  };
  const apply = async () => {
    await stor.json(4, `${m}/pipeline/changes/c1`, 'implementation', {
      schemaVersion: L4_IMPLEMENTATION_SCHEMA, changeId: 'c1', revisionId: output, acceptedBy: 'u',
      acceptedAt: new Date().toISOString(), hashes: {}, commandList: 2, phases: [],
      merged: { create: [{ project: String(project), kind: 'page', id: 'x', path: '' }], regenerateDefs: [], remove: [], materialize: [], runAgents: [], abend: [] },
    });
  };
  const close = async (): Promise<string> => {
    if (stor.has(4, `${m}/pipeline/changes`, 'active', '.json')) {
      stor.remove(4, `${m}/pipeline`);
      await stor.json(4, `${m}/releases`, 'release-1', { origin: 'version' });
      await stor.json(4, m, 'tobe_frontend', { tasks: [], notes: [] });
      await stor.json(4, m, 'tobe_backend', { tasks: [], notes: [] });
      return 'implemented: {"completed":true}';
    }
    return plImplementedText(m, true, { project, ownerId: 'u' });
  };

  const agent = async (command: string): Promise<string> => {
    const applied = stor.has(4, `${m}/pipeline/changes/c1`, 'implementation', '.json');
    const stage = /^@@agentDefsL1 \/stage \S+ (\d)$/u.exec(command);
    if (command.startsWith('@@newSolution5 ')) await moduleDefs();
    else if (command === `@@agentPlannerL4 ${m}`) await plan();
    else if (command === confirm) return close();
    else if (command === `@@agentPlannerL4 ${m} /candidate ${root}`) await stor.json(4, `${m}/${root}/pool/l4`, 'changeEffort', {});
    else if (command === `@@agentPlannerL4 ${m} /adopt`) await change(output, output);
    else if (command === `@@agentPlannerL4 ${m} /apply`) await apply();
    else if (command === `@@agentReviewSolution ${m}`) {
      candidate = { status: 'read', pointer: { changeId: 'c1' }, snapshot: null,
        result: { resultRevisionId: 'rev1', manifest: { status: 'completed', runId: `result-${'a'.repeat(32)}` } } };
    } else if (command === improve) {
      delete stor.files[stor.keyOf(improveNotesInfo(project, m, 1))];
      if (script.must) {
        const baseRevision = await readCurrentL4ReleaseId(project, m);
        await writeImproveContribution(project, m, [{
          moduleName: m, seenAt: new Date().toISOString(), baseRevision, requirement: 'req', target: 'field', cause: 'definition.omits',
          source: { producer: 'plannerL1', layer: 'L1', code: 'definition.omits', authorId: 'plannerL1', evidenceRefs: ['e'] },
          title: 'Window', motivation: 'omitted', priority: 'must', proposedChange: 'declare it',
          verificationStatus: 'verified', classification: 'moduleGap',
        }]);
      }
    } else if (command === newRelease) {
      const prepared = await prepareImproveCommandRequest({ project, moduleName: m, ids: 'must', actorId: 'u' });
      assert.equal(prepared.ok, true, JSON.stringify(prepared));
      await change('rev1', null);
    } else if (command === `@@agentDefsL2 ${m}`) {
      if (!applied) await stor.put(2, `${m}/web`, 'home', '.defs.ts', 'export const a = {};');
    } else if (command === `@@agentDefsL1 /rebuild ${m}`) {
      await stages(1);
    } else if (stage) {
      if (Number(stage[1]) === 6) await stageSix(); else await stages(Number(stage[1]));
    } else if (command.startsWith(`@@agentDefsL1 ${m} /stage `)) {
      return 'ran';
    } else if (command === materializeL2) {
      if (script.l2Fails) {
        await stor.json(2, `${m}/pipeline/agentMaterializeL2`, 'pipeline', { status: 'failed', diagnostic: 'page broke', updatedAt: new Date().toISOString() });
      } else {
        stor.remove(2, `${m}/pipeline/agentMaterializeL2`);
        await stor.put(2, `${m}/web`, 'home', '.ts', 'export {};');
      }
    }
    else if (command === materializeL1) await materialize1();
    else if (command === report) stor.remove(1, `${m}/pipeline/agentMaterializeL1`);
    else assert.fail(`unexpected command ${command}`);
    return 'ran';
  };

  const waits: number[] = [];
  const conductor = createAgent({
    wait: async ms => { waits.push(ms); },
    view: (wanted, name, request) => readModuleView(wanted, name, request, { candidate: async () => candidate as never }),
    diff: async () => [{ path: 'l2/x.defs.ts', status: 'changed', level: 2 }] as never,
    runChild: async (_context, command) => {
      commands.push(command);
      const scripted = script.answer?.(command);
      const base: ChildRun = { taskId: `task-${++tasks}`, threadId: 't', messageId: 'msg', status: 'done', log: '', cost: 0.1, results: [] };
      if (scripted) return { ...base, ...scripted };
      return { ...base, results: [await agent(command)] };
    },
  });

  /** One task of the conductor, as the server runs it: the steps it adds, in order. */
  async function send(args: object) {
    const context = { task: undefined, isTest: true, message: { threadId: 't', senderId: 'u', createAt: '1', orderAt: '1', content: '' } } as unknown as mls.msg.ExecutionContext;
    const queue: mls.msg.AIAgentStep[] = [];
    const results: string[] = [];
    const take = (intents: mls.msg.AgentIntent[]) => {
      for (const intent of intents) {
        if (intent.type !== 'add-step') continue;
        if (intent.step.type === 'agent') queue.push(intent.step);
        else if (intent.step.type === 'result') results.push(String(intent.step.result));
      }
    };
    take(await conductor.beforePromptImplicit!(conductor, context, JSON.stringify(args)));
    context.task = { PK: 'chain' } as mls.msg.TaskData;
    for (let at = 0; at < queue.length; at++) {
      take(await conductor.beforePromptStep!(conductor, context, { stepId: 1 } as mls.msg.AIAgentStep, { ...queue[at], stepId: at + 2 }, 0));
    }
    return { results, final: results.at(-1) ?? '' };
  }

  /** The script of the command line over this world. */
  function chain(request?: string, blocks: string[] = []): Promise<RunChainOutcome> {
    return runChain({ project, moduleName: m, request }, {
      log: () => undefined,
      send: async content => {
        const sent = await send(JSON.parse(content.slice('@@agentModuleChain '.length)) as object);
        return { exit: 0, output: '', status: 'done', final: sent.final };
      },
      system: argv => {
        commands.push(argv.join(' '));
        void runSmoke(blocks);
        return { exit: 0, output: '' };
      },
    });
  }

  return { stor, commands, waits, send, chain, agent, moduleDefs, plan, notebook, stages, stageSix, change, apply, runSmoke };
}

type World = ReturnType<typeof createWorld>;

/** A module with plan and defs of both layers, not materialized. */
async function defined(world: World): Promise<void> {
  await world.moduleDefs();
  await world.plan();
  await world.stor.put(2, `${m}/web`, 'home', '.defs.ts', 'export const a = {};');
  await world.stageSix();
}

const creation = [`@@agentPlannerL4 ${m}`, `@@agentDefsL2 ${m}`, `@@agentDefsL1 /rebuild ${m}`,
  ...[2, 3, 4, 5, 6].map(n => `@@agentDefsL1 /stage ${m} ${n}`)];
const toTheEnd = [materializeL2, materializeL1, smoke, report, confirm];

test('the whole sequence without a Must: one Improve, even with the notebook of the seeds', async () => {
  const world = createWorld();
  await world.moduleDefs();
  // The layers write their notebook while defining.
  await world.notebook('planner');
  const outcome = await world.chain();
  assert.equal(outcome.ok, true, outcome.text);
  assert.deepEqual(world.commands, [...creation, improve, ...toTheEnd]);
  assert.equal(outcome.totalCost, 1.3);
  assert.ok(world.waits.every(ms => ms === 2000));
});

test('a module that does not exist and no request is refused', async () => {
  const world = createWorld();
  assert.match((await world.send({ moduleName: m })).final, /^refused: .*does not exist and there is no request/u);
  assert.deepEqual(world.commands, []);
});

test('the module does not exist: the request starts it', async () => {
  const world = createWorld();
  const outcome = await world.chain('a shop');
  assert.equal(outcome.ok, true, outcome.text);
  assert.deepEqual(world.commands, [`@@newSolution5 a shop /fast /rebuild all ${m}`, ...creation, ...toTheEnd]);

  const again = createWorld();
  await again.chain('a shop');
  again.commands.length = 0;
  const second = await again.send({ moduleName: m });
  assert.match(second.final, /^done: /u);
  assert.deepEqual(again.commands, [], 'a finished module has nothing to do');
});

test('the whole sequence with a Must, the application recorded phase by phase', async () => {
  const world = createWorld({ must: true });
  await defined(world);
  await world.notebook('planner');
  const outcome = await world.chain();
  assert.equal(outcome.ok, true, outcome.text);
  assert.deepEqual(world.commands, [
    improve, newRelease, `@@agentReviewSolution ${m}`, `@@agentPlannerL4 ${m} /candidate ${root}`,
    `@@agentPlannerL4 ${m} /adopt`, `@@agentPlannerL4 ${m} /apply`,
    `@@agentDefsL2 ${m}`, `@@agentDefsL1 ${m} /stage newRelease`, `@@agentDefsL1 ${m} /stage 5`, `@@agentDefsL1 ${m} /stage 6`,
    materializeL1, materializeL2, smoke, report, confirm,
  ]);
});

test('the second automatic turn does not start, not even with a new notebook', async () => {
  const world = createWorld();
  await defined(world);
  await world.stor.json(4, `${m}/releases`, 'release-1', { origin: 'version' });
  await world.notebook('planner');
  const outcome = await world.chain();
  assert.equal(outcome.ok, true, outcome.text);
  assert.deepEqual(world.commands, toTheEnd);
});

test('an error stops with agent, command and reason; the same command takes it up from the same point', async () => {
  let fail = true;
  const world = createWorld({ answer: command => fail && command === `@@agentDefsL1 /stage ${m} 4` ? { status: 'failed', log: 'model down' } : null });
  await world.moduleDefs();
  const first = await world.send({ moduleName: m });
  assert.match(first.final, /^failed: .*"agent":"agentDefsL1".*model down/u);
  assert.ok(first.results.some(result => /^step 4: .*"task":"task-4","cost":0.1,"ms":\d+/u.test(result)), first.results.join('\n'));
  fail = false;
  world.commands.length = 0;
  await world.send({ moduleName: m });
  assert.equal(world.commands[0], `@@agentDefsL1 /stage ${m} 4`);
});

test('not throwing is not success: refused and failed results, and a close left behind', async () => {
  for (const result of ['refused: no', 'failed: no', 'implemented: {"releaseNotClosed":"left"}', 'implemented: {"release":{"repeat":"x"}}']) {
    const world = createWorld({ answer: () => ({ results: [result] }) });
    await world.moduleDefs();
    const sent = await world.send({ moduleName: m });
    assert.match(sent.final, /^failed: /u, result);
    assert.equal(world.commands.length, 1);
  }
});

test('an exception of the command ends the chain; a limit of the command line is thrown on', async () => {
  const thrown = (name: string) => createWorld({ answer: () => { throw Object.assign(new Error('boom'), { name }); } });
  const world = thrown('Error');
  await world.moduleDefs();
  const sent = await world.send({ moduleName: m });
  assert.match(sent.final, new RegExp(`^failed: .*"agent":"agentPlannerL4","command":"@@agentPlannerL4 ${m}","reason":"boom"`, 'u'));
  const limited = thrown('LimitAbort');
  await limited.moduleDefs();
  await assert.rejects(() => limited.send({ moduleName: m }), { name: 'LimitAbort' });
});

test('the same identifier for both tasks stops', async () => {
  const world = createWorld({ answer: () => ({ taskId: 'chain' }) });
  await world.moduleDefs();
  assert.match((await world.send({ moduleName: m })).final, /identifier of the task of the chain/u);
});

test('a command that changed nothing stops, with what the agent said', async () => {
  const world = createWorld({ answer: () => ({ results: ['nothing to plan'] }) });
  await world.moduleDefs();
  const sent = await world.send({ moduleName: m });
  assert.match(sent.final, /^refused: .*the command changed nothing.*nothing to plan/u);
  assert.equal(world.commands.length, 1);
});

test('an L1 stage that is complete is never sent; one left half is taken up', async () => {
  const world = createWorld();
  await world.moduleDefs();
  await world.plan();
  await world.stor.put(2, `${m}/web`, 'home', '.defs.ts', 'export const a = {};');
  await world.stages(4, false);
  await world.chain();
  assert.deepEqual(world.commands.slice(0, 3), [4, 5, 6].map(n => `@@agentDefsL1 /stage ${m} ${n}`));
});

test('the smoke with a block stops the script and it is not run again', async () => {
  const world = createWorld();
  await defined(world);
  const outcome = await world.chain(undefined, ['route fails']);
  assert.equal(outcome.ok, false);
  assert.match(outcome.text, /route fails/u);
  assert.equal(world.commands.filter(command => command === smoke).length, 1);
  const sent = await world.send({ moduleName: m });
  assert.match(sent.final, /^refused: .*route fails/u);
});

test('a smoke the report calls old is asked again, and then the report', async () => {
  const world = createWorld();
  await defined(world);
  await world.stor.put(2, `${m}/web`, 'home', '.ts', 'export {};');
  await world.stor.put(1, m, 'usecase', '.ts', 'export {};');
  await world.runSmoke();
  await world.stor.json(1, `${m}/pipeline/agentMaterializeL1`, 'report', {
    moduleName: m, project, createdAt: new Date(Date.now() + 5).toISOString(), status: 'partial', open: [], smoke: { code: 'SMOKE_STALE' },
  });
  await new Promise(resolve => setTimeout(resolve, 20));
  const outcome = await world.chain();
  assert.equal(outcome.ok, true, outcome.text);
  assert.deepEqual(world.commands, [smoke, report, confirm]);
});

test('an agent that cleans its folder: the next phase is the next one, and a restart does not repeat it', async () => {
  let fail = true;
  const world = createWorld({ answer: command => fail && command.endsWith('/stage 5') ? { status: 'failed', log: 'stop here' } : null });
  await defined(world);
  await world.change(output, output);
  await world.apply();
  const first = await world.send({ moduleName: m });
  assert.match(first.final, /^failed: /u);
  assert.deepEqual(world.commands, [`@@agentDefsL2 ${m}`, `@@agentDefsL1 ${m} /stage newRelease`, `@@agentDefsL1 ${m} /stage 5`]);
  const record = JSON.parse(world.stor.contents.get(world.stor.keyOf({ project, level: 4, folder: `${m}/pipeline/changes/c1`, shortName: 'implementation', extension: '.json' }))!) as
    { phases: Array<{ name: string; status: string; taskId: string; changedDefs?: unknown[] }> };
  assert.deepEqual(record.phases.map(phase => [phase.name, phase.status, phase.taskId]), [['runAgents:0', 'done', 'task-1'], ['runAgents:1', 'done', 'task-2']]);
  assert.equal(record.phases[0].changedDefs?.length, 1);
  fail = false;
  world.commands.length = 0;
  await world.send({ moduleName: m });
  assert.equal(world.commands[0], `@@agentDefsL1 ${m} /stage 5`);
});

test('a failed materialization stops with the reason; the same command sends it again, once in each run', async () => {
  const script: Script = { l2Fails: true };
  const world = createWorld(script);
  await defined(world);
  for (let run = 0; run < 2; run++) {
    world.commands.length = 0;
    const sent = await world.send({ moduleName: m });
    assert.match(sent.final, /^refused: .*materialize L2: page broke/u);
    assert.deepEqual(world.commands, [materializeL2]);
  }
  script.l2Fails = false;
  world.commands.length = 0;
  const outcome = await world.chain();
  assert.equal(outcome.ok, true, outcome.text);
  assert.deepEqual(world.commands, toTheEnd);
});

test('the same for a command of the applied version', async () => {
  const script: Script = { l2Fails: true };
  const world = createWorld(script);
  await defined(world);
  await world.change(output, output);
  await world.apply();
  const first = await world.send({ moduleName: m });
  assert.match(first.final, /^refused: .*@@agentMaterializeL2 sample: page broke/u);
  assert.equal(world.commands.filter(command => command === materializeL2).length, 1);
  world.commands.length = 0;
  assert.match((await world.send({ moduleName: m })).final, /^refused: .*page broke/u);
  assert.deepEqual(world.commands, [materializeL2]);
  script.l2Fails = false;
  world.commands.length = 0;
  const outcome = await world.chain();
  assert.equal(outcome.ok, true, outcome.text);
  assert.deepEqual(world.commands, [materializeL2, smoke, report, confirm]);
});

test('the script runs no text but the smoke of the module asked', async () => {
  assert.deepEqual(smokeArgs(project, m, smoke), smoke.split(' '));
  for (const offered of [`${smoke} && rm -rf .`, l1SmokeCommand(project, 'other'), 'ls', undefined]) {
    assert.equal(smokeArgs(project, m, offered), null);
  }
  let ran = 0;
  const outcome = await runChain({ project, moduleName: m }, {
    log: () => undefined,
    send: () => ({ exit: 0, output: '', status: 'done', final: 'system: {"command":"rm -rf .","totalCost":0}' }),
    system: () => { ran++; return { exit: 0, output: '' }; },
  });
  assert.equal(outcome.ok, false);
  assert.equal(ran, 0);
});

test('the script stops at a conductor that did not finish and at a smoke that exits with an error', async () => {
  const stopped = await runChain({ project, moduleName: m }, {
    log: () => undefined,
    send: () => ({ exit: 5, output: 'cost limit', status: '', final: '' }),
    system: () => ({ exit: 0, output: '' }),
  });
  assert.match(stopped.text, /exit 5.*cost limit/u);
  const smoked = await runChain({ project, moduleName: m }, {
    log: () => undefined,
    send: () => ({ exit: 0, output: '', status: 'done', final: `system: ${JSON.stringify({ command: smoke, totalCost: 0.2 })}` }),
    system: () => ({ exit: 1, output: 'blocked route' }),
  });
  assert.match(smoked.text, /smoke exited 1: blocked route/u);
  assert.equal(smoked.totalCost, 0.2);
});

test('what is read of a task: status, cost, results and the answer of the conductor', () => {
  const task = { PK: 'k', status: 'done', iaCompressed: { nextSteps: [{ type: 'agent', interaction: { cost: 0.5, payload: [
    { type: 'result', result: 'step 1: {}' }, { type: 'result', result: 'done: {"totalCost":0.5}' },
  ] }, nextSteps: [] }] } };
  const run = summarizeChild({ task, message: { threadId: 't' } } as unknown as mls.msg.ExecutionContext);
  assert.deepEqual([run.taskId, run.status, run.cost, run.results.length], ['k', 'done', 0.5, 2]);
  assert.deepEqual(readTaskRecord(task), { status: 'done', final: 'done: {"totalCost":0.5}' });
});

test('an entry with no module name is refused', async () => {
  const world = createWorld();
  assert.match((await world.send({})).final, /^refused: moduleName/u);
});
