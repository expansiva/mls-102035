/// <mls fileReference="_102035_/l2/solution/plan/marks.ts" enhancement="_blank"/>

/**
 * What code does with a plan. PURE: no `mls.*`, no I/O.
 *
 * The end of a conversation (`closePlan`): the definition of the screens and of the backend, and the tasks
 * that say what is still to be done, from the definition of before.
 */

import {
  BACKEND_PLAN_SCHEMA_VERSION,
  FRONTEND_PLAN_SCHEMA_VERSION,
  PLAN_MENU_ITEM,
  TOBE_PLAN_SCHEMA_VERSION,
  planAnswerId,
  planContractPath,
  planOperationItem,
  planPageItem,
  planRegisterItem,
  planTableItem,
  type PlanAction,
  type PlanAnswer,
  type PlanConversationEnd,
  type PlanFiles,
  type PlanNote,
  type PlanOperation,
  type PlanPage,
  type PlanPageDraft,
  type PlanRegister,
  type PlanRegisterField,
  type PlanTable,
  type PlanTask,
  type PlanTaskDo,
  type PlanUnanswered,
} from '/_102035_/l2/solution/plan/types.js';
import { PLAN_CREATING_FROM } from '/_102035_/l2/solution/plan/check.js';
import { planSettingsActor } from '/_102035_/l2/solution/plan/actors.js';
import type { Ns5JourneyArtifact } from '/_102035_/l2/solution/types.js';

const WHY_SEPARATOR = '; ';

/** The `why` of a mark: the reasons given, none repeated. An earlier `why` may come in as one of them. */
export function planWhy(reasons: readonly (string | undefined)[]): string {
  return [...new Set(reasons.flatMap(reason => (reason ?? '').split(WHY_SEPARATOR)).map(part => part.trim()))]
    .filter(Boolean)
    .join(WHY_SEPARATOR);
}

/** The tables the settings journeys mark for maintenance (l4_p4_443: `group` and `tables` of the journey). */
export function planMaintainedTables(journeys: readonly Ns5JourneyArtifact[]): Set<string> {
  type Settings = { group?: string; tables?: readonly { entity: string; maintenance?: string }[] };
  return new Set(journeys
    .map(journey => journey as Ns5JourneyArtifact & Settings)
    .filter(journey => journey.group === 'settings')
    .flatMap(journey => (journey.tables ?? []).filter(table => table.maintenance === 'CRUD').map(table => table.entity)));
}

/**
 * The pages as the definition holds them: with the `contract` and the `maintenance` code puts, whatever the
 * draft brought in those keys, and without what is empty (`detail`, `order`, `what`).
 */
export function planDefinitionPages(
  moduleName: string,
  frontend: string,
  drafts: readonly PlanPageDraft[],
  journeys: readonly Ns5JourneyArtifact[],
): PlanPage[] {
  return drafts.map(draft => {
    const page = planPage(moduleName, frontend, draft);
    // Only on a screen of Settings, and only what the journeys of its actor keep.
    const actorRef = planSettingsActor(page, journeys);
    const maintained = planMaintainedTables(journeys.filter(journey => journey.business.actorRef === actorRef));
    return {
      ...page,
      shows: page.shows.map(({ entity, maintenance: _drafted, fields }) =>
        maintained.has(entity)
          ? { entity, maintenance: 'CRUD' as const, fields }
          : { entity, fields }),
      does: page.does.map(withoutEmpty),
    };
  });
}

