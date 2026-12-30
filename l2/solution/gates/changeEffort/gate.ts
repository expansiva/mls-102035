import {
  CHANGE_EFFORT_SCHEMA_VERSION,
  L4_DIFF_KINDS,
  L4_DIFF_OPS,
  POOL_DEVICES,
  type ChangeEffortFile,
  type ChangeEffortMerged,
  type EffortAgentRef,
  type EffortAnswer,
  type EffortMaster,
  type EffortUnitRef,
  type L4DiffItem,
  EFFORT_UNIT_KINDS,
  EFFORT_MASTER_KINDS,
  EFFORT_ANSWER_STATUSES,
  EFFORT_CONTRACT_VALUES,
  CHANGE_EFFORT_STATUSES,
} from '/_102035_/l2/solution/poolPlan.js';
import type { PlanEffortList, PlanTaskDo } from '/_102035_/l2/solution/plan/types.js';

const PLAN_DO: readonly PlanTaskDo[] = ['create', 'change', 'remove'];

export type ChangeEffortIssue = { code: string; path: string };

export type ChangeEffortGateResult =
  | { ok: true; file: ChangeEffortFile }
  | { ok: false; issues: ChangeEffortIssue[] };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function masterKey(master: EffortMaster): string {
  return `${master.project}\0${master.kind}\0${master.device}`;
}

type MergedUnit = EffortUnitRef & { project: string };

function mergedKey(unit: MergedUnit): string {
  return `${unit.project}\0${unit.kind}\0${unit.id}`;
}

function push(issues: ChangeEffortIssue[], code: string, path: string) {
  issues.push({ code, path });
}

function readString(issues: ChangeEffortIssue[], value: unknown, path: string): string | undefined {
  if (typeof value !== 'string') {
    push(issues, 'schema', path);
    return undefined;
  }
  return value;
}

function readUnit(issues: ChangeEffortIssue[], value: unknown, path: string): EffortUnitRef | undefined {
  if (!isRecord(value)) {
    push(issues, 'schema', path);
    return undefined;
  }
  const kind = value.kind;
  const id = readString(issues, value.id, `${path}.id`);
  const unitPath = readString(issues, value.path, `${path}.path`);
  if (typeof kind !== 'string' || !(EFFORT_UNIT_KINDS as readonly string[]).includes(kind)) {
    push(issues, 'schema', `${path}.kind`);
    return undefined;
  }
  if (id === undefined || unitPath === undefined) return undefined;
  return { kind: kind as EffortUnitRef['kind'], id, path: unitPath };
}

function readUnits(issues: ChangeEffortIssue[], value: unknown, path: string): EffortUnitRef[] | undefined {
  if (!Array.isArray(value)) {
    push(issues, 'schema', path);
    return undefined;
  }
  const units: EffortUnitRef[] = [];
  let ok = true;
  for (let i = 0; i < value.length; i++) {
    const unit = readUnit(issues, value[i], `${path}[${i}]`);
    if (!unit) ok = false;
    else units.push(unit);
  }
  return ok ? units : undefined;
}

function readAgent(issues: ChangeEffortIssue[], value: unknown, path: string): EffortAgentRef | undefined {
  if (!isRecord(value)) {
    push(issues, 'schema', path);
    return undefined;
  }
  const agent = readString(issues, value.agent, `${path}.agent`);
  const command = readString(issues, value.command, `${path}.command`);
  if (agent === undefined || command === undefined) return undefined;
  return { agent, command };
}

function readAgents(issues: ChangeEffortIssue[], value: unknown, path: string): EffortAgentRef[] | undefined {
  if (!Array.isArray(value)) {
    push(issues, 'schema', path);
    return undefined;
  }
  const agents: EffortAgentRef[] = [];
  let ok = true;
  for (let i = 0; i < value.length; i++) {
    const agent = readAgent(issues, value[i], `${path}[${i}]`);
    if (!agent) ok = false;
    else agents.push(agent);
  }
  return ok ? agents : undefined;
}

