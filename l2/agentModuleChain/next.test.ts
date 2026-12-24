/// <mls fileReference="_102035_/l2/agentModuleChain/next.test.ts" enhancement="_blank" />

import assert from 'node:assert/strict';
import test from 'node:test';
import { nextStep, type ChainStep, type ImplementationItem, type ModuleView, type OpenChange } from '/_102035_/l2/agentModuleChain/next.js';
import { implementationCommands, l1SmokeCommand } from '/_102035_/l2/solution/candidate/moduleImplementation.js';
import type { ReadinessVerdict } from '/_102035_/l2/solution/candidate/implementationReadiness.js';

const project = 102047;
const m = 'sample';
const confirm = `@@agentPlannerL4 ${m} /implemented /confirm`;
const done: ReadinessVerdict = { state: 'done', verified: true };
const unproven: ReadinessVerdict = { state: 'done', verified: false };
const allStages = [1, 2, 3, 4, 5, 6].map(n => ({ n }));

/** A module with nothing left to do. */
function ready(over: Partial<ModuleView> = {}): ModuleView {
  return {
    project, moduleName: m, hasModuleDefs: true, pendingConfirmed: [], change: null,
    creation: { open: false, missing: [], failed: [] },
    l2DefsFinished: true, l1Defs: { finished: true, stages: null, assembly: true, notGenerated: [] },
    hasNotebook: false, materialized: false, automaticUsed: false, hasEligibleMust: false,
    l2Materialized: 'finished', l1Materialized: 'finished', ...over,
  };
}

function commandOf(step: ChainStep): string {
  assert.equal(step.kind, 'command', JSON.stringify(step));
  return step.kind === 'command' ? step.command : '';
}

function reasonOf(step: ChainStep): string {
  assert.equal(step.kind, 'refused', JSON.stringify(step));
  return step.kind === 'refused' ? step.reason : '';
}

const l1Open = (stages: ModuleView['l1Defs']['stages'], assembly = false): ModuleView =>
  ready({ l1Defs: { finished: false, stages, assembly, notGenerated: [] } });

void test('no module.defs.ts: the new solution with the request; without it, a refusal', () => {
  assert.equal(commandOf(nextStep(ready({ hasModuleDefs: false, request: 'a list of things' }))),
    `@@newSolution5 a list of things /fast /rebuild all ${m}`);
  assert.match(reasonOf(nextStep(ready({ hasModuleDefs: false }))), /no request/);
});

void test('a confirmed version that was not closed is closed', () => {
  const pendingConfirmed = [{ changeId: 'c1', revisionId: 'r1', confirmedAt: '', confirmedBy: 'u' }];
  assert.equal(commandOf(nextStep(ready({ pendingConfirmed }))), confirm);
  // With a change open, `/implemented` does not close: the change goes first.
  assert.equal(commandOf(nextStep(ready({ pendingConfirmed, change: { state: 'toReview' } }))), `@@agentReviewSolution ${m}`);
});

void test('open change: review, candidate, adopt and apply', () => {
  const at = (change: OpenChange): ChainStep => nextStep(ready({ change }));
  const outputRoot = `${m}/pipeline/changes/c1/revisions/review-1/l4`;
  assert.equal(commandOf(at({ state: 'toReview' })), `@@agentReviewSolution ${m}`);
  assert.equal(commandOf(at({ state: 'reviewed', outputRoot, hasEffort: false })), `@@agentPlannerL4 ${m} /candidate ${outputRoot}`);
  assert.equal(commandOf(at({ state: 'reviewed', outputRoot, hasEffort: true })), `@@agentPlannerL4 ${m} /adopt`);
  assert.equal(commandOf(at({ state: 'adopted' })), `@@agentPlannerL4 ${m} /apply`);
  assert.equal(reasonOf(at({ state: 'stopped', reason: 'the review needs a clarification' })), 'the review needs a clarification');
});

