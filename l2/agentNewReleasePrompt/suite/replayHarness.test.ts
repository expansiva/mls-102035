/// <mls fileReference="_102035_/l2/agentNewReleasePrompt/suite/replayHarness.test.ts" enhancement="_blank" />

// Test support (no tests here): the replay of one recorded New Release round (l4_p4_298 s1), with no model and no network.
//
// What a round holds (`recorded/<round>/`): `round.json` (the cursor of the triage, the request, the gate steps as they ran and what
// came next), `calls.json` (what the model answered, as it survives in the task: the EDITED FILES the old `normalizeNrpEdit` produced,
// and the repair outputs), `raw.json` (only when the refused answer of the model was kept: the operations as the model wrote them),
// and a base (`recorded/_bases/<module>@<commit>.json`: the file list of the module at that time, the text of each file in `_blobs/`).
//
// Two tiers, never mixed up in the result:
//  - RAW: the answer of the model as it came, through the real hooks (`afterNrpEditStep`, `afterNrpGateStep`, `afterNrpTriageStep`),
//    so `normalizeNrpEdit` runs. Only the answers that were refused and recorded survive in this form.
//  - OUTPUT: the normalized edit that the run recorded. `normalizeNrpEdit` is NOT run (the operations were not recorded); the
//    checks that come after it in `afterNrpEditStep` run on the recorded files (`assertFile`, the form check with the same
//    "lines the base already had" filter, the index gaps, the twin check), then every gate step runs through the real
//    `beforeNrpGateStep` with its recorded cursor, then the persistence round trip and, in one pass, the typecheck.

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

import { NRP_CANDIDATE_REL } from '/_102035_/l2/agentNewReleasePrompt/helpers/invocation.js';
import { loadNrpArtifacts } from '/_102035_/l2/agentNewReleasePrompt/helpers/artifacts.js';
import type { NrpModuleArtifacts } from '/_102035_/l2/agentNewReleasePrompt/helpers/compactIndex.js';
import { applyNrpMechanical } from '/_102035_/l2/agentNewReleasePrompt/helpers/mechanical.js';
import {
  checkNrpGates,
  classifyNrpGateIssues,
  nrpGateAction,
  overlayNrpEdits,
  type NrpAppliedEdit,
  type NrpRepairRound,
} from '/_102035_/l2/agentNewReleasePrompt/helpers/releaseGate.js';
import { nrpIntegrationMapsGateContext, readNrpIntegrationMaps } from '/_102035_/l2/agentNewReleasePrompt/helpers/integrationMaps.js';
import { nrpShapeIssues } from '/_102035_/l2/agentNewReleasePrompt/helpers/shapeCheck.js';
import {
  afterNrpEditStep,
  assertFile,
  beforeNrpEditStep,
  planNrpEditOrders,
  createEdit30Step,
  nrpCreatedTwinMessage,
  nrpFileScope,
  nrpIndexFileGaps,
  type NrpEditFile,
} from '/_102035_/l2/agentNewReleasePrompt/steps/edit30/edit30.js';
import { afterNrpGateStep, beforeNrpGateStep } from '/_102035_/l2/agentNewReleasePrompt/steps/gate40/gate40.js';
import { afterNrpTriageStep, NRP_ARTIFACT_KINDS, type NrpArtifactKind, type NrpTriage } from '/_102035_/l2/agentNewReleasePrompt/steps/triage20/triage20.js';
import { changedNrpPaths, defsSourceFromSibling, nrpDefsRoundTripError, replaceDefsJsonLiteral } from '/_102035_/l2/agentNewReleasePrompt/steps/write50/write50.js';
import { setModuleRoot } from '/_102035_/l2/solution/fs.js';

const HERE = dirname(fileURLToPath(import.meta.url));
export const RECORDED_DIR = join(HERE, 'recorded');
/** The project the hooks read (`mls.actualProject`); the L4 under test is always `<module>/tobe/plan` of this project. */
const PROJECT = 102035;

type Json = Record<string, unknown>;
type Info = Parameters<typeof mls.stor.getKeyToFile>[0];
type Stored = { content: string; status: string; getValueInfo: () => Promise<{ content: string }>; getContent: () => Promise<string> };

export interface RoundMeta {
  round: number;
  spec: string;
  module: string;
  request: string;
  triage: NrpTriage | null;
  triageOutcome: 'accepted' | 'stopped' | 'failed';
  base: string | null;
  baseHow: string;
  extra: boolean;
  levantamento: { result: string | null; promoted: string[] } | null;
  gates: Array<{ stepId: number; title: string; appliedCount: number; cursor: Json; recordedNext: string }>;
  recorded: Json;
  promoted: { hash: string; identical: boolean | null; differing?: string[] } | null;
  mergedHash: Record<string, string> | null;
}

export interface RecordedCall {
  phase: 'apply' | 'edit' | 'repair';
  kind?: NrpArtifactKind;
  files?: NrpEditFile[];
  pendingCreates?: string[];
}

