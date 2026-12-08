/// <mls fileReference="_102035_/l2/solution/workflowTasks.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { readNs5WorkflowTasks } from '/_102035_/l2/solution/workflowTasks.js';
import { NS5_WORKFLOW_TASKS_SCHEMA_VERSION } from '/_102035_/l2/solution/workflowTasks.js';

const source = readFileSync(new URL('./workflowTasks.ts', import.meta.url), 'utf8');

function file(tasks: unknown[]): unknown {
  return {
    schemaVersion: NS5_WORKFLOW_TASKS_SCHEMA_VERSION,
    moduleName: 'sample',
    processes: [{
      processId: 'flow',
      title: 'Flow',
      description: 'A flow.',
      trigger: { kind: 'manual', actorRef: 'owner' },
      tasks,
    }],
    journeyDecisions: [],
  };
}

function one(tasks: unknown[]) {
  const read = readNs5WorkflowTasks(file(tasks));
  assert.equal(read.ok, true);
  if (!read.ok) return undefined;
  return read.file.processes[0]?.tasks[0];
}

void test('workflowTasks.ts stays a pure file', () => {
  assert.equal(/node:|\/solution\/fs\.js|\/gates\/|agentNewSolution5/.test(source), false);
});

void test('each kind keeps only its own fields', () => {
  const human = one([{
    taskId: 'ask', kind: 'human', actorRef: 'owner', journeyRef: 'askOwner', next: ['pause'], description: 'Ask.',
  }]);
  assert.deepEqual(human, {
    taskId: 'ask', kind: 'human', actorRef: 'owner', journeyRef: 'askOwner', next: ['pause'], description: 'Ask.',
  });

  const alert = one([{
    taskId: 'ping', kind: 'alert', actorRef: 'owner', next: [], description: 'Ping.',
  }]);
  assert.deepEqual(alert, {
    taskId: 'ping', kind: 'alert', actorRef: 'owner', next: [], description: 'Ping.',
  });

  const mechanical = one([{
    taskId: 'write', kind: 'mechanical', entityRef: 'Item', effect: 'update', next: [], description: 'Write.',
  }]);
  assert.equal(mechanical?.kind, 'mechanical');
  if (mechanical?.kind === 'mechanical') {
    assert.equal(mechanical.entityRef, 'Item');
    assert.deepEqual(mechanical.entityEffects, [{ entityId: 'Item', effects: ['update'] }]);
  }

  const llm = one([{
    taskId: 'draft', kind: 'llm', entityRef: 'Note', effect: 'create', actorRef: 'owner', next: ['wait'], description: 'Draft.',
  }]);
  assert.equal(llm?.kind, 'llm');
  if (llm?.kind === 'llm') assert.equal(llm.actorRef, 'owner');

  const wait = one([{ taskId: 'pause', kind: 'wait', next: ['write'], description: 'Pause.' }]);
  assert.deepEqual(wait, {
    taskId: 'pause', kind: 'wait', next: ['write'], description: 'Pause.', wake: { mode: 'none' },
  });
});

void test('entityEffects and the shortcut derive each other, and both entries come back', () => {
  const fromEffects = one([{
    taskId: 'write',
    kind: 'mechanical',
    entityEffects: [
      { entityId: 'Item', effects: ['list', 'update'] },
      { entityId: 'Note', effects: ['create'] },
    ],
    next: [],
    description: 'Write two.',
  }]);
  assert.equal(fromEffects?.kind, 'mechanical');
  if (fromEffects?.kind !== 'mechanical') return;
  assert.equal(fromEffects.entityRef, 'Item');
  assert.equal(fromEffects.effect, 'update');
  assert.deepEqual(fromEffects.entityEffects, [
    { entityId: 'Item', effects: ['list', 'update'] },
    { entityId: 'Note', effects: ['create'] },
  ]);

  const fromShortcut = one([{
    taskId: 'open', kind: 'llm', entityRef: 'Note', effect: 'create', next: [], description: 'Open.',
  }]);
  if (fromShortcut?.kind !== 'llm') return;
  assert.deepEqual(fromShortcut.entityEffects, [{ entityId: 'Note', effects: ['create'] }]);
});

void test('a missing wake is none and a recorded wake stays', () => {
  const periodic = one([{
    taskId: 'pause', kind: 'wait', next: [], description: 'Pause.', wake: { mode: 'periodic', every: 'P1D' },
  }]);
  assert.deepEqual(periodic && 'wake' in periodic ? periodic.wake : undefined, { mode: 'periodic', every: 'P1D' });
});