const refs = implementationCommands({
  commandList: 2, merged: { create: ['x'], regenerateDefs: [], remove: [], materialize: [], runAgents: [], abend: [] },
}, project, m);
const items = (phase: (index: number) => ImplementationItem['phase'], readiness: (index: number) => ReadinessVerdict = () => unproven): ImplementationItem[] =>
  refs.map((ref, index) => ({ ref, phase: phase(index), readiness: readiness(index) }));
const applied = (commands: ImplementationItem[]): ModuleView => ready({ change: { state: 'applied', commands } });

void test('applied change: the first command that is neither recorded nor proven done', () => {
  assert.equal(commandOf(nextStep(applied(items(() => null)))), refs[0].command);
  assert.equal(commandOf(nextStep(applied(items(i => i === 0 ? 'done' : null)))), refs[1].command);
  assert.equal(commandOf(nextStep(applied(items(i => i === 0 ? 'done' : null, i => i === 1 ? done : unproven)))), refs[2].command);
  assert.equal(commandOf(nextStep(applied(items(() => 'done')))), confirm);
});

void test('applied change: a stale file runs again, a failure or an unresolved phase stops', () => {
  const stale: ReadinessVerdict = { state: 'failed', reason: 'stale: report.json' };
  assert.equal(commandOf(nextStep(applied(items(() => null, () => stale)))), refs[0].command);
  const broken = applied(items(() => null, () => ({ state: 'failed', reason: 'broken' })));
  assert.equal(commandOf(nextStep(broken)), refs[0].command, 'a new run sends it again');
  assert.equal(reasonOf(nextStep(broken, [refs[0].command])), `${refs[0].command}: broken`);
  const blocked = applied(items(() => null, () => ({ state: 'failed', reason: 'smoke: [1]' })));
  assert.match(reasonOf(nextStep(blocked)), /smoke: \[1\]/);
  assert.match(reasonOf(nextStep(applied(items(i => i === 0 ? 'failed' : null)))), /phase failed/);
});

void test('applied change: the smoke carries the system mark', () => {
  const at = refs.findIndex(ref => ref.agent === 'cli');
  assert.deepEqual(nextStep(applied(items(i => i < at ? 'done' : null))),
    { kind: 'command', agent: 'cli', command: l1SmokeCommand(project, m), system: true });
});

void test('without the plan files: the planner', () => {
  assert.equal(commandOf(nextStep(ready({ creation: null }))), `@@agentPlannerL4 ${m}`);
});

void test('L2 defs not finished', () => {
  assert.equal(commandOf(nextStep(ready({ l2DefsFinished: false }))), `@@agentDefsL2 ${m}`);
});

void test('L1 defs: rebuild, then each stage that is not complete', () => {
  assert.equal(commandOf(nextStep(l1Open(null))), `@@agentDefsL1 /rebuild ${m}`);
  for (let n = 2; n <= 6; n++) {
    assert.equal(commandOf(nextStep(l1Open(allStages.slice(0, n - 1)))), `@@agentDefsL1 /stage ${m} ${n}`);
  }
  assert.match(reasonOf(nextStep(l1Open(null, true))), /no stages\.json/);
});

void test('L1 defs: a complete stage is never sent', () => {
  const stale = allStages.map(stage => stage.n === 3 ? { n: 3, stale: true } : stage);
  assert.equal(commandOf(nextStep(l1Open(stale))), `@@agentDefsL1 /stage ${m} 3`);
  const half = [{ n: 1 }, { n: 2 }, { n: 3 }, { n: 4, complete: false }];
  assert.equal(commandOf(nextStep(l1Open(half))), `@@agentDefsL1 /stage ${m} 4`);
});

void test('L1 defs: stage 6 complete and the folder still there stops with the names', () => {
  const view = ready({ l1Defs: { finished: false, stages: allStages, assembly: true, notGenerated: [{ name: 'openThing', reason: 'no body' }] } });
  assert.match(reasonOf(nextStep(view)), /openThing: no body/);
});