function readMaster(issues: ChangeEffortIssue[], value: unknown, path: string): EffortMaster | undefined {
  if (!isRecord(value)) {
    push(issues, 'schema', path);
    return undefined;
  }
  const project = readString(issues, value.project, `${path}.project`);
  const kind = value.kind;
  const device = value.device;
  if (typeof kind !== 'string' || !(EFFORT_MASTER_KINDS as readonly string[]).includes(kind)) {
    push(issues, 'schema', `${path}.kind`);
  }
  if (typeof device !== 'string' || !(POOL_DEVICES as readonly string[]).includes(device)) {
    push(issues, 'schema', `${path}.device`);
  }
  if (
    project === undefined
    || typeof kind !== 'string'
    || !(EFFORT_MASTER_KINDS as readonly string[]).includes(kind)
    || typeof device !== 'string'
    || !(POOL_DEVICES as readonly string[]).includes(device)
  ) {
    return undefined;
  }
  return { project, kind: kind as EffortMaster['kind'], device: device as EffortMaster['device'] };
}

function readItem(issues: ChangeEffortIssue[], value: unknown, path: string): L4DiffItem | undefined {
  if (!isRecord(value)) {
    push(issues, 'schema', path);
    return undefined;
  }
  const changeId = readString(issues, value.changeId, `${path}.changeId`);
  const entity = readString(issues, value.entity, `${path}.entity`);
  const source = readString(issues, value.source, `${path}.source`);
  const kind = value.kind;
  const op = value.op;
  if (typeof kind !== 'string' || !(L4_DIFF_KINDS as readonly string[]).includes(kind)) {
    push(issues, 'schema', `${path}.kind`);
  }
  if (typeof op !== 'string' || !(L4_DIFF_OPS as readonly string[]).includes(op)) {
    push(issues, 'schema', `${path}.op`);
  }
  if (
    changeId === undefined
    || entity === undefined
    || source === undefined
    || typeof kind !== 'string'
    || !(L4_DIFF_KINDS as readonly string[]).includes(kind)
    || typeof op !== 'string'
    || !(L4_DIFF_OPS as readonly string[]).includes(op)
  ) {
    return undefined;
  }
  const item: L4DiffItem = { changeId, kind: kind as L4DiffItem['kind'], op: op as L4DiffItem['op'], entity, source };
  if ('before' in value) item.before = value.before;
  if ('after' in value) item.after = value.after;
  return item;
}

function readAnswer(
  issues: ChangeEffortIssue[],
  value: unknown,
  path: string,
  itemId: string,
): EffortAnswer | undefined {
  if (!isRecord(value)) {
    push(issues, 'schema', path);
    return undefined;
  }
  const master = readMaster(issues, value.master, `${path}.master`);
  const item = readString(issues, value.item, `${path}.item`);
  const status = value.status;
  if (item !== undefined && item !== itemId) push(issues, 'schema', `${path}.item`);
  if (typeof status !== 'string' || !(EFFORT_ANSWER_STATUSES as readonly string[]).includes(status)) {
    push(issues, 'schema', `${path}.status`);
  }
  const create = readUnits(issues, value.create, `${path}.create`);
  const regenerateDefs = readUnits(issues, value.regenerateDefs, `${path}.regenerateDefs`);
  const materialize = readUnits(issues, value.materialize, `${path}.materialize`);
  const remove = readUnits(issues, value.remove, `${path}.remove`);
  const runAgents = readAgents(issues, value.runAgents, `${path}.runAgents`);
  const contract = value.contract;
  if (typeof contract !== 'string' || !(EFFORT_CONTRACT_VALUES as readonly string[]).includes(contract)) {
    push(issues, 'schema', `${path}.contract`);
  }
  let abend: { reason: string } | undefined;
  if ('abend' in value && value.abend !== undefined) {
    if (!isRecord(value.abend)) push(issues, 'schema', `${path}.abend`);
    else {
      const reason = readString(issues, value.abend.reason, `${path}.abend.reason`);
      if (reason !== undefined) abend = { reason };
    }
  }
  if (status === 'abend' && !abend) push(issues, 'schema', `${path}.abend`);
  if (status === 'computed' && abend) push(issues, 'schema', `${path}.abend`);
  let presentation = false;
  if ('presentation' in value && value.presentation !== undefined) {
    if (value.presentation !== true) push(issues, 'schema', `${path}.presentation`);
    else presentation = true;
  }
  if (
    !master
    || item === undefined
    || item !== itemId
    || typeof status !== 'string'
    || !(EFFORT_ANSWER_STATUSES as readonly string[]).includes(status)
    || !create
    || !regenerateDefs
    || !materialize
    || !remove
    || !runAgents
    || typeof contract !== 'string'
    || !(EFFORT_CONTRACT_VALUES as readonly string[]).includes(contract)
    || (status === 'abend' && !abend)
    || (status === 'computed' && abend)
    || ('presentation' in value && value.presentation !== undefined && value.presentation !== true)
  ) {
    return undefined;
  }
  const answer: EffortAnswer = {
    master,
    item,
    status: status as EffortAnswer['status'],
    create,
    regenerateDefs,
    materialize,
    remove,
    runAgents,
    contract: contract as EffortAnswer['contract'],
  };
  if (abend) answer.abend = abend;
  if (presentation) answer.presentation = true;
  return answer;
}