/** What code writes in `why` and `failed`, by language. A language with no entry reads in English. */
const PLAN_TEXTS = {
  en: {
    created: 'new in the plan',
    changed: 'changed in the plan',
    left: 'left the plan',
    back: 'back in the plan',
    open: 'not closed by the conversation',
    noReason: 'no reason was given',
    unanswered: {
      callFailed: 'the call to the model failed',
      noAnswer: 'no answer came for this action',
      repeated: 'this action was answered more than once',
      refused: 'the answer was refused in every attempt',
    },
    effortTestCannotRead: 'cannot read {path}: {why}',
    effortTestMissingKey: "effortTest.json is missing '{key}'",
    effortSide: { l2: 'Screens', l1: 'Server' },
    everyScreen: 'every screen ({n})',
    wholeServer: 'the whole server',
    nothingLeft: 'nothing',
    estimated: 'estimated {usd} USD, {minutes} min',
    estimatedSum: 'estimated {usd} USD, {minutes} min in all',
    testLeft: 'test file {path}; left out: {left}',
  },
  pt: {
    created: 'novo no plano',
    changed: 'mudou no plano',
    left: 'saiu do plano',
    back: 'voltou ao plano',
    open: 'a conversa não fechou',
    noReason: 'nenhum motivo foi informado',
    unanswered: {
      callFailed: 'a chamada ao modelo falhou',
      noAnswer: 'não veio resposta para esta ação',
      repeated: 'esta ação foi respondida mais de uma vez',
      refused: 'a resposta foi recusada em todas as tentativas',
    },
    effortTestCannotRead: 'não dá para ler {path}: {why}',
    effortTestMissingKey: "falta '{key}' em effortTest.json",
    effortSide: { l2: 'Telas', l1: 'Servidor' },
    everyScreen: 'todas as telas ({n})',
    wholeServer: 'o servidor inteiro',
    nothingLeft: 'nada',
    estimated: 'estimado {usd} USD, {minutes} min',
    estimatedSum: 'estimado {usd} USD, {minutes} min ao todo',
    testLeft: 'arquivo de teste {path}; ficou de fora: {left}',
  },
} as const;

type PlanTexts = (typeof PLAN_TEXTS)[keyof typeof PLAN_TEXTS];

/** `pt-BR` looks for `pt-br`, then `pt`; a language with no texts, or none, is English. */
export function planTexts(userLanguage: string): PlanTexts {
  const tag = userLanguage.trim().toLowerCase();
  const table: Readonly<Record<string, PlanTexts | undefined>> = PLAN_TEXTS;
  return table[tag] ?? table[tag.split('-')[0]] ?? PLAN_TEXTS.en;
}

/** The `failed` of an action with no answer: the sentence of its cause, and the codes of the check if any. */
function unansweredText(texts: PlanTexts, row: Partial<PlanUnanswered>): string {
  const said = texts.unanswered[row.cause ?? 'noAnswer'] ?? texts.unanswered.noAnswer;
  return row.codes?.length ? `${said} (${row.codes.join(', ')})` : said;
}

export interface PlanTaskInput {
  /** Item to the canonical text of its definition, before and now. */
  before: ReadonlyMap<string, string>;
  after: ReadonlyMap<string, string>;
  /** The tasks open before. */
  open: readonly PlanTask[];
  /** Item to why it could not be done now: it has a task with `failed`, in the definition or not. */
  failed?: Readonly<Record<string, string>>;
  /** Item to the reason it left, when a side gave one; without it the `remove` says only that it left. */
  removed?: Readonly<Record<string, string>>;
  /** Items judged now: an earlier `failed` of theirs does not stay. */
  judged?: ReadonlySet<string>;
  /** Of the module: the language of the `why` written now. What is already open stays as written. */
  userLanguage?: string;
}

/**
 * How the task of each item is born, changes or goes away (`menu` has its own rule, `planMenuTask`):
 *
 * | the item                               | open task      | becomes                        |
 * |----------------------------------------|----------------|--------------------------------|
 * | new in the definition                  | none           | `create`                       |
 * | changed in the definition              | `create`       | stays `create`                 |
 * | changed in the definition              | none, `change` | `change`, with the reason      |
 * | left                                   | `create`       | goes away: it was never done   |
 * | left                                   | none, `change` | `remove`, with the reason      |
 * | came back                              | `remove`       | `change`                       |
 * | equal                                  | any            | stays                          |
 */
export function planTasks(input: PlanTaskInput): PlanTask[] {
  const { before, after, open, failed = {}, removed = {}, judged = new Set<string>() } = input;
  const texts = planTexts(input.userLanguage ?? '');
  const openBy = new Map(open.map(task => [task.item, task]));
  const items = new Set([...after.keys(), ...Object.keys(failed), ...before.keys(), ...openBy.keys()]);
  items.delete(PLAN_MENU_ITEM);
  const tasks: PlanTask[] = [];
  for (const item of items) {
    const prior = openBy.get(item);
    const failure = failed[item];
    const was = before.has(item);
    const now = after.get(item);
    if (now === undefined && failure === undefined) {
      if (prior?.do === 'create') continue;
      tasks.push(prior?.do === 'remove' ? { ...prior } : planTask(item, 'remove', removed[item]?.trim() || texts.left));
      continue;
    }
    if (prior?.do === 'remove') {
      tasks.push(planTask(item, 'change', texts.back, failure));
      continue;
    }
    const changed = was && now !== undefined && now !== before.get(item);
    if (!prior) {
      if (!was) tasks.push(planTask(item, 'create', texts.created, failure));
      else if (changed) tasks.push(planTask(item, 'change', texts.changed, failure));
      else if (failure !== undefined) tasks.push(planTask(item, 'change', texts.open, failure));
      continue;
    }
    // A `why` of before may say "changed" in the other language: it is not said twice.
    const said = Object.values(PLAN_TEXTS).some(each => prior.why.split('; ').includes(each.changed));
    const why = prior.do === 'change' && changed ? planWhy([prior.why, said ? '' : texts.changed]) : prior.why;
    const kept = changed || judged.has(item) ? undefined : prior.failed;
    tasks.push(planTask(item, prior.do, why, failure ?? kept));
  }
  return tasks;
}

