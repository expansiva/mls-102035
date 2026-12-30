/// <mls fileReference="_102035_/l2/solution/plan/types.ts" enhancement="_blank"/>

/**
 * The four plan files of a module in `l4/<module>/` (form 4.0).
 *   `frontend.json` / `backend.json`            the definition: what the screens and the backend are
 *   `tobe_frontend.json` / `tobe_backend.json`  the tasks: what is still to be done, and the notes
 * An item of the definition is ready when it has no task. The four are written together, once, at the end of
 * a good conversation; during the rounds nothing leaves `pool/`. A `tobe_` file always exists.
 * They hold decisions only. The one address they carry is `contract`, the link between the two sides.
 */

import type { ImproveNoteDraft } from '/_102035_/l2/solution/improve/notes.js';
import type { L4DiffItem } from '/_102035_/l2/solution/poolPlan.js';

export const FRONTEND_PLAN_SCHEMA_VERSION = '2026-12-23-frontend-v2' as const;
export const BACKEND_PLAN_SCHEMA_VERSION = '2026-12-23-backend-v2' as const;
export const TOBE_PLAN_SCHEMA_VERSION = '2026-12-23-tobe-v1' as const;

/** The screen of the base tables when one actor has Settings; with more, see `planSettingsPages`. */
export const PLAN_SETTINGS_PAGE_ID = 'settings';

/** Of an item of the comparison (`markFrontend` / `markBackend`). A model never writes it. */
export type PlanMark = 'new' | 'change' | 'remove';

/** `see` reads, `do` writes. */
export type PlanActionKind = 'see' | 'do';

export interface PlanShows {
  entity: string;
  /** Set by code on a table of a Settings page that the settings journeys of its actor mark. */
  maintenance?: 'CRUD';
  /** `<Entity>.<path>`. */
  fields: string[];
}

export interface PlanInform {
  /** Only when `field` is null. */
  what?: string;
  /** `<Entity>.<path>`; null when it is not a field (a search text, a period). */
  field: string | null;
  required: boolean;
}

export interface PlanAction {
  actionId: string;
  kind: PlanActionKind;
  /** `<journeyId>.<stepId>`, never empty: the text and the actor of the action come from them. */
  steps: string[];
  /** `<Entity>.<capability>` or `<Entity>.<transitionId>`. A `do` cites exactly one, a writing one. */
  from: string[];
  /** What the person informs. What the system fills is not listed. */
  informs: PlanInform[];
  /** L4 fields the list is ordered by; absent when there is none. */
  order?: string[];
  /** Only what the steps, the fields, the search and the order do not say; absent when there is nothing. */
  detail?: string;
}

export interface PlanExplain {
  short: string;
  more: string;
}

/** A page as a model proposes it: no `contract`. */
export interface PlanPageDraft {
  pageId: string;
  label: string;
  icon: string;
  /** The actors of its actions, no more and no less. */
  actors: string[];
  explain: PlanExplain;
  shows: PlanShows[];
  does: PlanAction[];
  /** Written by code on a Settings page, in the order of the screen; absent on a page without registers. */
  registers?: PlanPageRegister[];
}

/** A register a Settings page shows, with its texts; `planRegisters` builds the register itself from the L4. */
export interface PlanPageRegister {
  entity: string;
  /** Plural, as the section is named. */
  title: string;
  /** The title of the entity, for the button that adds one. */
  singular: string;
  explain: string;
  /** The question asked before deactivating or deleting. */
  confirm: string;
}

export interface PlanPage extends PlanPageDraft {
  contract: string;
}

/** A writing capability, transition or journey step that no action uses, with the reason. */
export interface PlanWithoutScreen {
  from: string;
  why: string;
}

/** The order of `pages` is the menu; the first page of each actor is that actor's entry. */
export interface FrontendPlanDraft {
  pages: PlanPageDraft[];
  withoutScreen: PlanWithoutScreen[];
}

export interface PlanCondition {
  /** A condition is something the screen has to change. */
  owner: 'screen';
  text: string;
}

export interface PlanMissing {
  what: string;
  where: 'l4' | 'platform';
  nearest: string;
  whyNot: string;
}

/** What the backend already does for an action and nobody asked for. An offer, never a pending item. */
export interface PlanOffer {
  text: string;
  /** Fields or capabilities the module's L4 already has: what would change the L4 is not offered. */
  basis: string[];
}