function sameMaster(a: EffortMaster, b: EffortMaster): boolean {
  return a.project === b.project && a.kind === b.kind && a.device === b.device;
}

function sameMergedUnit(a: MergedUnit, b: MergedUnit): boolean {
  return a.project === b.project && a.kind === b.kind && a.id === b.id && a.path === b.path;
}

function sameAgent(a: EffortAgentRef, b: EffortAgentRef): boolean {
  return a.agent === b.agent && a.command === b.command;
}

function sortUnits(units: MergedUnit[]): MergedUnit[] {
  return [...units].sort((a, b) => mergedKey(a).localeCompare(mergedKey(b)) || a.path.localeCompare(b.path));
}

function readMergedUnit(issues: ChangeEffortIssue[], value: unknown, path: string): MergedUnit | undefined {
  const unit = readUnit(issues, value, path);
  if (!isRecord(value)) return undefined;
  const project = readString(issues, value.project, `${path}.project`);
  if (!unit || project === undefined) return undefined;
  return { project, kind: unit.kind, id: unit.id, path: unit.path };
}

function readMergedUnits(issues: ChangeEffortIssue[], value: unknown, path: string): MergedUnit[] | undefined {
  if (!Array.isArray(value)) {
    push(issues, 'schema', path);
    return undefined;
  }
  const units: MergedUnit[] = [];
  let ok = true;
  for (let i = 0; i < value.length; i++) {
    const unit = readMergedUnit(issues, value[i], `${path}[${i}]`);
    if (!unit) ok = false;
    else units.push(unit);
  }
  return ok ? units : undefined;
}

function sortAgents(agents: EffortAgentRef[]): EffortAgentRef[] {
  return [...agents].sort((a, b) => a.agent.localeCompare(b.agent) || a.command.localeCompare(b.command));
}

function collectUnits(answers: EffortAnswer[], pick: (answer: EffortAnswer) => EffortUnitRef[]): Map<string, MergedUnit> {
  const units = new Map<string, MergedUnit>();
  for (const answer of answers) {
    for (const unit of pick(answer)) {
      const merged = { project: answer.master.project, kind: unit.kind, id: unit.id, path: unit.path };
      units.set(mergedKey(merged), merged);
    }
  }
  return units;
}