/**
 * One task for the menu: the order, a label, an icon or an explanation of pages that are already there
 * changed. A page still to be created brings its own entry, and one that left takes it along.
 */
export function planMenuTask(
  before: readonly PlanPage[],
  after: readonly PlanPage[],
  open: readonly PlanTask[],
  userLanguage = '',
): PlanTask | undefined {
  const prior = open.find(task => task.item === PLAN_MENU_ITEM);
  const toCreate = new Set(open.filter(task => task.do === 'create').map(task => task.item));
  const there = new Set(after.map(page => page.pageId));
  const built = new Set(before.map(page => page.pageId).filter(id => there.has(id) && !toCreate.has(planPageItem(id))));
  const menu = (pages: readonly PlanPage[]): string => canonicalPlanJson(pages
    .filter(page => built.has(page.pageId))
    .map(({ pageId, label, icon, explain }) => ({ pageId, label, icon, explain })));
  const changed = menu(before) !== menu(after);
  if (prior) return changed ? planTask(PLAN_MENU_ITEM, prior.do, prior.why) : { ...prior };
  return changed ? planTask(PLAN_MENU_ITEM, 'change', planTexts(userLanguage).changed) : undefined;
}

/** The four files as they were; null for one that does not exist. */
export type PlanFilesBefore = { [Key in keyof PlanFiles]: PlanFiles[Key] | null };

export interface PlanClosed {
  files: PlanFiles;
  /**
   * The `tobe_` to write before the definitions: the final tasks and the `create` of what is going away. If
   * the writing stops in between, running again still sees that it was never done.
   */
  interim: Pick<PlanFiles, 'tobeFrontend' | 'tobeBackend'>;
}

/**
 * The four files at the end of a good conversation. A `can` is an operation; an open `canIf` is an operation
 * and a task with `failed`; a `cannot` or no answer keeps the operation of before, if there was one, and is a
 * task with `failed`. The same input over the result gives the same result.
 */