export interface RawCase {
  phase: 'edit' | 'repair' | 'triage';
  stepId: number;
  stepTitle: string;
  cursor: (Json & { appliedCount: number }) | null;
  reason: string;
  raw: unknown;
  recordedMessage: string | null;
}

/** One line of `answers.jsonl` (`helpers/answerLog.ts`): the fields are fixed and in this order. `answer` is `interaction.payload[0]` as it reached the hook. */
export interface AnswerLine {
  round: string | null;
  step: number | null;
  attempt: number;
  model: string | null;
  costUsd: number | null;
  kind: 'edit' | 'repair';
  answer: unknown;
}

interface BaseManifest {
  module: string;
  commit: string;
  files: Record<string, string>;
}

export function readJson<T>(path: string): T {
  return JSON.parse(readFileSync(path, 'utf8')) as T;
}

export function loadRound(dir: string): { meta: RoundMeta; calls: RecordedCall[]; raw: RawCase | null; answers: AnswerLine[] | null; files: Record<string, string> | null } {
  const folder = join(RECORDED_DIR, dir);
  const meta = readJson<RoundMeta>(join(folder, 'round.json'));
  const calls = readJson<RecordedCall[]>(join(folder, 'calls.json'));
  let raw: RawCase | null = null;
  try { raw = readJson<RawCase>(join(folder, 'raw.json')); } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }
  // l4_p4_303: the accepted answers of a real send, as the agent wrote them (`pipeline/newReleasePrompt-answers.jsonl`), one JSON line each.
  let answers: AnswerLine[] | null = null;
  try {
    answers = readFileSync(join(folder, 'answers.jsonl'), 'utf8').split('\n').filter(Boolean).map(line => JSON.parse(line) as AnswerLine);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }
  let files: Record<string, string> | null = null;
  if (meta.base) {
    const manifest = readJson<BaseManifest>(join(RECORDED_DIR, '_bases', `${meta.base}.json`));
    files = Object.fromEntries(Object.entries(manifest.files).map(([path, blob]) => [path, readFileSync(join(RECORDED_DIR, '_blobs', `${blob}.defs.ts.txt`), 'utf8')]));
  }
  return { meta, calls, raw, answers, files };
}

const PARENT = { type: 'agent', stepId: 1, status: 'running', nextSteps: [] } as unknown as mls.msg.AIAgentStep;
const CONTEXT = { message: { orderAt: '1', threadId: 'suite' }, task: { PK: 'suite' } } as unknown as mls.msg.ExecutionContext;

/**
 * The module of the round on a stubbed store, under `<module>/tobe/plan` (where the hooks read it), plus the two places where a
 * refused answer is recorded (so the refusal message carries its `See <path>` as in a real run). The text of each file is the
 * one of the L4 at that time, byte for byte.
 */
export function installStore(moduleName: string, files: Record<string, string>): void {
  const store: Record<string, Stored> = {};
  const keyOf = (info: Info) => [info.project, info.level, info.folder, info.shortName, info.extension].join('|');
  mls.actualProject = PROJECT;
  // The stub of `test/mlsStub.ts` has no store: these members are the ones `solution/fs.ts` reads and writes.
  // A writable store, in memory (the same two members as `installStor` of steps/edit30/acceptedAnswer.test.ts): `createStorFile` of
  // `solution/fs.ts` calls `addOrUpdateFile`, then `localStor.setContent`. Without them the hook that keeps an accepted answer
  // (l4_p4_303) cannot write its file and logs an error for every accepted answer.
  const put = (info: Info, content: string): Stored => {
    const file: Stored = { content, status: 'changed', getValueInfo: async () => ({ content: file.content }), getContent: async () => file.content };
    store[keyOf(info)] = file;
    return file;
  };
  Object.assign(mls.stor as unknown as Record<string, unknown>, {
    getKeyToFile: keyOf,
    files: store,
    addOrUpdateFile: async (info: Info) => Object.assign(put(info, ''), info),
    localStor: { setContent: async (file: Stored, change: { content: string }) => { file.content = change.content; } },
  });
  const root = `${moduleName}/${NRP_CANDIDATE_REL}`;
  for (const [path, text] of Object.entries(files)) {
    const slash = path.lastIndexOf('/');
    const folder = slash < 0 ? root : `${root}/${path.slice(0, slash)}`;
    put({ project: PROJECT, level: 4, folder, shortName: path.slice(slash + 1).replace(/\.defs\.ts$/u, ''), extension: '.defs.ts' } as Info, text);
  }
  for (const folder of [`${root}/pipeline`, `${moduleName}/pipeline`]) {
    put({ project: PROJECT, level: 4, folder, shortName: 'newReleasePrompt-refused', extension: '.json' } as Info, '');
  }
  setModuleRoot(moduleName, root);
}

export function releaseStore(moduleName: string): void {
  setModuleRoot(moduleName, null);
}

/** The errors the agent logs when it cannot write the file of the accepted answers (l4_p4_303). The replay store can be written, so none is expected. */
export const ANSWER_RECORD_FAILURES: string[] = [];