/** União por `project + kind + id` (project do master da resposta): `remove` vence `regenerateDefs` e `materialize`; `regenerateDefs` vence `materialize`; abend entra por item e master. */
export function mergeChangeEffort(perItem: Array<{ item: string; answers: EffortAnswer[] }>): ChangeEffortMerged {
  const allAnswers = perItem.flatMap(row => row.answers);
  const create = collectUnits(allAnswers, answer => answer.create);
  const regen = collectUnits(allAnswers, answer => answer.regenerateDefs);
  const remove = collectUnits(allAnswers, answer => answer.remove);
  for (const key of remove.keys()) regen.delete(key);
  const agents = new Map<string, EffortAgentRef>();
  const abend: ChangeEffortMerged['abend'] = [];
  const material = new Map<string, MergedUnit>();

  for (const row of perItem) {
    for (const answer of row.answers) {
      for (const agent of answer.runAgents) agents.set(`${agent.agent}\0${agent.command}`, agent);
      if (answer.status === 'abend' && answer.abend) {
        abend.push({ item: row.item, master: answer.master, reason: answer.abend.reason });
      }
      for (const unit of answer.materialize) {
        const merged = { project: answer.master.project, kind: unit.kind, id: unit.id, path: unit.path };
        const key = mergedKey(merged);
        if (!regen.has(key) && !remove.has(key)) material.set(key, merged);
      }
    }
  }

  abend.sort((a, b) =>
    a.item.localeCompare(b.item)
    || masterKey(a.master).localeCompare(masterKey(b.master))
    || a.reason.localeCompare(b.reason));

  return {
    create: sortUnits([...create.values()]),
    regenerateDefs: sortUnits([...regen.values()]),
    materialize: sortUnits([...material.values()]),
    remove: sortUnits([...remove.values()]),
    runAgents: sortAgents([...agents.values()]),
    abend,
  };
}

export function changeEffortFileStatus(perItem: Array<{ item: string; answers: EffortAnswer[] }>): ChangeEffortFile['status'] {
  const merged = mergeChangeEffort(perItem);
  if (merged.abend.length > 0) return 'blocked';
  for (const row of perItem) {
    for (const answer of row.answers) {
      if (answer.contract === 'change') return 'contract';
    }
  }
  return 'simple';
}

function sameMerged(a: ChangeEffortMerged, b: ChangeEffortMerged): boolean {
  const units = (left: MergedUnit[], right: MergedUnit[]) =>
    left.length === right.length && left.every((unit, i) => sameMergedUnit(unit, right[i]!));
  const agents = (left: EffortAgentRef[], right: EffortAgentRef[]) =>
    left.length === right.length && left.every((agent, i) => sameAgent(agent, right[i]!));
  const abends = a.abend.length === b.abend.length && a.abend.every((row, i) => {
    const other = b.abend[i]!;
    return row.item === other.item && row.reason === other.reason && sameMaster(row.master, other.master);
  });
  return units(a.create, b.create)
    && units(a.regenerateDefs, b.regenerateDefs)
    && units(a.materialize, b.materialize)
    && units(a.remove, b.remove)
    && agents(a.runAgents, b.runAgents)
    && abends;
}

function readMerged(issues: ChangeEffortIssue[], value: unknown, path: string): ChangeEffortMerged | undefined {
  if (!isRecord(value)) {
    push(issues, 'schema', path);
    return undefined;
  }
  const create = readMergedUnits(issues, value.create, `${path}.create`);
  const regenerateDefs = readMergedUnits(issues, value.regenerateDefs, `${path}.regenerateDefs`);
  const materialize = readMergedUnits(issues, value.materialize, `${path}.materialize`);
  const remove = readMergedUnits(issues, value.remove, `${path}.remove`);
  const runAgents = readAgents(issues, value.runAgents, `${path}.runAgents`);
  if (!Array.isArray(value.abend)) {
    push(issues, 'schema', `${path}.abend`);
    return undefined;
  }
  const abend: ChangeEffortMerged['abend'] = [];
  let abendOk = true;
  for (let i = 0; i < value.abend.length; i++) {
    const row = value.abend[i];
    const rowPath = `${path}.abend[${i}]`;
    if (!isRecord(row)) {
      push(issues, 'schema', rowPath);
      abendOk = false;
      continue;
    }
    const item = readString(issues, row.item, `${rowPath}.item`);
    const master = readMaster(issues, row.master, `${rowPath}.master`);
    const reason = readString(issues, row.reason, `${rowPath}.reason`);
    if (item === undefined || !master || reason === undefined) abendOk = false;
    else abend.push({ item, master, reason });
  }
  if (!create || !regenerateDefs || !materialize || !remove || !runAgents || !abendOk) return undefined;
  return { create, regenerateDefs, materialize, remove, runAgents, abend };
}