export interface PlanAnswerBase {
  /**
   * `<frontend>.<pageId>.<actionId>`, `event.<outboundId>`, `arrival.<inboundId>`,
   * `arrival.<connectionId>.<operationId>`, `process.<processId>.<taskId>` or `process.<processId>.<functionId>`.
   */
  answerId: string;
  kind: PlanActionKind;
  /** `journeys.`, `ontology.`, `rules.`, `access.`, `workflows.` or `integration.` plus the place. */
  basis: string[];
  does: string;
  reads: string[];
  writes: string[];
  offers?: PlanOffer[];
  /** What the L4 does not say and this action had to decide. Only in the conversation. */
  notes?: ImproveNoteDraft[];
}

export type PlanAnswer =
  | (PlanAnswerBase & { answer: 'can' })
  | (PlanAnswerBase & { answer: 'canIf'; condition: PlanCondition })
  | (PlanAnswerBase & { answer: 'cannot'; missing: PlanMissing });

export interface PlanTable {
  entity: string;
}

export interface BackendPlanDraft {
  answers: PlanAnswer[];
  tables: PlanTable[];
}

/** The definition of the screens. The order of `pages` is the menu. */
export interface FrontendPlanFile {
  schemaVersion: typeof FRONTEND_PLAN_SCHEMA_VERSION;
  moduleName: string;
  frontend: string;
  pages: PlanPage[];
  withoutScreen: PlanWithoutScreen[];
}

/** One operation of the backend definition: an answer without what only the conversation has. */
export interface PlanOperation {
  /** The `answerId` of the conversation. */
  operationId: string;
  kind: PlanActionKind;
  basis: string[];
  /** Only what the step does not say; may be empty. */
  does: string;
  reads: string[];
  writes: string[];
  /**
   * Set by code, only when the operation ONLY creates a record of a register (`writes` has that entity and no
   * other): it uses the register's `create`.
   */
  register?: { entity: string; operation: 'create' };
}

/** `crud` deletes the record; `crudDeactivate` never does. */
export type PlanRegisterKind = 'crud' | 'crudDeactivate';

export type PlanRegisterOperationName = 'list' | 'create' | 'update' | 'deactivate' | 'reactivate' | 'delete' | 'options';

export type PlanRegisterStore =
  | { in: 'module'; table: string }
  | { in: 'mdm'; subtype: string; roleTag: string };

export interface PlanRegisterField {
  /** Short name, unique in the register: the one of the contract and of the screen. */
  key: string;
  /** `<Entity>.<path in the ontology>`: where it is saved. */
  field: string;
  title: string;
  /** The one of the ontology. */
  type: string;
  required: boolean;
  /** Several values. */
  list?: true;
  values?: { value: string; title: string }[];
  min?: number;
  max?: number;
  /** Decimal places, on a `number` or `money` field. Absent = not declared. */
  precision?: number;
  maxLength?: number;
  pattern?: string;
  /**
   * `'now'`, only on the date of the privacy consent: the screen starts with the moment the record is added,
   * the person may change it, and the server writes it only when it comes empty.
   */
  default?: string | number | boolean;
  /** Points at another record: the screen offers a choice. */
  refersTo?: { entity: string; display: string };
  /** An object inside the record. */
  fields?: PlanRegisterField[];
}

/** Where "in use" lives; written by code. */
export interface PlanRegisterInUse {
  field: string;
  on: string | boolean;
  off: string | boolean;
  where: 'module' | 'organization';
}

/** A rule of its own: the only part of a register a model writes. */
export interface PlanRegisterRule {
  /** The id of the L4 rule, when it came from one; otherwise a short name, unique in the register. */
  ruleId: string;
  on: ('create' | 'update' | 'deactivate' | 'reactivate' | 'delete')[];
  when: string;
  says: string;
}

/** The rules of one register, as the backend side delivers them. */
export interface PlanRegisterOwnRules {
  entity: string;
  rules: PlanRegisterRule[];
  /** As the notes of an operation: what the L4 does not say and the rules had to decide. */
  notes?: ImproveNoteDraft[];
}