/** `console.error` of the code under test is expected (a gate that throws, a refusal); it is read, not printed. */
async function quietly<T>(run: () => Promise<T>): Promise<{ value: T; logs: string[] }> {
  const logs: string[] = [];
  const error = console.error;
  const warn = console.warn;
  const info = console.log;
  console.error = (...args: unknown[]) => {
    const line = args.map(String).join(' ');
    logs.push(line);
    if (line.includes('could not record the accepted')) ANSWER_RECORD_FAILURES.push(line);
  };
  console.warn = () => undefined;
  console.log = () => undefined;
  try { return { value: await run(), logs }; } finally {
    console.error = error;
    console.warn = warn;
    console.log = info;
  }
}

export interface IssueRow { kind: string; code: string; path: string }

export interface EditVerdict {
  /** `edit`: the model edit of afterNrpEditStep. `repair`: the repair answer of the gate (`acceptNrpRepair`, which keeps every line of the form check). */
  phase: 'edit' | 'repair';
  kind: string;
  files: string[];
  verdict: 'accepted' | 'refused';
  lines?: string[];
}

export interface GateVerdict {
  title: string;
  recordedNext: string;
  action: 'write' | 'repair' | 'stop' | 'failed' | 'stat-judge' | 'judge-prompt';
  kind?: string;
  same: boolean;
  fresh: IssueRow[];
  failure?: string;
}

export interface RawVerdict {
  phase: string;
  verdict: 'refused' | 'accepted' | 'retry' | 'failed';
  message?: string;
  producedFiles?: string[];
  gate?: { action: string; kind?: string; fresh: IssueRow[]; failure?: string };
  recordedMessage: string | null;
  /** The same operations in the schema of today (see `legacyToCurrent`); only for the answers of the old schema. */
  converted?: RawVerdict;
}

export interface AnswerVerdict {
  line: number;
  kind: 'edit' | 'repair';
  /** The artifact kind of the step the answer was given to (not in the line: from the cursor of the edit step, from the decision of the gate for a repair). */
  artifactKind: string | null;
  verdict: 'accepted' | 'retry' | 'refused' | 'unexpected';
  message?: string;
  files?: string[];
}

export interface AnswersVerdict {
  lines: AnswerVerdict[];
  /** What the gate says of the module after the last accepted answer (null when no gate step follows). */
  final: { action: string; kind?: string; fresh: IssueRow[] } | null;
}

export interface RoundResult {
  round: number;
  module: string;
  edits: EditVerdict[];
  gates: GateVerdict[];
  raw: RawVerdict | null;
  /** Only for a round that has an `answers.jsonl`; absent (not null) for the others. */
  answers?: AnswersVerdict;
  flow: string;
  /** The module the replay hands to write50 against the artifacts the run recorded in its write step (the base of the round is checked by this). */
  mergedVsRecorded: 'identical' | string[] | 'no recorded write';
  /** `changed`: the files the replay hands to write50 (against the base). `recordedFiles`: the files the run recorded as written (only the files of the first listing the old write step kept). */
  persist: { changed: string[]; recordedFiles: string[] | null; roundTrip: string } | null;
  /** Filled by the typecheck pass. */
  typecheck?: { newErrors: Array<{ file: string; code: number; text: string }> };
  /** What the pass needs; not part of `expected.json`. */
  candidate?: Array<{ path: string; text: string; baseText: string | null }>;
}

const canon = (value: unknown): string => JSON.stringify(sortKeys(value));
function sortKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value as Json).sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0)).map(([key, item]) => [key, sortKeys(item)]));
  }
  return value;
}
const sha = (text: string): string => createHash('sha1').update(text).digest('hex');

/** The files of a module in the order and with the names of the L4 (`module.defs.ts`, `journeys/<id>.defs.ts`, ...). */
function artifactFiles(art: NrpModuleArtifacts): Record<string, unknown> {
  const files: Record<string, unknown> = {
    'module.defs.ts': art.module, 'journeys/index.defs.ts': art.journeyIndex, 'ontology/index.defs.ts': art.ontologyIndex,
    'rules.defs.ts': art.rules, 'workflows.defs.ts': art.workflows, 'access.defs.ts': art.access, 'integration.defs.ts': art.integration,
  };
  for (const journey of art.journeys) files[`journeys/${journey.journeyId}.defs.ts`] = journey;
  for (const entity of art.entities) files[`ontology/${entity.entityId}.defs.ts`] = entity;
  return files;
}

function appliedOf(calls: readonly RecordedCall[], count: number, mechanical: NrpModuleArtifacts): NrpAppliedEdit[] {
  return calls.slice(0, count).map(call => (call.phase === 'apply'
    ? { mode: 'apply' as const, kind: null, artifact: mechanical }
    : { mode: 'model' as const, kind: call.kind as NrpArtifactKind, artifact: { files: call.files } }));
}

function gatePrompt(meta: RoundMeta, cursor: Json, applied: NrpAppliedEdit[]): string {
  return JSON.stringify({ moduleName: meta.module, request: meta.request, nrpGate: { ...cursor, moduleName: meta.module, request: meta.request, applied } });
}