export function validateChangeEffort(value: unknown): ChangeEffortGateResult {
  const issues: ChangeEffortIssue[] = [];
  if (!isRecord(value)) return { ok: false, issues: [{ code: 'schema', path: '' }] };

  if (value.schemaVersion !== CHANGE_EFFORT_SCHEMA_VERSION) push(issues, 'schema', 'schemaVersion');
  const moduleName = readString(issues, value.module, 'module');

  let base: ChangeEffortFile['base'] | undefined;
  if (!isRecord(value.base)) push(issues, 'schema', 'base');
  else {
    const baseId = readString(issues, value.base.baseId, 'base.baseId');
    const revisionId = readString(issues, value.base.revisionId, 'base.revisionId');
    const candidateRoot = readString(issues, value.base.candidateRoot, 'base.candidateRoot');
    if (baseId !== undefined && revisionId !== undefined && candidateRoot !== undefined) {
      base = { baseId, revisionId, candidateRoot };
    }
  }

  const changeIds = new Set<string>();
  let items: L4DiffItem[] | undefined;
  let requestText: string | undefined;
  if (!isRecord(value.request)) push(issues, 'schema', 'request');
  else {
    requestText = readString(issues, value.request.text, 'request.text');
    if (!Array.isArray(value.request.items)) push(issues, 'schema', 'request.items');
    else {
      items = [];
      for (let i = 0; i < value.request.items.length; i++) {
        const item = readItem(issues, value.request.items[i], `request.items[${i}]`);
        if (!item) items = undefined;
        else if (items) {
          items.push(item);
          changeIds.add(item.changeId);
        }
      }
    }
  }

  let masters: EffortMaster[] | undefined;
  if (!Array.isArray(value.masters)) push(issues, 'schema', 'masters');
  else {
    masters = [];
    for (let i = 0; i < value.masters.length; i++) {
      const master = readMaster(issues, value.masters[i], `masters[${i}]`);
      if (!master) masters = undefined;
      else if (masters) masters.push(master);
    }
  }

  let perItem: ChangeEffortFile['perItem'] | undefined;
  if (!Array.isArray(value.perItem)) push(issues, 'schema', 'perItem');
  else {
    perItem = [];
    for (let i = 0; i < value.perItem.length; i++) {
      const row = value.perItem[i];
      const rowPath = `perItem[${i}]`;
      if (!isRecord(row)) {
        push(issues, 'schema', rowPath);
        perItem = undefined;
        continue;
      }
      const item = readString(issues, row.item, `${rowPath}.item`);
      if (item !== undefined && !changeIds.has(item)) push(issues, 'unknown-item', `${rowPath}.item`);
      if (!Array.isArray(row.answers)) {
        push(issues, 'schema', `${rowPath}.answers`);
        perItem = undefined;
        continue;
      }
      const answers: EffortAnswer[] = [];
      let answersOk = item !== undefined;
      for (let j = 0; j < row.answers.length; j++) {
        const answer = readAnswer(issues, row.answers[j], `${rowPath}.answers[${j}]`, item ?? '');
        if (!answer) answersOk = false;
        else {
          answers.push(answer);
          if (masters && !masters.some((master) => sameMaster(master, answer.master))) {
            push(issues, 'unknown-master', `${rowPath}.answers[${j}].master`);
          }
        }
      }
      if (perItem && answersOk && item !== undefined) perItem.push({ item, answers });
      else perItem = undefined;
    }
  }

  const merged = readMerged(issues, value.merged, 'merged');

  let untouched: ChangeEffortFile['untouched'] | undefined;
  if (!isRecord(value.untouched)) push(issues, 'schema', 'untouched');
  else {
    const count = value.untouched.count;
    const sealHash = readString(issues, value.untouched.sealHash, 'untouched.sealHash');
    if (typeof count !== 'number' || !Number.isInteger(count)) push(issues, 'schema', 'untouched.count');
    else if (count < 0) push(issues, 'untouched-count', 'untouched.count');
    if (typeof count === 'number' && Number.isInteger(count) && count >= 0 && sealHash !== undefined) {
      untouched = { count, sealHash };
    }
  }

  const status = value.status;
  if (typeof status !== 'string' || !(CHANGE_EFFORT_STATUSES as readonly string[]).includes(status)) {
    push(issues, 'schema', 'status');
  }

  let lists: { l2: PlanEffortList; l1: PlanEffortList } | undefined;
  let listsOk = true;
  if (value.lists !== undefined) {
    if (!isRecord(value.lists)) {
      push(issues, 'schema', 'lists');
      listsOk = false;
    } else {
      const l2 = readEffortSide(issues, value.lists.l2, 'l2');
      const l1 = readEffortSide(issues, value.lists.l1, 'l1');
      if (l2 && l1) lists = { l2, l1 };
      else listsOk = false;
    }
  }

  if (perItem && merged) {
    const expected = mergeChangeEffort(perItem);
    if (!sameMerged(merged, expected)) push(issues, 'merged-mismatch', 'merged');
    const expectedStatus = changeEffortFileStatus(perItem);
    if ((CHANGE_EFFORT_STATUSES as readonly string[]).includes(status as string)) {
      if (status !== expectedStatus) push(issues, 'status', 'status');
    }
  }

  if (
    issues.length > 0
    || moduleName === undefined
    || !base
    || requestText === undefined
    || !items
    || !masters
    || !perItem
    || !merged
    || !untouched
    || typeof status !== 'string'
    || !(CHANGE_EFFORT_STATUSES as readonly string[]).includes(status)
    || !listsOk
  ) {
    return { ok: false, issues };
  }

  const file: ChangeEffortFile = {
    schemaVersion: CHANGE_EFFORT_SCHEMA_VERSION,
    module: moduleName,
    base,
    request: { text: requestText, items },
    masters,
    perItem,
    merged,
    untouched,
    status: status as ChangeEffortFile['status'],
    ...(lists ? { lists } : {}),
  };
  return { ok: true, file };
}