void test('notebook and the automatic turn not used: the Improve', () => {
  assert.equal(commandOf(nextStep(ready({ hasNotebook: true, hasEligibleMust: true }))),
    `@@agentImproveSolution {"moduleName":"${m}","mode":"notes"}`);
});

void test('eligible must and the automatic turn not used: the New Release', () => {
  assert.equal(commandOf(nextStep(ready({ hasEligibleMust: true }))),
    `@@agentNewReleasePrompt {"moduleName":"${m}","improve":"must"}`);
});

void test('the second automatic turn does not start, not even with a new notebook', () => {
  assert.equal(nextStep(ready({ automaticUsed: true, hasNotebook: true, hasEligibleMust: true })).kind, 'done');
});

void test('materialize L2 and L1', () => {
  const missing: ReadinessVerdict = { state: 'repeat', reason: 'missing' };
  assert.equal(commandOf(nextStep(ready({ l2Materialized: missing }))), `@@agentMaterializeL2 ${m}`);
  assert.equal(commandOf(nextStep(ready({ l1Materialized: { materialize: missing, smoke: unproven } }))),
    `@@agentMaterializeL1 {"scope":"${m}"}`);
  const failed: ReadinessVerdict = { state: 'failed', reason: 'not_approved: x' };
  assert.equal(commandOf(nextStep(ready({ l2Materialized: failed }))), `@@agentMaterializeL2 ${m}`);
  assert.match(reasonOf(nextStep(ready({ l2Materialized: failed }), [`@@agentMaterializeL2 ${m}`])), /not_approved/);
  const open = ready({ l1Materialized: { materialize: failed, smoke: unproven } });
  assert.equal(commandOf(nextStep(open)), `@@agentMaterializeL1 {"scope":"${m}"}`);
  assert.match(reasonOf(nextStep(open, [`@@agentMaterializeL1 {"report":true,"scope":"${m}"}`])), /not_approved/);
});

void test('smoke, then the final report', () => {
  const smoke = (verdict: ReadinessVerdict): ChainStep => nextStep(ready({ l1Materialized: { materialize: done, smoke: verdict } }));
  assert.deepEqual(smoke({ state: 'failed', reason: 'smoke: missing' }),
    { kind: 'command', agent: 'cli', command: l1SmokeCommand(project, m), system: true });
  assert.equal(commandOf(smoke(done)), `@@agentMaterializeL1 {"report":true,"scope":"${m}"}`);
});

void test('a smoke with blocks stops', () => {
  const view = ready({ l1Materialized: { materialize: done, smoke: { state: 'failed', reason: 'smoke: [{"route":"a"}]' } } });
  assert.match(reasonOf(nextStep(view)), /route/);
});

void test('the creation is closed; with something missing it is not', () => {
  assert.equal(commandOf(nextStep(ready({ creation: { open: true, missing: [], failed: [] } }))), confirm);
  assert.match(reasonOf(nextStep(ready({ creation: { open: true, missing: ['l2 has no .ts'], failed: [] } }))), /l2 has no \.ts/);
});

void test('a ready module has nothing to do, and says the failed tasks', () => {
  assert.deepEqual(nextStep(ready({ creation: { open: false, missing: [], failed: ['page:a'] } })), { kind: 'done', failed: ['page:a'] });
});

void test('a command that changed nothing stops', () => {
  const view = ready({ l2DefsFinished: false });
  assert.match(reasonOf(nextStep(view, [`@@agentDefsL2 ${m}`])), /changed nothing/);
});