function stepOf(prompt: string, interactionPayload?: unknown): mls.msg.AIAgentStep {
  return {
    type: 'agent', stepId: 7, interaction: interactionPayload === undefined ? null : { payload: [interactionPayload] }, nextSteps: [],
    status: 'waiting_human_input', agentName: 'agentNewReleasePrompt', stepTitle: 'replay', prompt, rags: [],
  } as unknown as mls.msg.AIAgentStep;
}

function rowsOf(issues: ReadonlyArray<{ kind: string; code: string; path: string; baseline?: boolean }>): IssueRow[] {
  return issues.filter(issue => !issue.baseline).map(issue => ({ kind: issue.kind, code: issue.code, path: issue.path }));
}

/** The same two `checkNrpGates` runs of `gateIssues` in gate40 (it is not exported); no sibling module is read. */
async function freshIssues(meta: RoundMeta, base: NrpModuleArtifacts, applied: NrpAppliedEdit[], repaired: NrpRepairRound[], triage: NrpTriage): Promise<{
  fresh: IssueRow[]; decision: ReturnType<typeof nrpGateAction>; failure?: string;
}> {
  try {
    const merged = overlayNrpEdits(base, applied);
    const maps = triage.artifacts.includes('integration') ? await readNrpIntegrationMaps(meta.module, meta.request, [base, merged]) : undefined;
    const existing = base.integration?.inbound || [];
    const issues = classifyNrpGateIssues(
      checkNrpGates(base, NRP_ARTIFACT_KINDS, [], undefined, nrpIntegrationMapsGateContext(base, maps), existing),
      checkNrpGates(merged, NRP_ARTIFACT_KINDS, [], undefined, nrpIntegrationMapsGateContext(merged, maps), existing),
    );
    return { fresh: rowsOf(issues), decision: nrpGateAction(issues, triage.artifacts, repaired) };
  } catch (error) {
    return { fresh: [], decision: { action: 'stop', kind: null, reason: '' }, failure: error instanceof Error ? error.message : String(error) };
  }
}

interface Classified {
  action: GateVerdict['action'];
  kind?: string;
  failure?: string;
  write?: { artifacts: NrpModuleArtifacts };
}

function classifyGate(intents: mls.msg.AgentIntent[]): Classified {
  const status = intents.find((intent): intent is mls.msg.AgentIntentUpdateStatus => intent.type === 'update-status' && intent.status === 'failed');
  if (status) return { action: 'failed', failure: String(status.traceMsg) };
  const ready = intents.find(intent => intent.type === 'prompt_ready');
  if (ready) return { action: 'repair' };
  for (const intent of intents) {
    if (intent.type !== 'add-step') continue;
    const step = intent.step as mls.msg.AIAgentStep | mls.msg.AIResultStep;
    if (step.type === 'result' && step.stepTitle === 'Verification failed') return { action: 'stop' };
    const planId = (step as mls.msg.AIAgentStep).planning?.planId;
    const prompt = String((step as mls.msg.AIAgentStep).prompt || '');
    if (planId === 'write50') return { action: 'write', write: { artifacts: (JSON.parse(prompt) as { nrpWrite: { artifacts: NrpModuleArtifacts } }).nrpWrite.artifacts } };
    if (planId === 'gate40') return { action: 'stat-judge' };
  }
  return { action: 'failed', failure: 'no intent' };
}

function nextTitleMatches(recordedNext: string, action: GateVerdict['action'], kind?: string): boolean {
  // The run ended at this step (the answer to the repair was refused, so no step followed): the gate did ask for a repair.
  if (recordedNext === '' && action === 'repair') return true;
  if (action === 'judge-prompt') return recordedNext === 'Verify the edit' || recordedNext.startsWith('Repair ');
  if (action === 'write' || action === 'stat-judge') return recordedNext === 'Write the edited version' || recordedNext === 'Judge statistics';
  if (action === 'stop') return recordedNext === 'Verification failed';
  if (action === 'repair') return recordedNext === `Repair ${kind}`;
  return false;
}

function hashes(files: Record<string, unknown>): Record<string, string> {
  return Object.fromEntries(Object.entries(files).map(([path, value]) => [path, sha(canon(value))]));
}

function diffHashes(replayed: Record<string, string>, recorded: Record<string, string>): 'identical' | string[] {
  const names = new Set([...Object.keys(replayed), ...Object.keys(recorded)]);
  const different = [...names].filter(name => replayed[name] !== recorded[name]).sort();
  return different.length ? different : 'identical';
}