void test('a field of another kind is refused', () => {
  const human = readNs5WorkflowTasks(file([{
    taskId: 'ask', kind: 'human', actorRef: 'owner', journeyRef: 'askOwner', entityRef: 'Item', next: [], description: 'Ask.',
  }]));
  assert.equal(human.ok, false);
  if (!human.ok) assert.match(human.problems.map(item => item.message).join('\n'), /entityRef is not a field of a human task/);

  const alert = readNs5WorkflowTasks(file([{
    taskId: 'ping', kind: 'alert', actorRef: 'owner', journeyRef: 'askOwner', next: [], description: 'Ping.',
  }]));
  assert.equal(alert.ok, false);
  if (!alert.ok) assert.match(alert.problems.map(item => item.path).join('\n'), /journeyRef/);
});

void test('a missing required field stays missing', () => {
  const human = readNs5WorkflowTasks(file([{
    taskId: 'ask', kind: 'human', journeyRef: 'askOwner', next: [], description: 'Ask.',
  }]));
  assert.equal(human.ok, false);
  if (!human.ok) {
    assert.match(human.problems.map(item => item.message).join('\n'), /actorRef is missing/);
    assert.equal(JSON.stringify(human).includes('actorRef:""'), false);
  }

  const automatic = readNs5WorkflowTasks(file([{
    taskId: 'write', kind: 'mechanical', next: [], description: 'Write.',
  }]));
  assert.equal(automatic.ok, false);
});

void test('the shortcut must match the first entry, and a transition needs transitionRef', () => {
  const differentRef = readNs5WorkflowTasks(file([{
    taskId: 'write',
    kind: 'mechanical',
    entityRef: 'Note',
    effect: 'update',
    entityEffects: [{ entityId: 'Item', effects: ['update'] }],
    next: [],
    description: 'Write.',
  }]));
  assert.equal(differentRef.ok, false);
  if (!differentRef.ok) assert.match(differentRef.problems.map(item => item.message).join('\n'), /entityRef differs/);

  const differentEffect = readNs5WorkflowTasks(file([{
    taskId: 'write',
    kind: 'llm',
    entityRef: 'Item',
    effect: 'create',
    entityEffects: [{ entityId: 'Item', effects: ['update'] }],
    next: [],
    description: 'Write.',
  }]));
  assert.equal(differentEffect.ok, false);
  if (!differentEffect.ok) assert.match(differentEffect.problems.map(item => item.message).join('\n'), /effect is not among the effects of the first entityEffects entry/);

  const transition = readNs5WorkflowTasks(file([{
    taskId: 'move',
    kind: 'mechanical',
    entityEffects: [{ entityId: 'Item', effects: ['transition'] }],
    next: [],
    description: 'Move.',
  }]));
  assert.equal(transition.ok, false);
  if (!transition.ok) assert.match(transition.problems.map(item => item.message).join('\n'), /transitionRef is missing/);

  const moved = one([{
    taskId: 'move',
    kind: 'mechanical',
    entityRef: 'Item',
    effect: 'transition',
    transitionRef: 'close',
    next: [],
    description: 'Move.',
  }]);
  if (moved?.kind === 'mechanical') assert.equal(moved.transitionRef, 'close');
});

void test('another schema version is refused by name', () => {
  const read = readNs5WorkflowTasks({
    schemaVersion: '2026-09-12-ns5-workflows-v2',
    moduleName: 'sample',
    processes: [],
    journeyDecisions: [],
  });
  assert.equal(read.ok, false);
  if (!read.ok) {
    assert.match(read.problems.map(item => item.message).join('\n'), /2026-09-12-ns5-workflows-v2/);
  }
});

function process(over: Record<string, unknown>): unknown {
  return {
    schemaVersion: NS5_WORKFLOW_TASKS_SCHEMA_VERSION,
    moduleName: 'sample',
    processes: [{ processId: 'flow', title: 'Flow', description: 'A flow.', trigger: { kind: 'manual', actorRef: 'owner' }, tasks: [], ...over }],
    journeyDecisions: [],
  };
}

function problemsOf(value: unknown): string[] {
  const read = readNs5WorkflowTasks(value);
  assert.equal(read.ok, false);
  return read.ok ? [] : read.problems.map(item => `${item.path}: ${item.message}`);
}