export function closePlan(
  end: PlanConversationEnd,
  before: PlanFilesBefore,
  journeys: readonly Ns5JourneyArtifact[],
  userLanguage = '',
  removed: Readonly<Record<string, string>> = {},
): PlanClosed {
  const { moduleName, screens } = end;
  const texts = planTexts(userLanguage);
  const pages = planDefinitionPages(moduleName, screens.frontend, screens.pages, journeys);
  const pagesBefore = before.frontend?.pages ?? [];
  const openScreens = before.tobeFrontend?.tasks ?? [];
  const missing = new Map(end.unanswered.map(row => [row.answerId, unansweredText(texts, row)]));
  // A register is one item of both sides: any data of it that changes is a task for each.
  const ownRules = new Map((end.registers ?? []).map(row => [row.entity, row]));
  const registers: PlanRegister[] = (end.built ?? []).map(row => ({ ...row, rules: ownRules.get(row.entity)?.rules ?? [] }));
  const registersBefore = before.backend?.registers ?? [];
  const registerTexts = (rows: readonly PlanRegister[]) => itemTexts(rows, row => planRegisterItem(row.entity), canonicalPlanJson);
  const screenTasks = planTasks({
    before: new Map([...itemTexts(pagesBefore, page => planPageItem(page.pageId), pageText), ...registerTexts(registersBefore)]),
    after: new Map([...itemTexts(pages, page => planPageItem(page.pageId), pageText), ...registerTexts(registers)]),
    open: openScreens,
    removed,
    userLanguage,
  });
  const menu = planMenuTask(pagesBefore, pages, openScreens, userLanguage);
  if (menu) screenTasks.push(menu);

  const previous = new Map((before.backend?.operations ?? []).map(row => [row.operationId, row]));
  const answerById = new Map(end.answers.map(answer => [answer.answerId, answer]));
  // A screen action nobody spoke of is unanswered, never a removal.
  for (const page of pages) {
    for (const action of page.does) {
      const id = planAnswerId(screens.frontend, page.pageId, action.actionId);
      if (!answerById.has(id) && !missing.has(id)) missing.set(id, unansweredText(texts, {}));
    }
  }
  const operations: PlanOperation[] = [];
  const failed: Record<string, string> = {};
  const judged = new Set<string>();
  const notes: PlanNote[] = [];
  const keep = (id: string): void => {
    const old = previous.get(id);
    if (old) operations.push(old);
  };
  for (const answer of answerById.values()) {
    if (missing.has(answer.answerId)) continue;
    const item = planOperationItem(answer.answerId);
    judged.add(item);
    notes.push(...(answer.notes ?? []).map(note => ({ ...note, item })));
    if (answer.answer === 'cannot') {
      failed[item] = answer.missing.what.trim() || texts.noReason;
      keep(answer.answerId);
      continue;
    }
    operations.push(operationOf(answer));
    if (answer.answer === 'canIf') failed[item] = answer.condition.text.trim() || texts.noReason;
  }
  // The rules of a register that did not come leave it with the ones it had, as an operation is kept, and with
  // `failed` on the server side. A new register goes without any.
  for (const { entity } of registers) {
    const item = planRegisterItem(entity);
    judged.add(item);
    const said = missing.get(item) ?? (ownRules.has(entity) ? undefined : unansweredText(texts, {}));
    if (said !== undefined) {
      failed[item] = said;
      ownRules.delete(entity);
    }
    notes.push(...(said === undefined
      ? (ownRules.get(entity)?.notes ?? []).map(note => ({ ...note, item }))
      : (before.tobeBackend?.notes ?? []).filter(note => note.item === item)));
  }
  for (const row of registers) {
    if (failed[planRegisterItem(row.entity)] === undefined) continue;
    row.rules = registersBefore.find(old => old.entity === row.entity)?.rules ?? [];
  }
  for (const [id, said] of missing) {
    if (id.startsWith(planRegisterItem(''))) continue;
    const item = planOperationItem(id);
    failed[item] = said;
    keep(id);
    // With no new answer, the notes of the one before stay.
    notes.push(...(before.tobeBackend?.notes ?? []).filter(note => note.item === item));
  }
  markRegisterOperations(operations, screens.frontend, pages, registers);
  const tables = end.tables.map(({ entity }) => ({ entity }));
  // A `page:` task left by a test of the effort is not an item of this definition: it leaves, and the lists of this
  // version say what is redone. Counted, it would be read as a `remove`.
  const openBackend = (before.tobeBackend?.tasks ?? []).filter(task => !task.item.startsWith(planPageItem('')));
  const backendTasks = planTasks({
    before: new Map([...backendTexts(before.backend?.operations ?? [], before.backend?.tables ?? []), ...registerTexts(registersBefore)]),
    after: new Map([...backendTexts(operations, tables), ...registerTexts(registers)]),
    open: openBackend,
    failed,
    judged,
    removed,
    userLanguage,
  });

  const tobe = (tasks: PlanTask[], kept: readonly PlanNote[]): PlanFiles['tobeFrontend'] =>
    ({ schemaVersion: TOBE_PLAN_SCHEMA_VERSION, moduleName, tasks, notes: [...kept] });
  const files: PlanFiles = {
    frontend: {
      schemaVersion: FRONTEND_PLAN_SCHEMA_VERSION,
      moduleName,
      frontend: screens.frontend,
      pages,
      withoutScreen: screens.withoutScreen.map(row => ({ ...row })),
    },
    backend: {
      schemaVersion: BACKEND_PLAN_SCHEMA_VERSION, moduleName, operations, tables,
      ...(registers.length ? { registers } : {}),
    },
    tobeFrontend: tobe(screenTasks, end.notes.map(note => ({ ...note }))),
    tobeBackend: tobe(backendTasks, notes),
  };
  const withLeaving = (file: PlanFiles['tobeFrontend'], open: readonly PlanTask[]): PlanFiles['tobeFrontend'] => {
    const stay = new Set(file.tasks.map(task => task.item));
    const leaving = open.filter(task => task.do === 'create' && !stay.has(task.item));
    return leaving.length ? { ...file, tasks: [...file.tasks, ...leaving] } : file;
  };
  return {
    files,
    interim: {
      tobeFrontend: withLeaving(files.tobeFrontend, openScreens),
      tobeBackend: withLeaving(files.tobeBackend, openBackend),
    },
  };
}