/** One register, whole: what the server and the screen need. */
export interface PlanRegister {
  entity: string;
  kind: PlanRegisterKind;
  /** The Settings page. */
  pageId: string;
  /** `<journeyId>.<stepId>`; the actor comes from it. */
  step: string;
  store: PlanRegisterStore;
  /** `key` of the field that identifies the record to the person. */
  display: string;
  /** What the person fills in, in the order of the ontology. */
  fields: PlanRegisterField[];
  /** Saved, and the person only sees it. */
  readOnly: PlanRegisterField[];
  /** Null on `crud`. */
  inUse: PlanRegisterInUse | null;
  /** Keys that do not repeat. */
  unique: string[][];
  /** MDM only: how to know it already exists in the organization. */
  matchBy: string[][];
  /** Who stops a delete (`crud`). */
  pointedAtBy: { entity: string; field: string }[];
  /** Keys the typed text searches. */
  search: string[];
  /** Keys that filter, by equality. */
  filters: string[];
  /** Keys of the order. */
  order: string[];
  rules: PlanRegisterRule[];
  /** Ties a contract route to the operation. */
  operations: { name: PlanRegisterOperationName; operationId: string; route: string }[];
}

/** A value of a register row, as JSON: money is decimal text, a date `YYYY-MM-DD`, a date-time ISO. */
export type RegisterValue = string | number | boolean | null | RegisterValue[] | { [key: string]: RegisterValue };

export type RegisterInUseFilter = 'all' | 'inUse' | 'notInUse';
export type RegisterValues = { [key: string]: RegisterValue };

/** A record of a register, as the server answers it. */
export interface RegisterRow {
  id: string;
  version: number;
  /** Only on `crudDeactivate`. */
  inUse?: boolean;
  /** Every `fields` and every `readOnly`. */
  values: RegisterValues;
  /** The names of the records `refersTo` points at. */
  labels?: { [key: string]: string };
}

export interface RegisterListInput {
  search?: string;
  /** By `key` of `filters`, by equality. */
  filters?: RegisterValues;
  /** Only on `crudDeactivate`; absent is `all`. */
  inUse?: RegisterInUseFilter;
  /** From 1. */
  page: number;
  pageSize: number;
}
export interface RegisterListOutput {
  items: RegisterRow[];
  page: number;
  pageSize: number;
  /** Counted after the search and the filters. */
  total: number;
  /** Only when a field is `money` and the organization has a currency: its ISO code. */
  currency?: string;
}
/** Every `fields`; an empty optional one is null. */
export interface RegisterCreateInput { values: RegisterValues }
/** `reused`: the record was already in the organization and only gained the role of this module. */
export interface RegisterCreateOutput { item: RegisterRow; reused: boolean }
/** A key that does not come stays as it is; null clears it. */
export interface RegisterUpdateInput { id: string; version: number; values: RegisterValues }
/** Of `deactivate`, `reactivate` and `delete`. */
export interface RegisterRecordInput { id: string; version: number }
/** Of `update`, `deactivate` and `reactivate`. */
export interface RegisterItemOutput { item: RegisterRow }
export interface RegisterDeleteOutput { id: string }
export interface RegisterOptionsInput { key: string; search?: string }
/** Only records in use. */
export interface RegisterOptionsOutput { items: { id: string; label: string }[] }

/** The standard refusals of a register, the same codes on both sides. */
export const REGISTER_ERROR_CODES = [
  'REGISTER_REQUIRED',
  'REGISTER_INVALID',
  'REGISTER_DUPLICATE',
  'REGISTER_CHANGED',
  'REGISTER_NOT_FOUND',
  'REGISTER_POINTED_AT',
  'REGISTER_ALREADY_HERE',
  'REGISTER_RULE',
] as const;
export type RegisterErrorCode = typeof REGISTER_ERROR_CODES[number];

/** A refusal travels in the envelope of the platform (`AppError`): `error: { code, message, details }`. These are the `details`. */
export interface RegisterRefusalDetails {
  /** The field, when the refusal is of one. */
  key?: string;
  /** Only on `REGISTER_ALREADY_HERE`: the whole record, so that the screen can offer to bring it back. */
  item?: RegisterRow;
}

/** The definition of the server. */
export interface BackendPlanFile {
  schemaVersion: typeof BACKEND_PLAN_SCHEMA_VERSION;
  moduleName: string;
  operations: PlanOperation[];
  tables: PlanTable[];
  /** Absent on an older module: the sides read the plan as before. */
  registers?: PlanRegister[];
}

export type PlanTaskDo = 'create' | 'change' | 'remove';