void test('a half done stage and /stage newRelease are taken up again, up to 8 times', () => {
  const half = l1Open([{ n: 1 }, { n: 2, complete: false }]);
  const at = refs.findIndex(ref => ref.command.endsWith('/stage newRelease'));
  const release = applied(items(i => i < at ? 'done' : null, () => ({ state: 'repeat', reason: 'repeat' })));
  for (const view of [half, release]) {
    const command = commandOf(nextStep(view));
    assert.equal(commandOf(nextStep(view, Array<string>(8).fill(command))), command);
    assert.match(reasonOf(nextStep(view, Array<string>(9).fill(command))), /repeated 8 times/);
  }
});

void test('after materializing, neither the Improve nor the New Release starts', () => {
  assert.equal(nextStep(ready({ materialized: true, hasNotebook: true, hasEligibleMust: true })).kind, 'done');
});

/** Runs the chain over a fake module: `act` changes it as the agent of the command would. */
function chain(view: ModuleView, act: (command: string, view: ModuleView) => void, failAt?: string): { ran: string[]; end: ChainStep } {
  const ran: string[] = [];
  for (;;) {
    const step = nextStep(view, ran);
    if (step.kind !== 'command' || step.command === failAt) return { ran, end: step };
    assert.ok(ran.length < 40, ran.join('\n'));
    ran.push(step.command);
    act(step.command, view);
  }
}

function newModule(): ModuleView {
  return ready({
    hasModuleDefs: false, request: 'a list of things', creation: null, l2DefsFinished: false,
    l1Defs: { finished: false, stages: null, assembly: false, notGenerated: [] },
    l2Materialized: { state: 'repeat', reason: 'missing' },
    l1Materialized: { materialize: { state: 'repeat', reason: 'missing' }, smoke: { state: 'failed', reason: 'smoke: missing' } },
  });
}

function fakeAgents(withMust: boolean): (command: string, view: ModuleView) => void {
  return (command, view) => {
    const open: ModuleView['creation'] = { open: true, missing: [], failed: [] };
    if (command.startsWith('@@newSolution5')) view.hasModuleDefs = true;
    else if (command === `@@agentPlannerL4 ${m}`) view.creation = open;
    else if (command.startsWith('@@agentDefsL2')) view.l2DefsFinished = true;
    else if (command.includes('/rebuild')) view.l1Defs.stages = [{ n: 1 }];
    else if (command.includes('/stage')) {
      view.l1Defs.stages?.push({ n: view.l1Defs.stages.length + 1 });
      if (view.l1Defs.stages?.length === 6) Object.assign(view.l1Defs, { finished: true, stages: null });
      view.hasNotebook = view.l1Defs.finished;
    } else if (command.startsWith('@@agentImproveSolution')) Object.assign(view, { hasNotebook: false, hasEligibleMust: withMust });
    else if (command.startsWith('@@agentNewReleasePrompt')) Object.assign(view, { automaticUsed: true, hasEligibleMust: false, change: { state: 'toReview' } });
    else if (command.startsWith('@@agentReviewSolution')) view.change = { state: 'reviewed', outputRoot: 'root', hasEffort: false };
    else if (command.includes('/candidate')) view.change = { state: 'reviewed', outputRoot: 'root', hasEffort: true };
    else if (command.includes('/adopt')) view.change = { state: 'adopted' };
    else if (command.includes('/apply')) view.change = { state: 'applied', commands: items(i => i === 0 ? null : 'done') };
    else if (command === confirm && view.change) Object.assign(view, { change: null, hasNotebook: true });
    else if (command === confirm) view.creation = { open: false, missing: [], failed: [] };
    else if (command === `@@agentDefsL2 ${m}`) view.l2DefsFinished = true;
    else if (command === `@@agentMaterializeL2 ${m}`) Object.assign(view, { l2Materialized: 'finished', materialized: true });
    else if (command === `@@agentMaterializeL1 {"scope":"${m}"}`) {
      Object.assign(view.l1Materialized, { materialize: done });
      // The seeds of the L1 write a notebook while materializing.
      Object.assign(view, { materialized: true, hasNotebook: true });
    }
    else if (command === l1SmokeCommand(project, m)) Object.assign(view.l1Materialized, { smoke: done });
    else if (command.includes('"report":true')) view.l1Materialized = 'finished';
    // The only command of the fake application left to run.
    if (view.change?.state === 'applied' && command === refs[0].command) view.change.commands[0].phase = 'done';
  };
}

