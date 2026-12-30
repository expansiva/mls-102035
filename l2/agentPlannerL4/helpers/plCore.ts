/// <mls fileReference="_102035_/l2/agentPlannerL4/helpers/plCore.ts" enhancement="_blank"/>

import { readL4Revision } from '/_102035_/l2/solution/candidate/moduleRevision.js';
import { sha256Tobe } from '/_102035_/l2/solution/candidate/tobeDiff.js';
import {
  displayPath,
  fileExists,
  indexedFile,
  listModuleFolders,
  moduleFile,
  moduleFolder,
  normalizeModuleName,
  pipelineFile,
  readJson,
  readPipeline,
  writeJson,
  writePipeline,
  type Ns5FileInfo,
} from '/_102035_/l2/solution/fs.js';
import { readL5Config, writeL5Config } from '/_102035_/l2/solution/lib.js';
import {
  deletePoolMessage,
  listPoolBox,
  nextThread,
  POOL_BOXES,
  POOL_MAX_ROUND,
  readPoolMessage,
  readPoolTrace,
  tracePool,
  writePoolMessage,
  type PoolBox,
  type PoolMessage,
  type PoolTraceLine,
} from '/_102035_/l2/solution/pool.js';
import type { Ns5PipelineState } from '/_102035_/l2/solution/types.js';
import type { PlRevisionIdentity } from '/_102035_/l2/solution/poolPlan.js';
// 2026-10-08: reexport until consumers import from poolPlan. Remove this block when they migrate.
export type { PlRevisionIdentity };

export const PL_FLOW_ID = 'agentPlannerL4' as const;
export const PL_FLOW_VERSION = '2026-12-22-pl-flow-v6' as const;
export const PL_AGENT_NAME = 'agentPlannerL4' as const;

export const PL_STEP_IDS = ['entry10', 'diff20', 'dispatch20', 'loop30'] as const;
export type PlStepId = (typeof PL_STEP_IDS)[number];
/** The step of the four plan files. Not in `PL_STEP_IDS`: a run of the previous path never creates it. */
export const PL_L4FILES_STEP_ID = 'l4files' as const;
export type PlHookId = PlStepId | typeof PL_L4FILES_STEP_ID;

export const PL_KNOWN_FLOW_IDS = ['agentNewSolution5', 'agentReviewSolution', 'agentPlannerL4'] as const;
export const PL_DEFAULT_CANDIDATE_REL = 'tobe/plan' as const;
export const PL_L4DIFF_REL = ['pool/l1/web/l4diff.json', 'pool/l2/web/l4diff.json'] as const;

export const PL_PLANNER_PROJECTS = ['102020', '102021'] as const;
export const PL_L2_AGENT = 'agentPlannerL2' as const;
export const PL_L1_AGENT = 'agentPlannerL1' as const;
/** The two effort agents; a version refuses until both are in the project. */
export const PL_EFFORT_L2_AGENT = 'agentEffortL2' as const;
export const PL_EFFORT_L1_AGENT = 'agentEffortL1' as const;
export const PL_EXCLUDED_TOP = ['pipeline', 'tobe', 'pool', 'releases'] as const;
export const PL_DISPATCH_BODY =
  'Evaluate and dispatch. The recipient decides what to do with these artifacts.';

export const PL_STEP_TITLES: Record<PlStepId, string> = {
  entry10: 'Entry',
  diff20: 'Diff',
  dispatch20: 'Dispatch',
  loop30: 'Loop',
};

export const PL_STEP_DEPENDS_ON: Record<PlStepId, readonly string[]> = {
  entry10: [],
  diff20: ['entry10-done'],
  dispatch20: ['diff20-done'],
  loop30: ['dispatch20-done'],
};

const FAST_RE = /(^|\s)\/fast(?=\s|$)/i;
const ESTIMATE_RE = /(^|\s)\/estimate(?=\s|$)/i;
const ADOPT_RE = /(^|\s)\/adopt(?=\s|$)/i;
const APPLY_RE = /(^|\s)\/apply(?=\s|$)/i;
const IMPLEMENTED_RE = /(^|\s)\/implemented(?=\s|$)/i;
const CONFIRM_RE = /(^|\s)\/confirm(?=\s|$)/i;
const SEAL_RE = /(^|\s)\/seal(?=\s|$)/i;
const L4FILES_RE = /(^|\s)\/l4files(?=\s|$)/i;
const ANSWERS_RE = /(^|\s)\/answers(?=\s|$)/i;
const LANGUAGES_RE = /(^|\s)\/languages(?:\s+(?!\/)([A-Za-z0-9,-]+))?(?:\s+default=([A-Za-z0-9-]+))?(?=\s|$)/i;
const CANDIDATE_RE = /(^|\s)\/candidate(?:\s+(?!\/)(\S+))?(?=\s|$)/i;