/** One line of what an effort agent says to redo. */
export interface PlanEffortItem { item: string; do: PlanTaskDo; why: string }

/** `pool/<side>/effortList.json`. The agent builds the list; this is only the shape. */
export interface PlanEffortList {
  side: 'l2' | 'l1';
  all: boolean;
  items: PlanEffortItem[];
  estimate?: { usd: number; minutes: number };
  testFile?: { path: string; left: string[] };
}

/** What the step of an effort agent receives. */
export interface PlanEffortStepArgs { moduleName: string; effort: true; candidate: string }

/** `l4/<m>/tobe/effortTest.json` */
export interface PlanEffortTestFile { l2: string[]; l1: string[] }

export interface PlanTask {
  /** `page:<pageId>`, `menu`, `operation:<operationId>`, `table:<Entity>` or `register:<Entity>`. */
  item: string;
  do: PlanTaskDo;
  /** Written by code. */
  why: string;
  /** Why the item could not be done; it stays pending. */
  failed?: string;
}

/** What the L4 does not say. It leaves with the release. */
export interface PlanNote extends ImproveNoteDraft {
  /** When the note is of one item, as written in a task. */
  item?: string;
  /** Set by the Improve after its round recorded the note; it does not read it again. Kept wherever the note is kept. */
  readByImprove?: true;
}

/** `tobe_frontend.json` and `tobe_backend.json`. */
export interface PlanTobeFile {
  schemaVersion: typeof TOBE_PLAN_SCHEMA_VERSION;
  moduleName: string;
  tasks: PlanTask[];
  notes: PlanNote[];
}

export type TobeFrontendFile = PlanTobeFile;
export type TobeBackendFile = PlanTobeFile;

/** The four files of a module. */
export interface PlanFiles {
  frontend: FrontendPlanFile;
  backend: BackendPlanFile;
  tobeFrontend: TobeFrontendFile;
  tobeBackend: TobeBackendFile;
}

/** The `menu` task: only the order, a label, an icon or an explanation of the pages changed. */
export const PLAN_MENU_ITEM = 'menu';

export function planPageItem(pageId: string): string {
  return `page:${pageId}`;
}

export function planOperationItem(operationId: string): string {
  return `operation:${operationId}`;
}

export function planTableItem(entity: string): string {
  return `table:${entity}`;
}

export function planRegisterItem(entity: string): string {
  return `register:${entity}`;
}

/** An answer the backend side could not give, and the cause of its last attempt. */
export interface PlanUnanswered {
  /** An `answerId`, or `register:<Entity>` when the rules of a register did not come. */
  answerId: string;
  /** What `failed` says of it, in the language of the module (`marks.ts`); absent reads as `noAnswer`. */
  cause: 'callFailed' | 'noAnswer' | 'repeated' | 'refused';
  /** Codes of the check, each once; only on `refused`. `failed` ends with them. */
  codes?: string[];
  /** The technical detail, in English. It does not go to `failed`. */
  reason: string;
}

/** What a good conversation ends with: the last round of each side. */
export interface PlanConversationEnd {
  moduleName: string;
  /** `plan` of the last `round-<n>.json` of the screen side. */
  screens: { frontend: string; pages: PlanPageDraft[]; withoutScreen: PlanWithoutScreen[] };
  /** `notes` of the same file. */
  notes: ImproveNoteDraft[];
  /** `answers`, `tables` and `unanswered` of the last `round-<n>.json` of the backend side. */
  answers: PlanAnswer[];
  tables: PlanTable[];
  unanswered: PlanUnanswered[];
  /** `registers` of the same file of the backend side. */
  registers?: PlanRegisterOwnRules[];
  /** The registers `planRegisters` builds from the L4, without rules; absent or empty on an older module. */
  built?: PlanRegister[];
}

/*
 * The comparison of two plans item by item, in memory: what New Release and the previous conversation read.
 * It is not the form of any file on disk.
 */

/** What only a marked item has. */
export interface PlanPendingMark {
  mark: 'new' | 'change';
  /** Only on `change`, and it says one thing: a change of the L4 reached the item. It stays until ready. */
  why?: string;
  /** Why the generation of the item failed; the item stays pending. */
  blocked?: string;
}

/** A removal carries only the id and the reason. */
export interface PlanRemovalMark {
  mark: 'remove';
  why: string;
  blocked?: string;
}