/** The checks of `afterNrpEditStep` that come after `normalizeNrpEdit`, on the recorded files of one edit. */
function checkEdit(call: RecordedCall, meta: RoundMeta, loaded: ReturnType<typeof applyNrpMechanical>, wholeFile: boolean): EditVerdict {
  const kind = call.kind as NrpArtifactKind;
  const files = call.files || [];
  const scope = nrpFileScope(loaded.artifacts, kind, meta.triage as NrpTriage, loaded.textMarks, call.pendingCreates || []);
  const lines: string[] = [];
  try {
    for (const file of files) {
      assertFile(kind, file.id, file.artifact);
      const before = scope.files.find(item => item.id === file.id);
      const known = before && !wholeFile ? new Set(nrpShapeIssues(kind, file.id, before.artifact)) : null;
      lines.push(...nrpShapeIssues(kind, file.id, file.artifact).filter(line => !known?.has(line)));
    }
    if (!lines.length) {
      lines.push(...nrpIndexFileGaps(kind, scope, files).messages);
      if (kind === 'journeys') {
        const twin = nrpCreatedTwinMessage(scope, files);
        if (twin) lines.push(twin);
      }
    }
  } catch (error) {
    lines.push(error instanceof Error ? error.message : String(error));
  }
  const verdict: EditVerdict = { phase: wholeFile ? 'repair' : 'edit', kind, files: files.map(file => file.id), verdict: lines.length ? 'refused' : 'accepted' };
  if (lines.length) verdict.lines = lines;
  return verdict;
}

/**
 * The answers recorded before l4_p4_279 name their operations `expectedJson` / `valueJson` (JSON text), where the schema of today says
 * `expected` / `value` (JSON). The same operations in the schema of today, or null when the answer is not of that form. The result is
 * a derivation, not a recorded answer, and the verdict of it is kept apart (`RawVerdict.converted`).
 */
function legacyToCurrent(raw: unknown): unknown {
  const root = isRecord(raw) && Object.keys(raw).length === 1 && isRecord(raw.result) ? raw.result : raw;
  if (!isRecord(root) || !Array.isArray(root.operations)) return null;
  const operations = root.operations as unknown[];
  if (!operations.length || !operations.every(item => isRecord(item) && ('expectedJson' in item || 'valueJson' in item))) return null;
  // An empty text is the old way to say "does not apply" (null).
  const parse = (text: unknown): unknown => (typeof text === 'string' && text.trim() ? JSON.parse(text) : null);
  return {
    operations: operations.map(item => {
      const row = item as Json;
      return { file: row.file, op: row.op, pointer: row.pointer, expected: parse(row.expectedJson), value: parse(row.valueJson), reason: row.reason };
    }),
  };
}