export interface PlParsedInvocation {
  fast: boolean;
  estimate: boolean;
  /** `/adopt`: adopt the output of the review as the active, result revision of the module's change. Plans nothing. */
  adopt: boolean;
  /** `/apply`: apply the sealed, active revision of the module (the "Apply" button, with no screen). Plans nothing. */
  apply: boolean;
  /** `/implemented`: the screen's completion of an applied change, with no screen. Lists the pending commands; with `/confirm` records them and completes. Plans nothing. */
  implemented: boolean;
  /** `/confirm`: only meaningful with `/implemented`. */
  confirm: boolean;
  /** `/seal`: the screen's "save" of the edits made to the candidate since the last seal (a second `@@agentNewReleasePrompt` on the same change leaves them unsealed). Plans nothing. */
  seal: boolean;
  /** `/languages <code,code> [default=<code>]`: the screen's direct language save (`saveDirectLanguageMetadata`), with no screen. Null when the command is absent. Plans nothing. */
  languages: { codes: string[]; defaultLanguage: string } | null;
  module: string;
  /** Resolved `l4/` folder when `/candidate` is present; otherwise `''`. */
  candidate: string;
  /** `/l4files`: the two planners talk over the four plan files of the module. */
  l4Files: boolean;
  /** `/answers` no longer exists: it is read only to say so. */
  answers: boolean;
}

export interface PlEntryFacts {
  moduleExists: boolean;
  pipelineStatus: string;
  pipelineFlowId: string;
  l5ConfigExists: boolean;
  /** Verified identity. Null when the root is not a sealed revision, or the manifest did not verify. */
  revision?: PlRevisionIdentity | null;
  /** Declared `baseId` when that release folder is absent. Empty otherwise. */
  releaseMissingBaseId?: string;
}

export type PlInvokeSide = 'l2' | 'l1' | 'effort';

export interface PlOrchestrationRow {
  round: number;
  l2: string;
  l1: string;
  effort: string;
}

export function isPlStepId(value: string): value is PlStepId {
  return (PL_STEP_IDS as readonly string[]).includes(value);
}

export function ownerStepId(planId: string): PlHookId | '' {
  if (isPlStepId(planId)) return planId;
  if (planId === PL_L4FILES_STEP_ID || /^l4files-wait-\d+$/.test(planId)) return PL_L4FILES_STEP_ID;
  for (const id of PL_STEP_IDS) {
    if (planId === `${id}-done` || planId.startsWith(`${id}-clarification`)) continue;
    if (planId.startsWith(`${id}-`)) return id;
  }
  return '';
}

export function moduleTokenOk(moduleName: string): boolean {
  return /^[a-z][A-Za-z0-9]*$/.test(moduleName);
}

export function resolveCandidateFolder(moduleName: string, relativePath = ''): string {
  const mod = normalizeModuleName(moduleName);
  const rel = String(relativePath || '').trim().replace(/^\/+|\/+$/g, '') || PL_DEFAULT_CANDIDATE_REL;
  if (rel.includes('..')) return '';
  if (rel === mod || rel.startsWith(`${mod}/`)) return rel;
  return `${mod}/${rel}`;
}

const REVISION_ROOT_RE = /^([^/]+)\/pipeline\/changes\/([a-zA-Z0-9-]+)\/revisions\/([a-zA-Z0-9-]+)\/l4$/;

/** Sealed revision copy (`…/revisions/<id>/l4`). Anything else, including `tobe/plan`, is null. */
export function parseRevisionRoot(root: string): { changeId: string; revisionId: string } | null {
  const match = REVISION_ROOT_RE.exec(String(root || '').trim());
  if (!match) return null;
  return { changeId: match[2], revisionId: match[3] };
}

export function revisionMissingRefusal(moduleName: string, changeId: string, revisionId: string): string {
  return `Revision ${changeId}/${revisionId} of "${moduleName}" is missing or its files differ from manifest.json.`;
}

export function releaseMissingRefusal(moduleName: string, baseId: string): string {
  return `Release ${baseId} of "${moduleName}" is missing.`;
}

function revisionSegment(value: string): boolean {
  return /^[a-zA-Z0-9-]+$/.test(value);
}

/** Literal release folder, outside the `/candidate` override. Empty when `baseId` is not a path segment. */
export function releaseL4Root(moduleName: string, baseId: string): string {
  if (!revisionSegment(baseId)) return '';
  return `${normalizeModuleName(moduleName)}/pipeline/releases/${baseId}/l4`;
}

export function releaseL4Present(moduleName: string, baseId: string): boolean {
  const root = releaseL4Root(moduleName, baseId);
  if (!root) return false;
  return fileExists({
    project: moduleFile(moduleName).project,
    level: 4,
    folder: root,
    shortName: 'module',
    extension: '.defs.ts',
  });
}

function revisionManifestFile(moduleName: string, changeId: string, revisionId: string): Ns5FileInfo {
  return {
    project: moduleFile(moduleName).project,
    level: 4,
    folder: `${normalizeModuleName(moduleName)}/pipeline/changes/${changeId}/revisions/${revisionId}`,
    shortName: 'manifest',
    extension: '.json',
  };
}

/** `baseId` declared by the revision manifest. Does not verify hashes — `readL4Revision` does that. */
export async function declaredRevisionBaseId(moduleName: string): Promise<string> {
  const canonical = normalizeModuleName(moduleName);
  const rev = parseRevisionRoot(moduleFolder(canonical));
  if (!rev) return '';
  const manifest = await readJson<{ baseId?: unknown }>(revisionManifestFile(canonical, rev.changeId, rev.revisionId));
  const baseId = typeof manifest?.baseId === 'string' ? manifest.baseId.trim() : '';
  return baseId;
}