export type TobePage = (PlanPage & PlanPendingMark) | ({ pageId: string } & PlanRemovalMark);
export type TobeAnswer = (PlanAnswer & PlanPendingMark) | ({ answerId: string } & PlanRemovalMark);
export type TobeTable = (PlanTable & PlanPendingMark) | ({ entity: string } & PlanRemovalMark);

export interface MarkedFrontendPlan {
  moduleName: string;
  frontend: string;
  pages: TobePage[];
  withoutScreen: PlanWithoutScreen[];
  /** Every `pageId` of the plan, in the planned menu order. Set by code. */
  order?: string[];
}

export interface MarkedBackendPlan {
  moduleName: string;
  answers: TobeAnswer[];
  tables: TobeTable[];
}

/*
 * The conversation of the two planners, in files of `l4/<module>/pool/`. Each side delivers its whole plan in
 * its `round-<n>.json`, written last: the round is over when it exists.
 */

/** What each side's step receives; `file` only on the second and third rounds. */
export interface PlanStepArgs {
  moduleName: string;
  l4Files: true;
  round: number;
  file?: string;
  /** The root of the version under review, already resolved; absent or empty is the module. */
  candidate?: string;
}

/** An item that left the plan before it was ever ready, or leaves it now, with the reason. */
export interface PlanRemoved {
  id: string;
  why: string;
}

/** Two answers of the backend to the same action that do not agree. */
export interface PlanDoubt {
  answerId: string;
  first: PlanAnswer;
  second: PlanAnswer;
}

export interface PlanReply {
  answerId: string;
  reply: string;
}

export interface PlanWarning {
  code: string;
  where: string;
  message: string;
}

/** `l2/frontend20/round-<n>.json`, written by the frontend side. */
export interface PlanFrontendRound {
  round: number;
  /** `answerId` of the new or changed actions. */
  changed: string[];
  replies: PlanReply[];
  removed: PlanRemoved[];
  warnings: PlanWarning[];
  /** The whole plan of screens. */
  plan: { frontend: string; pages: PlanPageDraft[]; withoutScreen: PlanWithoutScreen[] };
  /** Every note left so far, the ones of earlier rounds included. */
  notes: ImproveNoteDraft[];
  /** A new rule of the L4 to the actions it reaches, with the reason; an empty `reaches` is a rule no screen goes through. Only in a version. */
  newRules?: { ruleId: string; reaches: { answerId: string; why: string }[] }[];
}

/** `l1/answer20/round-<n>.json`, written by the backend side. */
export interface PlanBackendRound {
  round: number;
  /** The whole plan of answers, the ones kept from earlier rounds included. */
  answers: PlanAnswer[];
  tables: PlanTable[];
  /** Only the rules of each register: there is no answer per register operation. */
  registers?: PlanRegisterOwnRules[];
  answered: string[];
  unanswered: PlanUnanswered[];
  doubts: PlanDoubt[];
  removed?: PlanRemoved[];
  warnings: PlanWarning[];
}

/**
 * `l2/frontend20/open-<n>.json`: each `cannot`, each `screen` condition and each doubt, whole; and,
 * apart from the items, the offers of every action, the closed ones included.
 */
export interface PlanOpenFile {
  round: number;
  items: (PlanAnswer | PlanDoubt)[];
  offers: (PlanOffer & { answerId: string })[];
}

/** `l1/answer20/input-<n>.json`: copied from what the frontend side wrote. */
export interface PlanBackendInput {
  round: number;
  changed: string[];
  /** On a revision, the actions a new rule reaches and the screens left as they were: asked with the answer they had. Not in `changed`. */
  reached?: string[];
  replies: PlanReply[];
  /** What the frontend side took out, with the reason. */
  removed?: PlanRemoved[];
  /** On a revision, what changed in the L4. */
  items?: L4DiffItem[];
}

/** `l2/frontend20/changes-1.json`: what the frontend side receives to revise its plan. */
export interface PlanChangesFile {
  round: 1;
  items: L4DiffItem[];
}

/** `<frontend>.<pageId>.<actionId>`: how the backend names a screen action. */
export function planAnswerId(frontend: string, pageId: string, actionId: string): string {
  return `${frontend}.${pageId}.${actionId}`;
}

export function planContractPath(moduleName: string, frontend: string, pageId: string): string {
  return `l2/${moduleName}/${frontend}/contracts/${pageId}.defs.ts`;
}