void test('l4_p4_338: an effect that is among the effects of the first entry reads, as the workflows50 gate accepts it', () => {
  const task = one([{
    taskId: 'both', kind: 'mechanical', entityRef: 'Item', effect: 'update', next: [], description: 'Write.',
    entityEffects: [{ entityId: 'Item', effects: ['create', 'update'] }],
  }]);
  assert.equal(task?.kind, 'mechanical');
  if (task?.kind === 'mechanical') {
    assert.equal(task.effect, 'update');
    assert.deepEqual(task.entityEffects, [{ entityId: 'Item', effects: ['create', 'update'] }]);
  }
  // an effect that is not in the list of the first entry is refused
  const refused = problemsOf(file([{
    taskId: 'bad', kind: 'mechanical', entityRef: 'Item', effect: 'transition', transitionRef: 'go', next: [], description: 'Write.',
    entityEffects: [{ entityId: 'Item', effects: ['create', 'update'] }],
  }]));
  assert.ok(refused.some(line => /effect is not among the effects of the first entityEffects entry/.test(line)));
  // the derivation of a missing effect is still the first write effect
  const derived = one([{
    taskId: 'derived', kind: 'llm', next: [], description: 'Write.',
    entityEffects: [{ entityId: 'Item', effects: ['list', 'update', 'create'] }],
  }]);
  if (derived?.kind === 'llm') assert.equal(derived.effect, 'update');
});

void test('l4_p4_338: the trigger is a union by kind, and a field of another kind is refused', () => {
  for (const trigger of [
    { kind: 'manual', actorRef: 'owner' },
    { kind: 'scheduled', schedule: 'every month' },
    { kind: 'event', event: 'Item.close' },
  ]) {
    const read = readNs5WorkflowTasks(process({ trigger }));
    assert.equal(read.ok, true);
    if (read.ok) assert.deepEqual(read.file.processes[0]?.trigger, trigger);
  }
  assert.ok(problemsOf(process({ trigger: { kind: 'manual', actorRef: 'owner', schedule: 'daily' } })).some(line => /trigger\.schedule: schedule is not a field of a manual trigger/.test(line)));
  assert.ok(problemsOf(process({ trigger: { kind: 'scheduled' } })).some(line => /trigger\.schedule/.test(line)));
  assert.ok(problemsOf(process({ trigger: { kind: 'event' } })).some(line => /trigger\.event/.test(line)));
  assert.ok(problemsOf(process({ trigger: { kind: 'sometimes' } })).some(line => /trigger\.kind/.test(line)));
  assert.ok(problemsOf(process({ trigger: undefined })).some(line => /trigger/.test(line)));
});

void test('l4_p4_338: functions come back typed and a missing functionId or description is refused', () => {
  const read = readNs5WorkflowTasks(process({
    functions: [
      { functionId: 'answer', description: 'Answers.', receives: 'conn.op' },
      { functionId: 'plain', description: 'Plain.' },
    ],
  }));
  assert.equal(read.ok, true);
  if (read.ok) {
    assert.deepEqual(read.file.processes[0]?.functions, [
      { functionId: 'answer', description: 'Answers.', receives: 'conn.op' },
      { functionId: 'plain', description: 'Plain.' },
    ]);
  }
  const noFunctions = readNs5WorkflowTasks(process({}));
  assert.equal(noFunctions.ok && noFunctions.file.processes[0]?.functions, undefined);
  assert.ok(problemsOf(process({ functions: [{ description: 'No id.' }] })).some(line => /functions\[0\]\.functionId/.test(line)));
  assert.ok(problemsOf(process({ functions: [{ functionId: 'x' }] })).some(line => /functions\[0\]\.description/.test(line)));
  assert.ok(problemsOf(process({ functions: [{ functionId: 'x', description: 'X.', extra: 1 }] })).some(line => /functions\[0\]\.extra/.test(line)));
});

void test('l4_p4_338: journeyDecisions come back typed; processId only when the journey is in a process', () => {
  const read = readNs5WorkflowTasks({
    ...(process({}) as Record<string, unknown>),
    journeyDecisions: [
      { journeyId: 'a', inProcess: false },
      { journeyId: 'b', inProcess: true, processId: 'flow' },
    ],
  });
  assert.equal(read.ok, true);
  if (read.ok) {
    assert.deepEqual(read.file.journeyDecisions, [
      { journeyId: 'a', inProcess: false },
      { journeyId: 'b', inProcess: true, processId: 'flow' },
    ]);
  }
  const bad = (journeyDecisions: unknown[]) => problemsOf({ ...(process({}) as Record<string, unknown>), journeyDecisions });
  assert.ok(bad([{ journeyId: 'b', inProcess: true }]).some(line => /journeyDecisions\[0\]\.processId/.test(line)));
  assert.ok(bad([{ journeyId: 'a', inProcess: false, processId: 'flow' }]).some(line => /journeyDecisions\[0\]\.processId/.test(line)));
  assert.ok(bad([{ inProcess: false }]).some(line => /journeyDecisions\[0\]\.journeyId/.test(line)));
  assert.ok(bad([{ journeyId: 'a' }]).some(line => /journeyDecisions\[0\]\.inProcess/.test(line)));
});