/** Verified revision identity, or null when the root is not a revision or `readL4Revision` rejects it. */
export async function loadPlRevision(moduleName: string): Promise<PlRevisionIdentity | null> {
  const canonical = normalizeModuleName(moduleName);
  const rev = parseRevisionRoot(moduleFolder(canonical));
  if (!rev) return null;
  const manifest = await readL4Revision(moduleFile(canonical).project, canonical, rev.changeId, rev.revisionId);
  if (!manifest) return null;
  return {
    changeId: manifest.changeId,
    revisionId: manifest.revisionId,
    baseId: manifest.baseId,
    manifestHash: await sha256Tobe(manifest.files),
  };
}

export function candidateRootOf(moduleName: string): string {
  const root = moduleFolder(moduleName);
  const canonical = normalizeModuleName(moduleName);
  return root === canonical ? '' : root;
}

export function unknownPipelineFlowId(flowId: string): string {
  const id = String(flowId || '').trim();
  if (!id) return '';
  return (PL_KNOWN_FLOW_IDS as readonly string[]).includes(id) ? '' : id;
}

export function parsePlInvocation(value: string): PlParsedInvocation {
  const raw = String(value || '').replace(/^@@agentPlannerL4\b/i, ' ').trim();
  const fast = FAST_RE.test(raw);
  const estimate = ESTIMATE_RE.test(raw);
  const apply = APPLY_RE.test(raw);
  const adopt = ADOPT_RE.test(raw);
  const implemented = IMPLEMENTED_RE.test(raw);
  const confirm = CONFIRM_RE.test(raw);
  const seal = SEAL_RE.test(raw);
  const languagesMatch = LANGUAGES_RE.exec(raw);
  const languages = languagesMatch ? { codes: (languagesMatch[2] || '').split(',').map(code => code.trim()).filter(Boolean), defaultLanguage: languagesMatch[3] || '' } : null;
  const candidateMatch = CANDIDATE_RE.exec(raw);
  const hasCandidate = !!candidateMatch;
  const l4Files = L4FILES_RE.test(raw);
  const answers = ANSWERS_RE.test(raw);
  const candidateRel = candidateMatch?.[2] || '';
  const stripped = raw
    .replace(new RegExp(FAST_RE.source, 'gi'), ' ')
    .replace(new RegExp(ESTIMATE_RE.source, 'gi'), ' ')
    .replace(new RegExp(APPLY_RE.source, 'gi'), ' ')
    .replace(new RegExp(ADOPT_RE.source, 'gi'), ' ')
    .replace(new RegExp(IMPLEMENTED_RE.source, 'gi'), ' ')
    .replace(new RegExp(CONFIRM_RE.source, 'gi'), ' ')
    .replace(new RegExp(LANGUAGES_RE.source, 'gi'), ' ')
    .replace(new RegExp(SEAL_RE.source, 'gi'), ' ')
    .replace(new RegExp(CANDIDATE_RE.source, 'gi'), ' ')
    .replace(new RegExp(L4FILES_RE.source, 'gi'), ' ')
    .replace(new RegExp(ANSWERS_RE.source, 'gi'), ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const token = stripped.split(' ')[0] || '';
  const module = moduleTokenOk(token) ? token : normalizeModuleName(token, '');
  const candidate = hasCandidate && module ? resolveCandidateFolder(module, candidateRel) : '';
  return { fast, estimate, apply, adopt, implemented, confirm, languages, seal, module, candidate, l4Files, answers };
}

export function existingModuleName(moduleName: string): string {
  const wanted = moduleName.toLowerCase();
  for (const name of listModuleFolders()) {
    if (name.toLowerCase() === wanted) return name;
  }
  return '';
}

/** Options that do not go together with `/l4files`. Read before any command runs. */
export function plL4FilesRefusal(invocation: PlParsedInvocation): string {
  if (invocation.answers) return `The /answers option no longer exists: run @@agentPlannerL4 ${invocation.module || '<module>'} /l4files.`;
  if (!invocation.l4Files) return '';
  const other = [
    invocation.adopt && '/adopt',
    invocation.apply && '/apply',
    invocation.seal && '/seal',
    invocation.implemented && '/implemented',
    invocation.languages && '/languages',
  ].filter(Boolean);
  return other.length ? `/l4files does not go with ${other.join(', ')}.` : '';
}

/** The refusals both paths share, before anything of the module is looked at. */
export function plModuleRefusal(invocation: PlParsedInvocation, moduleExists: boolean): string {
  if (invocation.estimate) return 'not available yet';
  if (!invocation.module) return 'Provide the module name after @@agentPlannerL4 (lowerCamel).';
  if (!moduleTokenOk(invocation.module)) return 'Module name must be lowerCamel (example: stockControl).';
  if (!moduleExists) return `Module "${invocation.module}" does not exist in l4/.`;
  return '';
}

/**
 * Every deterministic refusal of the invocation in one pure place. Empty string means
 * the run may continue. Texts are English (i18n default).
 */
export function plEntryRefusal(invocation: PlParsedInvocation, facts: PlEntryFacts): string {
  const unnamed = plModuleRefusal(invocation, facts.moduleExists);
  if (unnamed) return unnamed;
  // A sealed revision has no pipeline.json. The manifest is the gate; the release folder must exist.
  const rev = parseRevisionRoot(invocation.candidate);
  if (rev) {
    if (facts.releaseMissingBaseId) return releaseMissingRefusal(invocation.module, facts.releaseMissingBaseId);
    if (!facts.revision) return revisionMissingRefusal(invocation.module, rev.changeId, rev.revisionId);
  } else if (facts.pipelineStatus !== 'complete') {
    return `Module "${invocation.module}" pipeline is not complete.`;
  }
  if (!facts.l5ConfigExists) return 'l5/config.json is missing.';
  return '';
}

export async function gatherPlEntryFacts(moduleName: string): Promise<PlEntryFacts> {
  const existing = moduleName ? existingModuleName(moduleName) : '';
  const pipeline = existing ? await readPipeline(existing) : null;
  const config = await readL5Config();
  const facts: PlEntryFacts = {
    moduleExists: !!existing,
    pipelineStatus: pipeline?.status || '',
    pipelineFlowId: pipeline?.flowId || '',
    l5ConfigExists: config !== null,
    revision: null,
    releaseMissingBaseId: '',
  };
  if (!existing || !parseRevisionRoot(moduleFolder(existing))) return facts;
  const baseId = await declaredRevisionBaseId(existing);
  if (baseId && !releaseL4Present(existing, baseId)) {
    facts.releaseMissingBaseId = baseId;
    return facts;
  }
  facts.revision = await loadPlRevision(existing);
  return facts;
}

/** Records `revision` on the pipeline under the current module root. Creates the file when absent. */
export async function writePlRevision(moduleName: string, revision: PlRevisionIdentity | null): Promise<void> {
  const canonical = normalizeModuleName(moduleName);
  const pipeline = await readPipeline(canonical);
  await writeJson(pipelineFile(canonical), {
    ...(pipeline ?? { moduleName: canonical }),
    revision,
    updatedAt: new Date().toISOString(),
  });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

export interface PlL5AdjustResult {
  config: Record<string, unknown>;
  adjusted: string[];
}

/**
 * Append planner projects to workspaceDependencies (existing order kept) and fill
 * `projects[id] = { root: '../mls-<id>', type: 'lib' }` when missing. No-op when both
 * 102020 and 102021 are already declared — caller must not rewrite the file then.
 */
export function adjustL5PlannerDeps(config: Record<string, unknown>): PlL5AdjustResult {
  const deps = Array.isArray(config.workspaceDependencies) ? [...config.workspaceDependencies] : [];
  const projects = isRecord(config.projects) ? { ...config.projects } : {};
  const adjusted: string[] = [];
  for (const id of PL_PLANNER_PROJECTS) {
    if (!deps.some(entry => String(entry) === id)) {
      deps.push(id);
      adjusted.push(`workspaceDependencies:+${id}`);
    }
    if (!isRecord(projects[id])) {
      projects[id] = { root: `../mls-${id}`, type: 'lib' };
      adjusted.push(`projects:+${id}`);
    }
  }
  if (!adjusted.length) return { config, adjusted };
  return { config: { ...config, workspaceDependencies: deps, projects }, adjusted };
}

/** Writes only when something was missing. Records tokens on the module pipeline. */
export async function applyL5PlannerDeps(moduleName: string): Promise<string[]> {
  const config = await readL5Config();
  // entry10 already refuses when the file is missing; a silent no-op here would hide the day
  // another caller reaches this without that guard.
  if (!config) throw new Error('[agentPlannerL4] l5/config.json is missing — cannot adjust planner dependencies.');
  const { config: next, adjusted } = adjustL5PlannerDeps(config);
  if (!adjusted.length) return [];
  await writeL5Config(next);
  const pipeline = await readPipeline(moduleName);
  if (pipeline) {
    const nextPipeline: Ns5PipelineState = {
      ...pipeline,
      l5Adjusted: [...(pipeline.l5Adjusted || []), ...adjusted],
      updatedAt: new Date().toISOString(),
    };
    await writePipeline(nextPipeline);
  }
  return adjusted;
}

export function createPlAgentStep(stepId: PlStepId, moduleName: string): mls.msg.AIAgentStep {
  const dependsOn = [...PL_STEP_DEPENDS_ON[stepId]];
  return {
    type: 'agent',
    stepId: 0,
    interaction: null,
    stepTitle: PL_STEP_TITLES[stepId],
    status: dependsOn.length ? 'waiting_dependency' : 'waiting_human_input',
    nextSteps: [],
    agentName: PL_AGENT_NAME,
    prompt: JSON.stringify({ planId: stepId, moduleName }),
    rags: [],
    planning: {
      planId: stepId,
      dependsOn,
      executionMode: 'sequential',
      executionHost: 'client',
    },
  };
}

export function buildPlPlannedSteps(moduleName: string): mls.msg.AIAgentStep[] {
  return PL_STEP_IDS.map(stepId => createPlAgentStep(stepId, moduleName));
}

export function plDispatchSubject(moduleName: string): string {
  return `Changed artifacts of ${moduleName}`;
}

/**
 * Same lookup `getInstanceByName` uses (a `.ts` whose shortName is the agent), without
 * importing the module. Missing file ⇒ not available. File present ⇒ create the step;
 * a later host `Invalid agent` still surfaces if `createAgent` is absent.
 */
export function plannerAgentPresent(agentName: string): boolean {
  if (!agentName.startsWith('agent')) return false;
  for (const file of Object.values(mls.stor.files)) {
    if (!file || file.status === 'deleted') continue;
    if (file.extension !== '.ts') continue;
    if (String(file.shortName || '') !== agentName) continue;
    return true;
  }
  return false;
}

function topSegmentAfterModule(folder: string, root: string): string {
  const rest = folder === root
    ? ''
    : folder.startsWith(`${root}/`)
      ? folder.slice(root.length + 1)
      : folder;
  return rest.split('/').filter(Boolean)[0] || '';
}

function artifactRelPath(file: { folder?: string; shortName?: string; extension?: string }, root: string): string {
  const folder = String(file.folder || '');
  const rest = folder === root
    ? ''
    : folder.startsWith(`${root}/`)
      ? folder.slice(root.length + 1)
      : folder;
  const name = `${file.shortName || ''}${file.extension || ''}`;
  return rest ? `${rest}/${name}` : name;
}

/** Module artifacts sent to the L1/L2 planners. */
export function listPlArtifacts(moduleName: string): string[] {
  const root = moduleFolder(moduleName);
  const project = moduleFile(moduleName).project;
  const files = mls.stor.files as Record<string, mls.stor.IFileInfo | undefined>;
  const found = new Map<string, true>();

  const consider = (file: { folder?: string; shortName?: string; extension?: string; status?: string }) => {
    if (file.status === 'deleted' || !file.shortName) return;
    const folder = String(file.folder || '');
    const top = topSegmentAfterModule(folder, root);
    if ((PL_EXCLUDED_TOP as readonly string[]).includes(top)) return;
    const rel = artifactRelPath(file, root);
    if (rel && rel !== 'catalog.defs.ts' && rel !== 'improve.defs.ts') found.set(rel, true);
  };

  for (const file of Object.values(files)) {
    if (!file || file.project !== project || Number(file.level) !== 4) continue;
    const folder = String(file.folder || '');
    if (folder !== root && !folder.startsWith(`${root}/`)) continue;
    consider(file);
  }

  return [...found.keys()].sort();
}

export function buildPlPoolMessage(
  moduleName: string,
  to: 'l1' | 'l2',
  thread: string,
  artifacts: string[],
): PoolMessage {
  return {
    from: 'l4',
    to,
    thread,
    round: 1,
    mode: 'estimate',
    subject: plDispatchSubject(moduleName),
    artifacts: [...artifacts],
    body: PL_DISPATCH_BODY,
  };
}

export function invokePlanId(box: 'l1' | 'l2', thread: string, round: number): string {
  return `pool-${box}-${thread}-${round}`;
}

export function plRoundPlanId(side: PlInvokeSide, round: number): string {
  return side === 'effort' ? `l2-effort-r${round}` : `${side}-r${round}`;
}

export function plRoundTitle(side: PlInvokeSide, round: number): string {
  if (side === 'effort') return `L2 effort r${round}`;
  if (side === 'l1') return `L1 r${round}`;
  return `L2 r${round}`;
}

export function plStepPrompt(moduleName: string, thread: string, file: string): string {
  return JSON.stringify({ moduleName, thread, file, candidate: candidateRootOf(moduleName) });
}

export function createPlInvokeStep(args: {
  agentName: string;
  moduleName: string;
  thread: string;
  file: string;
  planId: string;
  dependsOn?: string[];
  stepTitle?: string;
}): mls.msg.AIAgentStep {
  const dependsOn = [...(args.dependsOn || [])];
  return {
    type: 'agent',
    stepId: 0,
    interaction: null,
    stepTitle: args.stepTitle
      || (args.agentName === PL_L1_AGENT ? 'Planner L1' : 'Planner L2'),
    status: dependsOn.length ? 'waiting_dependency' : 'waiting_human_input',
    nextSteps: [],
    agentName: args.agentName,
    prompt: plStepPrompt(args.moduleName, args.thread, args.file),
    rags: [],
    planning: {
      planId: args.planId,
      dependsOn,
      executionMode: 'sequential',
      executionHost: 'client',
    },
  };
}

export function createPlLoopWaitStep(moduleName: string, dependsOn: string[], tick: number): mls.msg.AIAgentStep {
  const planId = `loop30-wait-${tick}`;
  return {
    type: 'agent',
    stepId: 0,
    interaction: null,
    stepTitle: PL_STEP_TITLES.loop30,
    status: dependsOn.length ? 'waiting_dependency' : 'waiting_human_input',
    nextSteps: [],
    agentName: PL_AGENT_NAME,
    prompt: JSON.stringify({ planId, moduleName }),
    rags: [],
    planning: {
      planId,
      dependsOn,
      executionMode: 'sequential',
      executionHost: 'client',
    },
  };
}

export function nextLoopWaitTick(planId: string): number {
  const match = /^loop30-wait-(\d+)$/.exec(planId);
  return match ? Number(match[1]) + 1 : 1;
}

export interface PlDispatchRun {
  artifacts: string[];
  thread: string;
  l2File: Ns5FileInfo;
  l2Path: string;
  invokeL2: boolean;
  status: string;
}

export async function runPlDispatch(moduleName: string, now: Date): Promise<PlDispatchRun> {
  // Only pool/l2 is a despacho — the L1 mailbox is fed later by L2's own l2→l1 message
  // (maybeL1Step in loop30). pool/l1/web/l4diff.json keeps being written by diff20; that is
  // the diff artifact, not a despacho, and L1 reads it straight off disk.
  const artifacts = [...listPlArtifacts(moduleName), ...PL_L4DIFF_REL];
  const thread = nextThread(moduleName, now);
  const at = now.toISOString();
  const l2File = await writePoolMessage(moduleName, buildPlPoolMessage(moduleName, 'l2', thread, artifacts), now);
  const l2Path = displayPath(l2File);
  const base = { at, thread, round: 1 as const, mode: 'estimate' as const, from: 'l4' as const, outcome: 'delivered' as const };
  await tracePool(moduleName, { ...base, file: l2Path, to: 'l2' });
  const invokeL2 = plannerAgentPresent(PL_L2_AGENT);
  return { artifacts, thread, l2File, l2Path, invokeL2, status: formatMissingPlannerStatus(1, invokeL2) };
}

export function createRound1InvokeSteps(moduleName: string, run: PlDispatchRun): mls.msg.AIAgentStep[] {
  if (!run.invokeL2) return [];
  return [createPlInvokeStep({
    agentName: PL_L2_AGENT,
    moduleName,
    thread: run.thread,
    file: run.l2Path,
    planId: plRoundPlanId('l2', 1),
    stepTitle: plRoundTitle('l2', 1),
  })];
}

function otherBox(box: PoolBox): PoolBox {
  return box === 'l4' ? 'l2' : 'l4';
}

function listIndexedPoolFiles(moduleName: string, folder: string): Ns5FileInfo[] {
  const project = moduleFile(moduleName).project;
  const files = mls.stor.files as Record<string, mls.stor.IFileInfo | undefined>;
  const found = new Map<string, Ns5FileInfo>();
  const consider = (file: { folder?: string; shortName?: string; extension?: string; status?: string }) => {
    if (file.status === 'deleted' || !file.shortName) return;
    if (String(file.folder || '') !== folder) return;
    const info: Ns5FileInfo = {
      project, level: 4, folder, shortName: String(file.shortName), extension: String(file.extension || ''),
    };
    found.set(`${info.shortName}${info.extension}`, info);
  };
  for (const file of Object.values(files)) {
    if (!file || file.project !== project || Number(file.level) !== 4) continue;
    consider(file);
  }
  return [...found.values()];
}

/** `l4/<mod>/pool/<box>/web/**.json` — not pool messages (menu/needs/backend/effort). */
export function listPoolWebFiles(moduleName: string, box: PoolBox): Ns5FileInfo[] {
  const folder = `${moduleFolder(moduleName)}/pool/${box}/web`;
  return listIndexedPoolFiles(moduleName, folder).filter(file => file.extension === '.json');
}

/**
 * se os artefatos do l4 mudarem, todo o planejamento dos pools deve ser refeito
 *
 * Wipes every mailbox of the module: pool messages (trace `processed` then
 * `deletePoolMessage`) and `web/*.json`. Records `poolWiped` on the l4 pipeline.
 * Trace outcome stays `processed` (the pool enum does not grow); the reason is
 * `pool wiped: l4 changed`. This also invalidates an `implement` message left
 * unconsumed by a prior accept: a new plan invalidates an old accept, so nothing
 * survives entry regardless of `mode`.
 */
export async function wipeModulePool(moduleName: string, now: Date): Promise<string[]> {
  const wiped: string[] = [];
  const at = now.toISOString();
  const threadFallback = `${normalizeModuleName(moduleName)}-00000000000000`;
  for (const box of POOL_BOXES) {
    for (const file of listPoolBox(moduleName, box)) {
      const path = displayPath(file);
      let from: PoolBox = otherBox(box);
      let to: PoolBox = box;
      let thread = threadFallback;
      let round = 1;
      let mode: PoolMessage['mode'] = 'implement';
      try {
        const message = await readPoolMessage(file);
        from = message.from;
        to = message.to;
        thread = message.thread;
        round = message.round;
        mode = message.mode;
      } catch {
        // unreadable leftover: still wipe, with a synthetic trace so deletePoolMessage can run
      }
      await tracePool(moduleName, {
        at, file: path, from, to, thread, round, mode,
        outcome: 'processed',
      });
      await deletePoolMessage(moduleName, file, path);
      wiped.push(path);
    }
    for (const file of listPoolWebFiles(moduleName, box)) {
      const path = displayPath(file);
      const indexed = indexedFile(file);
      if (!indexed) continue;
      const { deleteFile } = await import('/_102027_/l2/libStor.js');
      await deleteFile(indexed);
      wiped.push(path);
    }
  }
  const pipeline = await readPipeline(moduleName);
  if (pipeline) {
    await writeJson(pipelineFile(moduleName), { ...pipeline, poolWiped: wiped, updatedAt: at });
  }
  return wiped;
}

export async function findOldestBoxMessage(
  moduleName: string,
  box: PoolBox,
  from: PoolBox,
  thread: string,
): Promise<PlBoxMessage | null> {
  const items = await loadPlBoxMessages(moduleName, box);
  const match = items.filter(item => item.message.thread === thread && item.message.from === from);
  return match[0] || null;
}

function hasPoolWebJson(moduleName: string, box: PoolBox, shortName: string): boolean {
  return listPoolWebFiles(moduleName, box).some(file => file.shortName === shortName && file.extension === '.json');
}

/**
 * `l4/<mod>/pool/<side>/pipeline.json` — the planner's own trace of the run (contract of
 * 2026-09-27). `true` only when the file is on the same `thread` and `status === 'complete'`.
 */
async function hasCompleteSidePipeline(moduleName: string, side: PoolBox, thread: string): Promise<boolean> {
  const file: Ns5FileInfo = {
    project: moduleFile(moduleName).project,
    level: 4,
    folder: `${moduleFolder(moduleName)}/pool/${side}`,
    shortName: 'pipeline',
    extension: '.json',
  };
  const pipeline = await readJson<{ thread?: unknown; status?: unknown }>(file);
  return !!pipeline && pipeline.thread === thread && pipeline.status === 'complete';
}

/**
 * After an L2/L1 invoke, the table cell is `done` only when the planner produced.
 * L2: `pool/l2/web/menu.json` and (a `l2→l1` message, or `pool/l2/pipeline.json` complete on
 * `thread` — the L1 contract of 2026-09-27 deletes the message once processed).
 * L1: `l1→l2` message, or `backend.json`, or `pool/l1/pipeline.json` complete on `thread`.
 * No production → `no-output` (the loop fails the task with "<planId> ran without output").
 */
export async function plInvokeOutput(
  side: 'l2' | 'l1',
  moduleName: string,
  thread: string,
): Promise<'done' | 'no-output'> {
  const pipelineComplete = await hasCompleteSidePipeline(moduleName, side, thread);
  if (side === 'l2') {
    const hasMenu = hasPoolWebJson(moduleName, 'l2', 'menu');
    const needs = await findOldestBoxMessage(moduleName, 'l1', 'l2', thread);
    return hasMenu && (needs || pipelineComplete) ? 'done' : 'no-output';
  }
  const reply = await findOldestBoxMessage(moduleName, 'l2', 'l1', thread);
  const hasBackend = hasPoolWebJson(moduleName, 'l2', 'backend');
  return reply || hasBackend || pipelineComplete ? 'done' : 'no-output';
}

export async function writePlOrchestration(
  moduleName: string,
  table: PlOrchestrationRow[],
): Promise<void> {
  const pipeline = await readPipeline(moduleName);
  if (!pipeline) return;
  await writeJson(pipelineFile(moduleName), {
    ...pipeline,
    plOrchestration: table,
    updatedAt: new Date().toISOString(),
  });
}

export function formatMissingPlannerStatus(round: number, l2Available: boolean): string {
  if (l2Available) return '';
  return `round ${round}/${POOL_MAX_ROUND} · l2 pending (agentPlannerL2 not available). Requests stayed in the box.`;
}

export interface PlBoxMessage {
  file: Ns5FileInfo;
  path: string;
  message: PoolMessage;
}

export async function loadPlBoxMessages(moduleName: string, box: PoolBox): Promise<PlBoxMessage[]> {
  const out: PlBoxMessage[] = [];
  for (const file of listPoolBox(moduleName, box)) {
    out.push({ file, path: displayPath(file), message: await readPoolMessage(file) });
  }
  return out;
}

export function plDeliveredRounds(trace: PoolTraceLine[], thread: string, to: PoolBox): number {
  return trace.filter(line => line.thread === thread && line.to === to && line.outcome === 'delivered').length;
}

export interface PlLoopInvoke {
  box: 'l1' | 'l2';
  agentName: string;
  file: Ns5FileInfo;
  path: string;
  thread: string;
  round: number;
  from: PoolBox;
  to: PoolBox;
  mode: PoolMessage['mode'];
}

export interface PlLoopDecision {
  invoke: PlLoopInvoke[];
  disputed: PlLoopInvoke[];
  stop: boolean;
  status: string;
  maxRound: number;
}

export function decidePlLoop(input: {
  thread: string;
  trace: PoolTraceLine[];
  l1: PlBoxMessage[];
  l2: PlBoxMessage[];
  l1Available: boolean;
  l2Available: boolean;
}): PlLoopDecision {
  const invoke: PlLoopInvoke[] = [];
  const disputed: PlLoopInvoke[] = [];
  const pendingUnavailable: string[] = [];
  const traced = new Set(input.trace.map(line => line.file));
  const alreadyDisputed = new Set(
    input.trace.filter(line => line.outcome === 'disputed').map(line => line.file),
  );

  const handle = (
    box: 'l1' | 'l2',
    items: PlBoxMessage[],
    available: boolean,
    agentName: string,
  ) => {
    const rounds = plDeliveredRounds(input.trace, input.thread, box);
    if (items.length && rounds >= POOL_MAX_ROUND) {
      for (const item of items) {
        if (alreadyDisputed.has(item.path)) continue;
        disputed.push(toInvoke(box, agentName, item));
      }
      return;
    }
    const fresh = items.filter(item => !traced.has(item.path));
    if (fresh.length && rounds < POOL_MAX_ROUND) {
      if (!available) {
        pendingUnavailable.push(box);
        return;
      }
      invoke.push(toInvoke(box, agentName, fresh[0]));
      return;
    }
    if (items.length && !available) pendingUnavailable.push(box);
  };

  handle('l2', input.l2, input.l2Available, PL_L2_AGENT);
  handle('l1', input.l1, input.l1Available, PL_L1_AGENT);

  const maxRound = Math.max(
    1,
    plDeliveredRounds(input.trace, input.thread, 'l2'),
    plDeliveredRounds(input.trace, input.thread, 'l1'),
    ...input.l1.map(item => item.message.round),
    ...input.l2.map(item => item.message.round),
  );
  const stop = invoke.length === 0;
  const status = stop
    ? formatLoopStopStatus(maxRound, disputed.length > 0, pendingUnavailable, input.l1.length + input.l2.length)
    : '';
  return { invoke, disputed, stop, status, maxRound };
}

function toInvoke(box: 'l1' | 'l2', agentName: string, item: PlBoxMessage): PlLoopInvoke {
  return {
    box,
    agentName,
    file: item.file,
    path: item.path,
    thread: item.message.thread,
    round: item.message.round,
    from: item.message.from,
    to: item.message.to,
    mode: item.message.mode,
  };
}

function formatLoopStopStatus(
  maxRound: number,
  disputed: boolean,
  pendingUnavailable: string[],
  pendingCount: number,
): string {
  if (disputed) {
    return `round ${maxRound}/${POOL_MAX_ROUND} · disputed. Messages were not deleted.`;
  }
  const missing: string[] = [];
  if (pendingUnavailable.includes('l2')) missing.push('l2 pending (agentPlannerL2 not available)');
  if (pendingUnavailable.includes('l1')) missing.push('l1 pending (agentPlannerL1 not available)');
  if (missing.length) {
    return `round ${maxRound}/${POOL_MAX_ROUND} · ${missing.join('; ')}. Requests stayed in the box.`;
  }
  if (pendingCount === 0) return `round ${maxRound}/${POOL_MAX_ROUND} · pool empty.`;
  return `round ${maxRound}/${POOL_MAX_ROUND} · pending.`;
}

export async function applyPlLoopDecision(moduleName: string, decision: PlLoopDecision, now: Date): Promise<void> {
  const at = now.toISOString();
  for (const item of decision.disputed) {
    await tracePool(moduleName, {
      at, file: item.path, from: item.from, to: item.to,
      thread: item.thread, round: item.round, mode: item.mode, outcome: 'disputed',
    });
  }
  for (const item of decision.invoke) {
    await tracePool(moduleName, {
      at, file: item.path, from: item.from, to: item.to,
      thread: item.thread, round: item.round, mode: item.mode, outcome: 'delivered',
    });
  }
}

export function latestDeliveredThread(trace: PoolTraceLine[]): string {
  for (let i = trace.length - 1; i >= 0; i -= 1) {
    if (trace[i].outcome === 'delivered' && trace[i].from === 'l4') return trace[i].thread;
  }
  return trace[trace.length - 1]?.thread || '';
}

export interface PlEffortResult {
  /** `l2→l4` effort messages traced `processed` and deleted (round < POOL_MAX_ROUND). */
  processed: string[];
  /** `l2→l4` effort messages that reached POOL_MAX_ROUND: traced `disputed`, kept in the box. */
  disputed: string[];
}

/**
 * `pool/l4` is the mailbox L4 itself owns: L2's `effort40` reports "effort ready" there
 * (`from: 'l2', to: 'l4'`) once per round. Before POOL_MAX_ROUND this is bookkeeping — trace
 * `processed`, then delete, same as any other owner draining its box. A message that reached
 * POOL_MAX_ROUND is proof the rounds ran out without agreement (the same rule `decidePlLoop`
 * applies to l1/l2): it is traced `disputed` and never deleted, so the newRelease review run
 * reads that outcome off `pipeline.json.pool[]` the same way it already does for l1/l2.
 * A second call over an already-disputed message does not re-trace it.
 */
export async function processPlEffortBox(moduleName: string, thread: string, now: Date): Promise<PlEffortResult> {
  const at = now.toISOString();
  const trace = await readPoolTrace(moduleName);
  const current = thread || latestDeliveredThread(trace);
  const alreadyDisputed = new Set(trace.filter(line => line.outcome === 'disputed').map(line => line.file));
  const items = (await loadPlBoxMessages(moduleName, 'l4')).filter(item => !current || item.message.thread === current);
  const processed: string[] = [];
  const disputed: string[] = [];
  for (const item of items) {
    const base = {
      at, file: item.path, from: item.message.from, to: item.message.to,
      thread: item.message.thread, round: item.message.round, mode: item.message.mode,
    };
    if (item.message.round >= POOL_MAX_ROUND) {
      if (!alreadyDisputed.has(item.path)) await tracePool(moduleName, { ...base, outcome: 'disputed' });
      disputed.push(item.path);
      continue;
    }
    await tracePool(moduleName, { ...base, outcome: 'processed' });
    await deletePoolMessage(moduleName, item.file, item.path);
    processed.push(item.path);
  }
  return { processed, disputed };
}

export async function gatherPlLoopDecision(moduleName: string, thread?: string): Promise<PlLoopDecision> {
  const trace = await readPoolTrace(moduleName);
  const current = thread || latestDeliveredThread(trace);
  const l1 = (await loadPlBoxMessages(moduleName, 'l1')).filter(item => !current || item.message.thread === current);
  const l2 = (await loadPlBoxMessages(moduleName, 'l2')).filter(item => !current || item.message.thread === current);
  return decidePlLoop({
    thread: current,
    trace,
    l1,
    l2,
    l1Available: plannerAgentPresent(PL_L1_AGENT),
    l2Available: plannerAgentPresent(PL_L2_AGENT),
  });
}

export function invokeSideOf(item: PlLoopInvoke): PlInvokeSide {
  if (item.box === 'l1') return 'l1';
  if (item.from === 'l1') return 'effort';
  return 'l2';
}

export function createLoopInvokeStep(moduleName: string, item: PlLoopInvoke, dependsOn: string[] = []): mls.msg.AIAgentStep {
  const side = invokeSideOf(item);
  return createPlInvokeStep({
    agentName: item.agentName,
    moduleName,
    thread: item.thread,
    file: item.path,
    planId: plRoundPlanId(side, item.round),
    stepTitle: plRoundTitle(side, item.round),
    dependsOn,
  });
}