const beforeTurn = [
  `@@newSolution5 a list of things /fast /rebuild all ${m}`, `@@agentPlannerL4 ${m}`, `@@agentDefsL2 ${m}`,
  `@@agentDefsL1 /rebuild ${m}`, ...[2, 3, 4, 5, 6].map(n => `@@agentDefsL1 /stage ${m} ${n}`),
  `@@agentImproveSolution {"moduleName":"${m}","mode":"notes"}`,
];
const afterTurn = [
  `@@agentMaterializeL2 ${m}`, `@@agentMaterializeL1 {"scope":"${m}"}`, l1SmokeCommand(project, m),
  `@@agentMaterializeL1 {"report":true,"scope":"${m}"}`, confirm,
];

void test('whole sequence without a must', () => {
  const { ran, end } = chain(newModule(), fakeAgents(false));
  assert.deepEqual(ran, [...beforeTurn, ...afterTurn]);
  assert.equal(end.kind, 'done');
});

void test('whole sequence with a must: one automatic turn, though a new notebook appears', () => {
  const view = newModule();
  const { ran, end } = chain(view, fakeAgents(true));
  assert.deepEqual(ran, [...beforeTurn,
    `@@agentNewReleasePrompt {"moduleName":"${m}","improve":"must"}`, `@@agentReviewSolution ${m}`,
    `@@agentPlannerL4 ${m} /candidate root`, `@@agentPlannerL4 ${m} /adopt`, `@@agentPlannerL4 ${m} /apply`,
    refs[0].command, confirm, ...afterTurn]);
  assert.equal(end.kind, 'done');
  assert.equal(view.hasNotebook, true);
});

void test('a restart goes on from the same point', () => {
  const view = newModule();
  const failAt = `@@agentDefsL1 /stage ${m} 4`;
  const first = chain(view, fakeAgents(false), failAt);
  const second = chain(view, fakeAgents(false));
  assert.equal(second.ran[0], failAt);
  assert.deepEqual([...first.ran, ...second.ran], [...beforeTurn, ...afterTurn]);
});

const improve = `@@agentImproveSolution {"moduleName":"${m}","mode":"notes"}`;

void test('no must, a new notebook after materializing: one Improve to the end', () => {
  const view = newModule();
  const { ran, end } = chain(view, fakeAgents(false));
  assert.equal(ran.filter(command => command === improve).length, 1);
  assert.equal(view.hasNotebook, true);
  assert.equal(end.kind, 'done');
});

void test('no notebook from the defs, one from the seeds: no Improve', () => {
  const view = newModule();
  const act = fakeAgents(false);
  const { ran, end } = chain(view, (command, seen) => {
    act(command, seen);
    if (command.includes('/stage')) seen.hasNotebook = false;
  });
  assert.equal(ran.includes(improve), false);
  assert.equal(view.hasNotebook, true);
  assert.equal(end.kind, 'done');
});

void test('a restart in the middle of materializing: no Improve', () => {
  const view = newModule();
  const act = fakeAgents(false);
  const noDefsNotebook = (command: string, seen: ModuleView): void => {
    act(command, seen);
    if (command.includes('/stage')) seen.hasNotebook = false;
  };
  const first = chain(view, noDefsNotebook, l1SmokeCommand(project, m));
  assert.equal(view.hasNotebook, true);
  const second = chain(view, noDefsNotebook);
  assert.equal([...first.ran, ...second.ran].includes(improve), false);
  assert.equal(second.ran[0], l1SmokeCommand(project, m));
  assert.equal(second.end.kind, 'done');
});