function planTask(item: string, what: PlanTaskDo, why: string, failed?: string): PlanTask {
  return { item, do: what, why, ...(failed ? { failed } : {}) };
}

function operationOf(answer: PlanAnswer): PlanOperation {
  const { answerId, kind, basis, does, reads, writes } = answer;
  return { operationId: answerId, kind, basis, does, reads, writes };
}

/**
 * A screen action that ONLY creates a record of a register uses the `create` of the register. One that writes
 * anything else is written as any other. The mark is of the plan being closed: an old one does not stay.
 */
function markRegisterOperations(
  operations: PlanOperation[],
  frontend: string,
  pages: readonly PlanPage[],
  registers: readonly PlanRegister[],
): void {
  const kept = new Map(registers.map(row => [row.entity, fieldRefs(row.fields)]));
  // What the register's `create` does not receive would be lost: the mark is only for an action it takes whole.
  const taken = (entity: string, informs: PlanPage['does'][number]['informs']): boolean => informs.every(({ field }) =>
    !!field && (kept.get(entity) ?? []).some(ref => ref === field || ref.startsWith(`${field}.`) || field.startsWith(`${ref}.`)));
  const created = new Map(pages.flatMap(page => page.does.map((action): [string, string | undefined] => {
    const entity = action.kind === 'do' && PLAN_CREATING_FROM.test(action.from[0] ?? '') ? action.from[0].split('.')[0] : undefined;
    return [planAnswerId(frontend, page.pageId, action.actionId), entity && taken(entity, action.informs) ? entity : undefined];
  })));
  operations.forEach((operation, at) => {
    const { register: _old, ...rest } = operation;
    const entity = created.get(operation.operationId);
    const only = !!entity && kept.has(entity) && operation.writes.length > 0
      && operation.writes.every(ref => ref.split('.')[0] === entity);
    operations[at] = only ? { ...rest, register: { entity, operation: 'create' } } : rest;
  });
}

/** Every field a person fills in the register, the ones inside its objects included. */
function fieldRefs(fields: readonly PlanRegisterField[]): string[] {
  return fields.flatMap(field => [field.field, ...fieldRefs(field.fields ?? [])]);
}

/** What makes a page the same page: its label, icon and explanation are of the menu. */
function pageText({ label: _label, icon: _icon, explain: _explain, ...rest }: PlanPage): string {
  return canonicalPlanJson(rest);
}

function itemTexts<T>(list: readonly T[], itemOf: (row: T) => string, textOf: (row: T) => string): Map<string, string> {
  const texts = new Map<string, string>();
  for (const row of list) {
    const item = itemOf(row);
    if (texts.has(item)) throw new Error(`[l4Plan] '${item}' appears twice in the plan.`);
    texts.set(item, textOf(row));
  }
  return texts;
}

function backendTexts(operations: readonly PlanOperation[], tables: readonly PlanTable[]): Map<string, string> {
  return new Map([
    ...itemTexts(operations, row => planOperationItem(row.operationId), canonicalPlanJson),
    ...itemTexts(tables, row => planTableItem(row.entity), canonicalPlanJson),
  ]);
}

function withoutEmpty({ order, detail, informs, ...action }: PlanAction): PlanAction {
  return {
    ...action,
    informs: informs.map(({ what, ...inform }) => what ? { what, ...inform } : inform),
    ...(order?.length ? { order } : {}),
    ...(detail?.trim() ? { detail } : {}),
  };
}

/** A page of the plan with the address code gives it, whatever the draft brought in `contract`. */
function planPage(moduleName: string, frontend: string, draft: PlanPageDraft): PlanPage {
  const page = { ...draft } as PlanPageDraft & { contract?: string };
  delete page.contract;
  return { ...page, contract: planContractPath(moduleName, frontend, page.pageId) };
}

/** Key order is not a change; list order is. */
export function canonicalPlanJson(value: unknown): string {
  return JSON.stringify(value, (_key, node: unknown) => node && typeof node === 'object' && !Array.isArray(node)
    ? Object.fromEntries(Object.entries(node).sort(([a], [b]) => a.localeCompare(b)))
    : node);
}