function isRecord(value: unknown): value is Json {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

async function replayRaw(meta: RoundMeta, calls: readonly RecordedCall[], raw: RawCase, mechanical: NrpModuleArtifacts, base: NrpModuleArtifacts): Promise<RawVerdict> {
  const verdict = await replayRawWith(meta, calls, raw, raw.raw, mechanical, base);
  let converted: unknown = null;
  try { converted = raw.phase === 'triage' ? null : legacyToCurrent(raw.raw); } catch (error) {
    verdict.converted = { phase: raw.phase, verdict: 'failed', message: `the legacy text is not JSON: ${error instanceof Error ? error.message : String(error)}`, recordedMessage: null };
  }
  if (converted) verdict.converted = await replayRawWith(meta, calls, raw, converted, mechanical, base);
  return verdict;
}

async function replayRawWith(meta: RoundMeta, calls: readonly RecordedCall[], raw: RawCase, payload: unknown, mechanical: NrpModuleArtifacts, base: NrpModuleArtifacts): Promise<RawVerdict> {
  const request = meta.request;
  if (raw.phase === 'triage') {
    const prompt = JSON.stringify({ moduleName: meta.module, request });
    const { value } = await quietly(() => afterNrpTriageStep(CONTEXT, PARENT, stepOf(prompt, payload), 1));
    const failed = value.find((intent): intent is mls.msg.AgentIntentUpdateStatus => intent.type === 'update-status' && intent.status === 'failed');
    if (failed) return { phase: 'triage', verdict: 'failed', message: String(failed.traceMsg), recordedMessage: raw.recordedMessage };
    const result = value.find(intent => intent.type === 'add-step');
    const body = JSON.parse(String((result as { step: { result: string } }).step.result)) as { triage: NrpTriage };
    return { phase: 'triage', verdict: 'accepted', producedFiles: [`triage: valid=${body.triage.valid} artifacts=${body.triage.artifacts.join(',')}`], recordedMessage: raw.recordedMessage };
  }
  const cursor = raw.cursor as Json & { appliedCount: number };
  if (raw.phase === 'repair') {
    const applied = appliedOf(calls, cursor.appliedCount, mechanical);
    const prompt = gatePrompt(meta, { ...cursor, appliedCount: undefined }, applied);
    const { value } = await quietly(() => afterNrpGateStep(CONTEXT, PARENT, stepOf(prompt, payload), 1));
    const failed = value.find((intent): intent is mls.msg.AgentIntentUpdateStatus => intent.type === 'update-status' && intent.status === 'failed');
    if (failed) return { phase: 'repair', verdict: 'refused', message: String(failed.traceMsg), recordedMessage: raw.recordedMessage };
    if (!value.length) return { phase: 'repair', verdict: 'failed', message: 'the hook returned no intent: the gate no longer asks for a repair of this module (l4_p4_305)', recordedMessage: raw.recordedMessage };
    return { phase: 'repair', verdict: 'accepted', recordedMessage: raw.recordedMessage };
  }
  const order = { ...cursor, applied: appliedOf(calls, cursor.appliedCount, mechanical).map(entry => ({ ...entry, artifact: null })) };
  delete (order as Json).appliedCount;
  const prompt = JSON.stringify({ moduleName: meta.module, request, nrpEdit: order });
  const { value } = await quietly(() => afterNrpEditStep(CONTEXT, PARENT, stepOf(prompt, payload), 1));
  const failed = value.find((intent): intent is mls.msg.AgentIntentUpdateStatus => intent.type === 'update-status' && intent.status === 'failed');
  if (failed) return { phase: 'edit', verdict: 'refused', message: String(failed.traceMsg), recordedMessage: raw.recordedMessage };
  const added = value.filter((intent): intent is mls.msg.AgentIntentAddStep => intent.type === 'add-step').map(intent => intent.step as unknown as { type: string; stepTitle?: string; result?: string });
  const edited = added.find(step => step.type === 'result' && String(step.stepTitle).startsWith('Edited '));
  if (!edited) {
    const retry = value.find((intent): intent is mls.msg.AgentIntentUpdateStatus => intent.type === 'update-status');
    return { phase: 'edit', verdict: 'retry', message: String(retry?.traceMsg || ''), recordedMessage: raw.recordedMessage };
  }
  const body = JSON.parse(String(edited.result)) as { kind: NrpArtifactKind; artifact: { files: NrpEditFile[] } };
  const produced = body.artifact.files;
  const verdict: RawVerdict = { phase: 'edit', verdict: 'accepted', producedFiles: produced.map(file => file.id), recordedMessage: raw.recordedMessage };
  // The answer is accepted now: what the gate says of it, with the edits that came before it in the recorded run.
  const applied = [...appliedOf(calls, cursor.appliedCount, mechanical), { mode: 'model' as const, kind: body.kind, artifact: { files: produced } }];
  const triage = meta.triage as NrpTriage;
  const issues = await freshIssues(meta, base, applied, [], triage);
  verdict.gate = { action: issues.failure ? 'failed' : issues.decision.action, ...(issues.decision.kind ? { kind: issues.decision.kind } : {}), fresh: issues.fresh, ...(issues.failure ? { failure: issues.failure } : {}) };
  return verdict;
}


type AgentStep = mls.msg.AIAgentStep;

function agentStepOf(intents: mls.msg.AgentIntent[]): AgentStep | null {
  for (const intent of intents) {
    if (intent.type === 'add-step' && (intent.step as AgentStep).type === 'agent') return intent.step as AgentStep;
  }
  return null;
}

/**
 * l4_p4_303: the accepted answers a real send kept (`answers.jsonl`), repeated in the order of the file through the real hooks. The cursor
 * of each step is not in the file: the first edit order is the one the triage plans from the recorded triage, and every next step is the
 * one the hook before it hands over (the next kind, the retry, the gate, the next gate step), exactly as in the run. An `edit` line goes to
 * `afterNrpEditStep`; a `repair` line goes to `afterNrpGateStep` after `beforeNrpGateStep` has asked for the repair (if the gate says
 * anything else the line is `unexpected` and the replay of the file stops).
 */
async function replayAnswers(meta: RoundMeta, lines: readonly AnswerLine[], base: NrpModuleArtifacts): Promise<AnswersVerdict> {
  const triage = meta.triage as NrpTriage;
  const [first, ...rest] = planNrpEditOrders(base, triage);
  let current: AgentStep | null = first
    ? createEdit30Step(meta.module, meta.request, { ...first, rest: rest.map(order => ({ mode: order.mode, kind: order.kind })), applied: [] })
    : null;
  const verdicts: AnswerVerdict[] = [];
  const hookOf = (line: AnswerLine | null) => ({ message: { orderAt: '1', threadId: 'suite' }, task: { PK: line?.round ?? 'suite' } }) as unknown as mls.msg.ExecutionContext;
  const planOf = (step: AgentStep | null): string => String(step?.planning?.planId ?? '');
  // The edit steps that need no model (the mechanical marks) are run by their own hook, as in the run.
  const advance = async (): Promise<void> => {
    while (current && planOf(current) === 'edit30' && (JSON.parse(String(current.prompt)) as { nrpEdit: { mode: string } }).nrpEdit.mode === 'apply') {
      const { value } = await quietly(() => beforeNrpEditStep(hookOf(null), PARENT, { ...current as AgentStep, stepId: 3 }, 1));
      current = agentStepOf(value);
    }
  };
  let stopped = false;
  for (const [index, line] of lines.entries()) {
    const at = index + 1;
    if (stopped) { verdicts.push({ line: at, kind: line.kind, artifactKind: null, verdict: 'unexpected', message: 'not replayed: an earlier line did not continue the order' }); continue; }
    await advance();
    const wanted = line.kind === 'edit' ? 'edit30' : 'gate40';
    if (!current || planOf(current) !== wanted) {
      verdicts.push({ line: at, kind: line.kind, artifactKind: null, verdict: 'unexpected', message: `the ${line.kind} answer has no ${wanted} step to go to (the order is at ${planOf(current) || 'its end'})` });
      stopped = true;
      continue;
    }
    const given = { ...current, stepId: line.step ?? 7, interaction: { input: [], cost: line.costUsd ?? 0, trace: [], payload: [line.answer] } } as unknown as AgentStep;
    let artifactKind: string | null;
    let intents: mls.msg.AgentIntent[];
    if (line.kind === 'edit') {
      artifactKind = (JSON.parse(String(current.prompt)) as { nrpEdit: { kind: string | null } }).nrpEdit.kind;
      intents = (await quietly(() => afterNrpEditStep(hookOf(line), PARENT, given, 1))).value;
    } else {
      const asked = classifyGate((await quietly(() => beforeNrpGateStep(hookOf(line), PARENT, { ...current as AgentStep, stepId: line.step ?? 7 }, 1))).value);
      const cursor = (JSON.parse(String(current.prompt)) as { nrpGate: { applied: NrpAppliedEdit[]; repaired: NrpRepairRound[] } }).nrpGate;
      const decision = await freshIssues(meta, base, cursor.applied, cursor.repaired, triage);
      artifactKind = decision.decision.kind;
      if (asked.action !== 'repair') {
        verdicts.push({ line: at, kind: 'repair', artifactKind, verdict: 'unexpected', message: `the gate does not ask for a repair here: ${asked.action}` });
        stopped = true;
        continue;
      }
      intents = (await quietly(() => afterNrpGateStep(hookOf(line), PARENT, given, 1))).value;
    }
    const failed = intents.find((intent): intent is mls.msg.AgentIntentUpdateStatus => intent.type === 'update-status' && intent.status === 'failed');
    if (failed) {
      verdicts.push({ line: at, kind: line.kind, artifactKind, verdict: 'refused', message: String(failed.traceMsg) });
      stopped = true;
      continue;
    }
    const next = agentStepOf(intents);
    const edited = intents.map(intent => (intent.type === 'add-step' ? (intent.step as unknown as { type: string; stepTitle?: string; result?: string }) : null))
      .find(step => step?.type === 'result' && String(step.stepTitle).startsWith('Edited '));
    if (line.kind === 'edit' && !edited) {
      const note = intents.find((intent): intent is mls.msg.AgentIntentUpdateStatus => intent.type === 'update-status');
      verdicts.push({ line: at, kind: 'edit', artifactKind, verdict: 'retry', message: String(note?.traceMsg || '') });
    } else {
      const files = edited?.result ? (JSON.parse(edited.result) as { artifact: { files: NrpEditFile[] } }).artifact.files.map(file => file.id) : undefined;
      verdicts.push({ line: at, kind: line.kind, artifactKind, verdict: 'accepted', ...(files ? { files } : {}) });
    }
    current = next;
    if (!current) stopped = true;
  }
  await advance();
  let final: AnswersVerdict['final'] = null;
  if (current && planOf(current) === 'gate40' && !stopped) {
    const classified = classifyGate((await quietly(() => beforeNrpGateStep(hookOf(null), PARENT, { ...current as AgentStep, stepId: 9 }, 1))).value);
    const cursor = (JSON.parse(String(current.prompt)) as { nrpGate: { applied: NrpAppliedEdit[]; repaired: NrpRepairRound[] } }).nrpGate;
    const direct = await freshIssues(meta, base, cursor.applied, cursor.repaired, triage);
    final = { action: classified.action, ...(classified.action === 'repair' && direct.decision.kind ? { kind: direct.decision.kind } : {}), fresh: direct.fresh };
  }
  return { lines: verdicts, final };
}

function sourceOf(path: string, baseFiles: Record<string, string>, merged: Record<string, unknown>): { text: string; baseText: string | null; error?: string } {
  const baseText = baseFiles[path] ?? null;
  const value = merged[path];
  if (baseText !== null) {
    const text = replaceDefsJsonLiteral(baseText, value);
    const error = nrpDefsRoundTripError(text, value);
    return { text, baseText, ...(error ? { error } : {}) };
  }
  // A new file copies a sibling of the same folder (write50 does the same); the id of the sibling is read from its header.
  const folder = path.includes('/') ? path.slice(0, path.lastIndexOf('/') + 1) : '';
  const siblingPath = Object.keys(baseFiles).find(name => name.startsWith(folder) && !name.slice(folder.length).includes('/') && !name.endsWith('/index.defs.ts'))
    || Object.keys(baseFiles).find(name => name.startsWith(folder) && !name.slice(folder.length).includes('/'));
  if (!siblingPath) return { text: '', baseText: null, error: 'no sibling to copy' };
  const siblingSource = baseFiles[siblingPath];
  const nextId = path.slice(folder.length).replace(/\.defs\.ts$/u, '');
  const siblingId = siblingSource.match(/fileReference="[^"]+\/([A-Za-z0-9_]+)\.defs\.ts"/u)?.[1] || nextId;
  const text = defsSourceFromSibling(siblingSource, siblingId, nextId, value);
  const error = nrpDefsRoundTripError(text, value);
  return { text, baseText: null, ...(error ? { error } : {}) };
}

/** Replays one round. The store is installed here and released at the end. */
export async function replayRound(dir: string): Promise<RoundResult> {
  return (await quietly(() => replayLoud(dir))).value;
}

async function replayLoud(dir: string): Promise<RoundResult> {
  const { meta, calls, raw, answers, files } = loadRound(dir);
  if (!files) throw new Error(`${dir}: the base of the module is not recorded.`);
  installStore(meta.module, files);
  try {
    const base = await loadNrpArtifacts(meta.module);
    const triage = meta.triage as NrpTriage;
    const loaded = applyNrpMechanical(base, triage?.mechanical || []);
    const result: RoundResult = { round: meta.round, module: meta.module, edits: [], gates: [], raw: null, flow: '', mergedVsRecorded: 'no recorded write', persist: null };
    if (raw) result.raw = await replayRaw(meta, calls, raw, loaded.artifacts, base);
    if (answers) result.answers = await replayAnswers(meta, answers, base);
    for (const call of calls) {
      if (call.phase !== 'apply') result.edits.push(checkEdit(call, meta, loaded, call.phase === 'repair'));
    }
    const refusedAtEdit = result.edits.some(edit => edit.phase === 'edit' && edit.verdict === 'refused');
    const refusedAtRepair = result.edits.some(edit => edit.phase === 'repair' && edit.verdict === 'refused');
    for (const gate of meta.gates) {
      const applied = appliedOf(calls, gate.appliedCount, loaded.artifacts);
      const cursor = gate.cursor as Json;
      const repaired = (cursor.repaired || []) as NrpRepairRound[];
      const prompt = gatePrompt(meta, cursor, applied);
      const { value } = await quietly(() => beforeNrpGateStep(CONTEXT, PARENT, stepOf(prompt), 1));
      const asksJudge = (cursor.stat as { phase?: string } | undefined)?.phase === 'ask';
      const classified: Classified = asksJudge ? { action: 'judge-prompt' } : classifyGate(value);
      const direct = await freshIssues(meta, base, applied, repaired, triage);
      const kind = classified.action === 'repair' ? (direct.decision.kind || undefined) : undefined;
      const verdict: GateVerdict = {
        title: gate.title,
        recordedNext: gate.recordedNext,
        action: classified.action,
        ...(kind ? { kind } : {}),
        same: nextTitleMatches(gate.recordedNext, classified.action, kind),
        fresh: direct.fresh,
      };
      const failure = classified.failure || direct.failure;
      if (failure) verdict.failure = failure.slice(0, 300);
      result.gates.push(verdict);
      if (classified.action === 'write' || classified.action === 'stat-judge') {
        // The write payload when the hook produced one; before the statistics judge (l4_p4_271) the gate hands over to the judge, whose
        // answer is not recorded, so the module is the overlay of the edits (no judge grant, no `fieldsOnlyFix`).
        const final = classified.write ? classified.write.artifacts : overlayNrpEdits(base, applied);
        const merged = artifactFiles(final);
        if (meta.mergedHash) result.mergedVsRecorded = diffHashes(hashes(merged), meta.mergedHash);
        const changed = changedNrpPaths(base, final);
        const candidate: NonNullable<RoundResult['candidate']> = [];
        const errors: string[] = [];
        for (const path of changed) {
          const built = sourceOf(path, files, merged);
          if (built.error) errors.push(`${path}: ${built.error}`);
          else candidate.push({ path, text: built.text, baseText: built.baseText });
        }
        const recordedWrite = meta.recorded.write as { written?: boolean; fileStates?: Array<{ path: string }> } | undefined;
        result.persist = { changed, recordedFiles: recordedWrite?.written ? (recordedWrite.fileStates || []).map(item => item.path).sort() : null, roundTrip: errors.length ? errors.join('; ') : 'ok' };
        result.candidate = candidate;
      }
    }
    const last = result.gates[result.gates.length - 1];
    if (result.answers && !calls.some(call => call.phase !== 'apply')) result.flow = `raw answers: ${result.answers.lines.map(item => `${item.kind} ${item.verdict}`).join(', ')}`;
    else if (raw && (!calls.some(call => call.phase !== 'apply') || !last)) result.flow = `raw ${raw.phase}: ${result.raw?.verdict}`;
    else if (refusedAtEdit) result.flow = 'refused at edit30 (form check)';
    else if (refusedAtRepair) result.flow = 'refused at the gate40 repair (form check)';
    else if (!last) result.flow = 'no gate step recorded';
    else if (last.action === 'failed') result.flow = 'gate failed';
    else if (last.action === 'write' || last.action === 'stat-judge') result.flow = 'accepted';
    else if (last.action === 'stop') result.flow = 'stopped by the gate';
    else result.flow = `needs a repair of ${last.kind}`;
    return result;
  } finally {
    releaseStore(meta.module);
  }
}