/** '' when the value has the shape of `PlanEffortList`. `side` when the file is of one side. */
function effortListProblem(value: unknown, side?: 'l2' | 'l1'): string {
  if (!isRecord(value)) return 'it is not a JSON object';
  if (value.side !== 'l2' && value.side !== 'l1') return "'side' must be 'l2' or 'l1'";
  if (side && value.side !== side) return `'side' is '${String(value.side)}', expected '${side}'`;
  if (typeof value.all !== 'boolean') return "'all' is missing";
  if (!Array.isArray(value.items)) return "'items' is not a list";
  for (const item of value.items) {
    if (!isRecord(item)) return "'items' has an item that is not an object";
    if (typeof item.item !== 'string' || !item.item) return "'items' has an item without 'item'";
    if (!PLAN_DO.includes(item.do as PlanTaskDo)) return `'items' item '${String(item.item)}' has no valid 'do'`;
    if (typeof item.why !== 'string') return `'items' item '${String(item.item)}' has no 'why'`;
  }
  if (value.estimate !== undefined) {
    if (!isRecord(value.estimate) || !Number.isFinite(value.estimate.usd) || !Number.isFinite(value.estimate.minutes)) {
      return "'estimate' must be 'usd' and 'minutes'";
    }
  }
  if (value.testFile !== undefined) {
    if (!isRecord(value.testFile) || typeof value.testFile.path !== 'string' || !value.testFile.path) return "'testFile.path' is missing";
    if (!Array.isArray(value.testFile.left) || value.testFile.left.some(row => typeof row !== 'string')) {
      return "'testFile.left' is not a list of strings";
    }
  }
  return '';
}

export function asEffortList(value: unknown, side?: 'l2' | 'l1'): PlanEffortList {
  const problem = effortListProblem(value, side);
  if (problem) throw new Error(problem);
  const row = value as PlanEffortList;
  return {
    side: row.side,
    all: row.all,
    items: row.items.map(item => ({ item: item.item, do: item.do, why: item.why })),
    ...(row.estimate ? { estimate: { usd: row.estimate.usd, minutes: row.estimate.minutes } } : {}),
    ...(row.testFile ? { testFile: { path: row.testFile.path, left: [...row.testFile.left] } } : {}),
  };
}

function readEffortSide(issues: ChangeEffortIssue[], value: unknown, side: 'l2' | 'l1'): PlanEffortList | undefined {
  try {
    return asEffortList(value, side);
  } catch {
    push(issues, 'schema', `lists.${side}`);
    return undefined;
  }
}
