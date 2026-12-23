/// <mls fileReference="_102035_/l2/solution/plan/types.ts" enhancement="_blank"/>

/**
 * The four plan files of a module in `l4/<module>/`: what the screens and the backend are meant to do.
 *   `tobe_frontend.json` / `tobe_backend.json`  planned and still missing (written by each planner side)
 *   `frontend.json` / `backend.json`            what is ready (an item moves here when it is materialized)
 * The two files of a side have the same form; the ready one has no `mark` and no `blocked`.
 * They hold decisions only. The one address they carry is `contract`, the link between the two sides.
 */

export const FRONTEND_PLAN_SCHEMA_VERSION = '2026-12-22-frontend-v1' as const;
export const BACKEND_PLAN_SCHEMA_VERSION = '2026-12-22-backend-v1' as const;

/** Set by code, from the comparison with the ready file. A model never writes it. */
export type PlanMark = 'new' | 'change' | 'remove';

/** `see` reads, `do` writes. */
export type PlanActionKind = 'see' | 'do';

export interface PlanShows {
  what: string;
  entity: string;
  /** `<Entity>.<path>`. */
  fields: string[];
}

export interface PlanInform {
  what: string;
  /** `<Entity>.<path>`; null when it is not a field (a search text, a period). */
  field: string | null;
  required: boolean;
}

export interface PlanAction {
  actionId: string;
  kind: PlanActionKind;
  act: string;
  actors: string[];
  /** `<Entity>.<capability>` or `<Entity>.<transitionId>`. A `do` cites exactly one, a writing one. */
  from: string[];
  /** `<journeyId>.<stepId>`; empty when no journey speaks of the action. */
  steps: string[];
  /** What the person informs. What the system fills is not listed. */
  informs: PlanInform[];
  expects: string;
}

/** A page as a model proposes it: no `contract`, no `mark`. */
export interface PlanPageDraft {
  pageId: string;
  label: string;
  description: string;
  icon: string;
  actors: string[];
  shows: PlanShows[];
  does: PlanAction[];
  /**
   * `journeyId` of the onboarding journeys (`gettingStarted…`) whose text this page shows; empty when none.
   * The plan only says where; the text stays in `journeys/`. The backend does not answer it.
   */
  help: string[];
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

export interface PlanRefusal {
  when: string;
  says: string;
}

export interface PlanCondition {
  owner: 'backend' | 'screen' | 'l4' | 'platform';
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
  refuses: PlanRefusal[];
  reads: string[];
  writes: string[];
  offers?: PlanOffer[];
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

export interface FrontendPlanFile {
  schemaVersion: typeof FRONTEND_PLAN_SCHEMA_VERSION;
  moduleName: string;
  frontend: string;
  pages: PlanPage[];
  withoutScreen: PlanWithoutScreen[];
  /** What the screen side left noted, of every round. */
  notes?: ImproveNoteDraft[];
}

export interface BackendPlanFile {
  schemaVersion: typeof BACKEND_PLAN_SCHEMA_VERSION;
  moduleName: string;
  answers: PlanAnswer[];
  tables: PlanTable[];
}

import type { L4DiffItem } from '/_102035_/l2/solution/poolPlan.js';
import type { ImproveNoteDraft } from '/_102035_/l2/solution/improve/notes.js';

/** What only a `tobe_` item has. */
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

export interface TobeFrontendFile {
  schemaVersion: typeof FRONTEND_PLAN_SCHEMA_VERSION;
  moduleName: string;
  frontend: string;
  pages: TobePage[];
  withoutScreen: PlanWithoutScreen[];
  /** What the screen side left noted, of every round; it goes to the ready file with `withoutScreen`. */
  notes?: ImproveNoteDraft[];
  /** Every `pageId` of the plan, the ready ones included, in the planned menu order. Set by code. */
  order?: string[];
}

export interface TobeBackendFile {
  schemaVersion: typeof BACKEND_PLAN_SCHEMA_VERSION;
  moduleName: string;
  answers: TobeAnswer[];
  tables: TobeTable[];
}

/** One item of a `tobe_` file: a page of the frontend, an answer or a table of the backend. */
export interface PlanItemRef {
  list: 'pages' | 'answers' | 'tables';
  id: string;
}

/*
 * The conversation of the two planners, in files of `l4/<module>/pool/`. The pool only talks: the decision
 * stays in the `tobe_` files. A side's round is over when its `round-<n>.json` exists, written last.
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
}

/** `l1/answer20/round-<n>.json`, written by the backend side. */
export interface PlanBackendRound {
  round: number;
  answered: string[];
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
