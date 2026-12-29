/// <mls fileReference="_102035_/l2/agentNewSolution5/steps/finalize80/agentNs5Finalize.ts" enhancement="_blank"/>

import { IAgentMeta } from '/_102027_/l2/aiAgentBase.js';
import { getAllSteps } from '/_102027_/l2/aiAgentHelper.js';
import {
  markNs5Complete,
  markNs5Step,
  ns5CodesField,
  ns5IssueCodes,
  nextNs5RunNn,
  ownerStepId,
} from '/_102035_/l2/agentNewSolution5/helpers/ns5Core.js';
import {
  ns5LogAdd,
  ns5LogBegin,
  ns5LogClose,
  ns5LogConclude,
  ns5LogStop,
  type Ns5LogEntry,
} from '/_102035_/l2/agentNewSolution5/helpers/ns5Log.js';
import {
  NS5_STEP_HOOKS,
  drainWaitingSiblings,
  updateStatus,
} from '/_102035_/l2/agentNewSolution5/helpers/ns5Dispatch.js';
import { NS5_DEFS_WRITING_STEPS, ns5CompileGaps } from '/_102035_/l2/agentNewSolution5/helpers/ns5Compile.js';
import {
  collectNs5InboundPending,
} from '/_102035_/l2/solution/gates/integration70/contracts.js';
import {
  displayPath,
  fileExists,
  finalizeReportFile,
  hostRemoveDir,
  integrationFitFile,
  integrationRequestFile,
  listPipelineJsonShortNames,
  moduleFile,
  moduleFolder,
  pipelineFile,
  pipelineJsonFile,
  readDefsJson,
  readPipeline,
  readSolutionRegistry,
  writeDefs,
  writeJson,
  writePipeline,
} from '/_102035_/l2/solution/fs.js';
import {
  applyPlatformBlockDefaults,
  buildProjectsBlock,
  buildSolutionRegistryModuleBlock,
  buildWorkspaceDependencies,
  collectProjectJsonIssues,
  collectPublishableConfigIssues,
  REGISTRY_LEVEL1_SCHEMA_VERSION,
  emptySolutionRegistry,
  ensureProjectAppEnv,
  ensureProjectModule,
  ensureProjectType,
  level1Subtypes,
  readL5Config,
  readL5Project,
  readProjectTypeFromProjectJson,
  upsertSolutionRegistryModule,
  validateSolutionRegistry,
  writeL5Config,
  writeL5Project,
  writeSolutionRegistry,
} from '/_102035_/l2/solution/lib.js';
import { mergeSharedTypes } from '/_102035_/l2/solution/helpers/sharedTypes.js';
import {
  isNs5OntologyV3Entity,
  ns5OntologyEdges,
  type Ns5OntologyEntityViewItem,
} from '/_102035_/l2/solution/ontologyView.js';
import type {
  Ns5IntegrationRequestArtifact,
  Ns5ModuleArtifact,
  Ns5PipelineState,
} from '/_102035_/l2/solution/types.js';
import { NS5_INTEGRATION_REQUEST_SCHEMA_VERSION } from '/_102035_/l2/solution/types.js';
import {
  ensureConfigListsModule,
  formatNs5Oracle,
  withOperationSkipWarning,
  withReviewChecksWarning,
  withReviewFindingWarnings,
  type Ns5FinalizeReport,
  type Ns5OracleSources,
} from '/_102035_/l2/solution/gates/finalize80/contracts.js';
import { ns5SiblingsWithPublishedEvents, runNs5Oracle } from '/_102035_/l2/solution/gates/finalize80/gate.js';
import {
  shouldWriteIntegrationFit,
  withIntegrationFitWarnings,
} from '/_102035_/l2/solution/gates/finalize80/integrationFitWarnings.js';
import { runIntegrationFit } from '/_102035_/l2/solution/integrationFitRun.js';
import { readNs5ReviewLeftovers, readNs5ReviewRepairState } from '/_102035_/l2/agentNewSolution5/steps/review72/repair.js';
import { readLog } from '/_102035_/l2/solution/log/store.js';
import { readNs5OracleSources } from '/_102035_/l2/agentNewSolution5/helpers/ns5OracleSources.js';

const REQUIRED_STEP = 'onboarding75' as const;
const ALREADY_RECORDED = 'finalize80 completion was already recorded.';

interface FinalizeArgs {
  planId: string;
  moduleName: string;
}

export async function beforeNs5FinalizePromptStep(
  _agent: IAgentMeta,
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
  args?: string,
): Promise<mls.msg.AgentIntent[]> {
  let moduleName = '';
  let reportPath = '';
  try {
    const parsed = resolveArgs(context, args || step.prompt);
    moduleName = parsed.moduleName;
    // l4_p4_439 s2: the run that passed deleted `pipeline/`; a second call has nothing left to check.
    if (moduleName && finalizeRecorded(context) && !fileExists(pipelineFile(moduleName))) {
      return [updateStatus(context, findMutableParent(context, parentStep), step, hookSequential, 'completed', `${ALREADY_RECORDED} Never dispatched CB/CF.`)];
    }
    const sources = await loadSources(moduleName);
    await ns5LogBegin(context, moduleName);
    // l4_p4_463: a file with no clean compile and a check that fails are pending lines; the module closes.
    const pending = await compileEntries(moduleName, await requirePipeline(moduleName));
    const oracle = runNs5Oracle(sources);
    // l4_p4_284: the integration fit adds warnings only; a failed or missing fit leaves the oracle report as it is.
    const fitRun = await runIntegrationFit({
      moduleName,
      module: { integration: sources.integration, entities: sources.entities.map(entity => entity.source) },
      siblings: sources.siblings || [],
      previousFiles: [integrationFitFile(moduleName)],
    });
    const { steps } = await requirePipeline(moduleName);
    const fitted = fitRun ? withIntegrationFitWarnings(oracle, fitRun.fit) : oracle;
    const operated = withOperationSkipWarning(fitted, steps.operation15?.skipReason);
    const reviewed = withReviewChecksWarning(withOperationSkipWarning(operated, steps.review72?.skipReason, 'review72'), steps.review72?.checksSkipped);
    const assumed = withOperationSkipWarning(reviewed, steps.assumptions74?.skipReason, 'assumptions74');
    const onboarded = withOperationSkipWarning(assumed, steps.onboarding75?.skipReason, 'onboarding75');
    const undone = (await readNs5ReviewRepairState(moduleName))?.reverted;
    const report = withReviewFindingWarnings(onboarded, await readNs5ReviewLeftovers(moduleName), undone);
    reportPath = await writeJson(finalizeReportFile(moduleName), report);
    const artifactPaths = [reportPath];
    if (fitRun && shouldWriteIntegrationFit(fitRun.fit, fitRun.previous)) {
      artifactPaths.push(await writeJson(integrationFitFile(moduleName), fitRun.fit));
    }
    if (report.finalStatus !== 'passed') pending.push(...checkEntries(moduleName, report));

    const registry = await persistRegistry(moduleName, sources);
    if ('path' in registry) artifactPaths.push(registry.path);
    else {
      pending.push({ item: 'registry', type: 'error', what: 'registry', name: moduleName, where: 'l5/', why: registry.issue, todo: 'generator' });
    }
    artifactPaths.push(...await persistInboundRequests(moduleName, sources));
    const publishIssues = await persistL5(moduleName, sources.module.userLanguage, sources.entities.map(entity => entity.source));
    artifactPaths.push(...publishIssues.paths);
    let pipeline = await requirePipeline(moduleName);
    const approvedAt = new Date().toISOString();
    pipeline = await writeStepState(pipeline, {
      status: 'approved',
      updatedAt: approvedAt,
      artifactPaths,
      ...(pipeline.invocation.fast ? { autoReason: 'fast' } : {}),
    });
    pipeline = markNs5Complete(pipeline, approvedAt);
    await writePipeline(pipeline);
    await concludeLog(context, moduleName, pending);
    const open = await ns5LogClose(context, moduleName);
    const mutationParent = findMutableParent(context, parentStep);
    const already = finalizeRecorded(context);
    const extra = already ? [] : [doneAnchor(context, mutationParent, moduleName, artifactPaths, report)];
    const base = already
      ? ALREADY_RECORDED
      : `finalize80 ${open.count ? open.sentence : 'passed'}; pipeline complete.${
        publishIssues.issues.length
          ? ` PUBLISH CHECKLIST (${publishIssues.issues.length}): ${publishIssues.issues.slice(0, 8).join('; ')}`
          : ' Publish checklist clean.'
      }`;
    const verdict = publishIssues.issues.length || open.count ? 'degraded' : 'completed';
    await persistRunSummary(context, moduleName, verdict, base, report, publishIssues.issues);
    const kept = await deletePipeline(moduleName);
    return [
      ...extra,
      updateStatus(context, mutationParent, step, hookSequential, 'completed', `${base}${kept} Never dispatched CB/CF.`),
    ];
  } catch (error) {
    const message = errorMessage(error);
    await recordFailure(moduleName, message, reportPath);
    if (moduleName) {
      try {
        await persistRunSummary(context, moduleName, 'failed', message, null, []);
      } catch { /* summary must not hide the step failure */ }
    }
    const trace = `${message}${await ns5LogStop(context, moduleName, 'finalize', message)}`;
    return [
      ...drainWaitingSiblings(context, step, hookSequential, `stopped: ${message}`),
      updateStatus(context, parentStep, step, hookSequential, 'failed', trace),
    ];
  }
}

export async function afterNs5FinalizePromptStep(
  _agent: IAgentMeta,
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
): Promise<mls.msg.AgentIntent[]> {
  const message = 'finalize80 is deterministic and must never receive an LLM response.';
  try {
    const parsed = resolveArgs(context, step.prompt);
    await recordFailure(parsed.moduleName, message, '');
  } catch { /* trace is authoritative */ }
  return [updateStatus(context, parentStep, step, hookSequential, 'failed', message)];
}

function finalizeRecorded(context: mls.msg.ExecutionContext): boolean {
  return getAllSteps(context.task?.iaCompressed?.nextSteps).some(item => item.planning?.planId === 'finalize80-done');
}

/**
 * l4_p4_439 s2: `pipeline/` is the trace of the run, and a run that passed leaves none. It never throws:
 * the module is already approved, so a file that stays is only named in the returned note.
 * `pipeline.json` goes last, so a deletion that stops halfway still says the module is complete.
 */
async function deletePipeline(moduleName: string): Promise<string> {
  const project = mls.actualProject || 0;
  const folder = `${moduleFolder(moduleName)}/pipeline`;
  const state = mls.stor.getKeyToFile(pipelineFile(moduleName));
  const files = Object.values(mls.stor.files).filter(file => !!file && file.project === project && file.level === 4
    && file.status !== 'deleted' && (file.folder === folder || String(file.folder || '').startsWith(`${folder}/`)));
  files.sort((a, b) => Number(mls.stor.getKeyToFile(a) === state) - Number(mls.stor.getKeyToFile(b) === state));
  let current = `l4/${folder}/`;
  try {
    const { deleteFile } = await import('/_102027_/l2/libStor.js');
    for (const file of files) {
      current = displayPath(file);
      await deleteFile(file);
    }
    // The folder too, where the program can. A file that holds it is only reported: the module is approved.
    current = `l4/${folder}/`;
    const removeDir = hostRemoveDir();
    const held = removeDir ? await removeDir(project, 4, folder) : [];
    return held.length ? ` The module stays approved, but ${current} stays: ${held.join(', ')}.` : '';
  } catch (error) {
    return ` The module stays approved, but ${current} could not be deleted: ${errorMessage(error)}.`;
  }
}

async function loadSources(moduleName: string): Promise<Ns5OracleSources> {
  if (!moduleName) throw new Error('finalize80 needs a moduleName.');
  if (!await readDefsJson<Ns5ModuleArtifact>(moduleFile(moduleName))) {
    throw new Error(`module.defs.ts is missing for ${moduleName}; module10 must run first.`);
  }
  const pipeline = await readPipeline(moduleName);
  if (pipeline?.steps[REQUIRED_STEP]?.status !== 'approved') {
    throw new Error(`${REQUIRED_STEP} must be approved before finalize80 (${moduleName}).`);
  }
  return readNs5OracleSources(moduleName);
}

/** One line for each file with no clean compile, unless its step already said it. */
async function compileEntries(moduleName: string, pipeline: Ns5PipelineState): Promise<Ns5LogEntry[]> {
  const gaps = ns5CompileGaps(pipeline);
  if (!gaps.length) return [];
  const said = new Set((await readLog(mls.actualProject || 0, moduleName, 'l4'))?.lines.map(line => line.item) || []);
  return gaps.flatMap(({ stepId, reason }) => {
    if (said.has(`${stepId.replace(/\d+$/, '')}:file`)) return [];
    const files = (pipeline.steps[stepId]?.artifactPaths || []).filter(file => file.endsWith('.defs.ts'));
    const errors = pipeline.steps[stepId]?.compile?.errors || [];
    const failed = files.filter(file => errors.some(error => error.startsWith(`${file}: `)));
    return (failed.length ? failed : files.length ? files : [stepId]).map((file): Ns5LogEntry => ({
      item: `file:${file}`, type: 'error', what: 'notCompiled', name: file, where: file,
      why: errors.filter(error => error.startsWith(`${file}: `)).join('\n') || reason, todo: 'generator',
    }));
  });
}

/** One item for each place the oracle points at. */
function checkEntries(moduleName: string, report: Ns5FinalizeReport): Ns5LogEntry[] {
  return report.errors.map(issue => {
    const [, space = '', id = ''] = /^([A-Za-z]+)(?:\/index)?(?:\.([A-Za-z0-9]+))?/.exec(issue.path) || [];
    const file = ['journeys', 'ontology', 'entities'].includes(space) && id
      ? `${space === 'entities' ? 'ontology' : space}/${id}.defs.ts`
      : ['access', 'workflows', 'integration', 'rules', 'module'].includes(space) ? `${space}.defs.ts` : '';
    return {
      item: `check:${issue.path}`, type: 'error', what: 'check', name: issue.path, where: `l4/${moduleName}/${file}`,
      why: `${issue.code} ${issue.path}: ${issue.message}`, todo: 'l4',
    };
  });
}

/** What an earlier run of this step said leaves; the lines of the other steps stay. */
async function concludeLog(context: mls.msg.ExecutionContext, moduleName: string, pending: Ns5LogEntry[]): Promise<void> {
  const stale = (await readLog(mls.actualProject || 0, moduleName, 'l4'))?.lines
    .filter(line => /^(file|check):|^registry$/.test(line.item)).map(line => line.item) || [];
  await ns5LogConclude(context, moduleName, 'finalize', [], stale);
  await ns5LogAdd(moduleName, 'finalize', pending);
}

/** `roleTag` as the v3 ontology wrote it, or the v2 `storage.mdmType`. */
function registryRoleTag(entity: Ns5OntologyEntityViewItem): string {
  const source = entity.source;
  if (isNs5OntologyV3Entity(source)) return source.kind === 'role' ? source.roleTag : '';
  return source.storage?.mdmType || '';
}

/** A registry that is invalid, or a write it refuses, is said; a write that fails throws. */
async function persistRegistry(moduleName: string, sources: Ns5OracleSources): Promise<{ path: string } | { issue: string }> {
  const existing = await readSolutionRegistry();
  const current = existing ?? emptySolutionRegistry();
  const subtypes = level1Subtypes();
  if (existing) {
    const gate = validateSolutionRegistry(current, subtypes);
    if (!gate.ok) {
      return { issue: `Solution registry is invalid: ${gate.issues.map(issue => `${issue.code}: ${issue.message}`).join('; ')}` };
    }
  }
  // ns5_47 T0: the level-1 the registry is written against IS `mdm.defs.ts`, and a registry written by
  // an older run carries whatever constant that run used (`ns4-level1-v1`). Stating it on every write is
  // what makes the bench read the version actually in force instead of the one first recorded.
  const rebased = current.level1SchemaVersion === REGISTRY_LEVEL1_SCHEMA_VERSION
    ? current
    : { ...current, level1SchemaVersion: REGISTRY_LEVEL1_SCHEMA_VERSION };
  const next = upsertSolutionRegistryModule(rebased, buildSolutionRegistryModuleBlock({
    moduleName,
    actors: sources.access.actors,
    // ns5_43 T4: the registry states what each entity is, in the words of the form it was written in.
    entities: sources.entities.map(entity => ({
      entityId: entity.entityId,
      kind: entity.kind,
      ...(entity.writerKind !== entity.kind ? { class: entity.writerKind } : {}),
      party: entity.party,
      ...(entity.mdmSubtype ? { mdmSubtype: entity.mdmSubtype } : {}),
      ...(registryRoleTag(entity) ? { roleTag: registryRoleTag(entity) } : {}),
      ...(entity.writerKind === 'mdm' ? { storage: { target: 'mdm' } } : {}),
    })),
    events: sources.integration.outbound
      .filter(item => item.kind === 'event')
      .map(item => ({ eventId: item.event || item.id, on: item.on || '' }))
      .filter(item => item.eventId && item.on),
    updatedAt: new Date().toISOString(),
  }));
  const gate = validateSolutionRegistry(next, subtypes);
  if (!gate.ok) {
    return { issue: `Solution registry write rejected: ${gate.issues.map(issue => `${issue.code}: ${issue.message}`).join('; ')}` };
  }
  return { path: await writeSolutionRegistry(next) };
}

async function persistInboundRequests(moduleName: string, sources: Ns5OracleSources): Promise<string[]> {
  const pending = collectNs5InboundPending(
    sources.integration.inbound,
    moduleName,
    ns5SiblingsWithPublishedEvents(sources.siblings || [], sources.siblingOutbound),
  );
  const paths: string[] = [];
  for (const request of pending) {
    const artifact: Ns5IntegrationRequestArtifact = {
      schemaVersion: NS5_INTEGRATION_REQUEST_SCHEMA_VERSION,
      requestedBy: request.requestedBy,
      eventId: request.eventId,
      ...(request.on ? { on: request.on } : {}),
      entityRefs: request.entityRefs,
      description: request.description,
      status: 'requested',
      ...(request.to ? { to: request.to } : {}),
    };
    const file = integrationRequestFile(request.targetModule, request.requestedBy, request.eventId);
    paths.push(await writeDefs(
      file,
      `${request.requestedBy}${request.eventId}Request`,
      artifact,
      'Ns5IntegrationRequestArtifact',
    ));
  }
  return paths;
}

/** What finalize writes into `l5/project.json` after the module is listed. A run that stops earlier never calls this. */
export function l5ProjectAfterSharedTypes(
  projectJson: unknown,
  entities: readonly unknown[],
): { projectJson: Record<string, unknown>; changed: boolean } {
  return mergeSharedTypes(projectJson, entities);
}

async function persistL5(
  moduleName: string,
  userLanguage: string,
  entities: readonly unknown[],
): Promise<{ paths: string[]; issues: string[] }> {
  const projectId = mls.actualProject || 0;
  const dependencies = typeof mls.l5?.getProjectDependencies === 'function'
    ? mls.l5.getProjectDependencies(projectId, false)
    : [];
  const paths: string[] = [];
  const issues: string[] = [];
  const existing = (await readL5Config()) || {};
  let config = ensureConfigListsModule(existing, moduleName, userLanguage, projectId);
  config = { ...config, workspaceDependencies: buildWorkspaceDependencies(dependencies) };
  const typeById = await collectProjectTypes(projectId, dependencies);
  const projectsBlock = buildProjectsBlock(config.projects, projectId, dependencies, typeById);
  config.projects = projectsBlock.projects;
  issues.push(...projectsBlock.issues);
  if (!config.defaultProjectId) config.defaultProjectId = String(projectId);
  const withBlocks = applyPlatformBlockDefaults(config);
  issues.push(...withBlocks.issues);
  paths.push(await writeL5Config(withBlocks.config));
  issues.push(...collectPublishableConfigIssues(withBlocks.config, moduleName, dependencies));

  const projectJson = await readL5Project();
  if (!projectJson) {
    issues.push(...collectProjectJsonIssues(projectJson, moduleName));
  } else {
    const withAppEnv = ensureProjectAppEnv(projectJson);
    const withType = ensureProjectType(withAppEnv.projectJson, 'client');
    const withModule = ensureProjectModule(withType.projectJson, moduleName);
    const withShared = l5ProjectAfterSharedTypes(withModule.projectJson, entities);
    if (withAppEnv.changed || withType.changed || withModule.changed || withShared.changed) {
      paths.push(await writeL5Project(withShared.projectJson));
    }
    issues.push(...collectProjectJsonIssues(withShared.projectJson, moduleName));
  }
  return { paths, issues };
}

async function collectProjectTypes(projectId: number, dependencies: readonly number[]): Promise<Record<string, string>> {
  const typeById: Record<string, string> = {};
  for (const id of [...new Set([projectId, ...dependencies])]) {
    if (!Number.isFinite(id) || id <= 0) continue;
    try {
      const type = readProjectTypeFromProjectJson(await readL5Project(id));
      if (type) typeById[String(id)] = type;
    } catch {
      // Another project's project.json may be missing; the lib fallback remains.
    }
  }
  return typeById;
}

async function persistRunSummary(
  context: mls.msg.ExecutionContext,
  moduleName: string,
  verdict: 'completed' | 'failed' | 'degraded',
  reason: string,
  report: Ns5FinalizeReport | null,
  publishIssues: string[],
): Promise<void> {
  try {
    const pipeline = await readPipeline(moduleName);
    const nn = nextNs5RunNn(listPipelineJsonShortNames(moduleName));
    const cost = sumInteractionCost(context);
    const stepCounts: Record<string, string> = {};
    if (pipeline?.steps) {
      for (const [id, step] of Object.entries(pipeline.steps)) {
        if (step && typeof step === 'object' && 'status' in step) stepCounts[id] = String(step.status);
      }
    }
    const flags = pipeline?.invocation;
    const command = [
      flags?.fast ? '/fast' : '',
      flags?.rebuildAll ? '/rebuild all' : '',
      pipeline?.sourcePrompt || '',
    ].filter(Boolean).join(' ').trim();
    const degradations = publishIssues.map(item => ({
      at: new Date().toISOString(),
      kind: 'publish-checklist',
      reason: item,
    }));
    await writeJson(pipelineJsonFile(moduleName, `run${nn}_newsolution5`), {
      savedAt: new Date().toISOString(),
      moduleName,
      agent: 'agentNewSolution5',
      command,
      ...(pipeline?.resumedFrom?.length ? { resumedFrom: pipeline.resumedFrom } : {}),
      startedAt: pipeline?.updatedAt || null,
      finishedAt: new Date().toISOString(),
      verdict,
      reason,
      cost: { total: roundCost(cost.total), byStep: cost.byStep },
      counts: { steps: stepCounts, oracle: report?.counts || null, compile: compileCounts(pipeline) },
      checks: report?.checks || [],
      handoff: 'never',
      degradations,
    });
  } catch { /* the run summary must never fail finalize80 */ }
}

/** p4_20: per writing step, the Studio compile status and how many `.defs.ts` it compiled. */
function compileCounts(pipeline: Ns5PipelineState | null): Record<string, { status: string; files: number }> {
  const counts: Record<string, { status: string; files: number }> = {};
  for (const stepId of NS5_DEFS_WRITING_STEPS) {
    const compile = pipeline?.steps[stepId]?.compile;
    counts[stepId] = compile ? { status: compile.status, files: compile.files } : { status: 'none', files: 0 };
  }
  return counts;
}

function sumInteractionCost(context: mls.msg.ExecutionContext): { total: number; byStep: Record<string, number> } {
  const byStep: Record<string, number> = {};
  let total = 0;
  const walk = (steps: mls.msg.AIPayload[] | undefined) => {
    if (!steps) return;
    for (const item of steps) {
      if (item.type === 'agent') {
        const cost = interactionCost(item);
        const owner = ownerStepId(item.planning?.planId || '') || item.planning?.planId || '';
        if (cost && owner) {
          total += cost;
          byStep[owner] = roundCost((byStep[owner] || 0) + cost);
        }
      }
      if (item.nextSteps?.length) walk(item.nextSteps);
    }
  };
  walk(context.task?.iaCompressed?.nextSteps);
  return { total: roundCost(total), byStep };
}

function interactionCost(step: mls.msg.AIAgentStep): number {
  const cost = step.interaction && typeof (step.interaction as { cost?: unknown }).cost === 'number'
    ? (step.interaction as { cost: number }).cost
    : 0;
  return Number.isFinite(cost) ? cost : 0;
}

function roundCost(value: number): number {
  return Math.round(value * 10000) / 10000;
}

async function requirePipeline(moduleName: string): Promise<Ns5PipelineState> {
  const pipeline = await readPipeline(moduleName);
  if (!pipeline) throw new Error(`pipeline.json is missing for ${moduleName}.`);
  return pipeline;
}

async function writeStepState(
  pipeline: Ns5PipelineState,
  next: Ns5PipelineState['steps']['finalize80'] & { status: 'running' | 'approved' | 'failed'; updatedAt: string },
): Promise<Ns5PipelineState> {
  const updated = markNs5Step(pipeline, 'finalize80', next);
  await writePipeline(updated);
  return updated;
}

async function recordFailure(moduleName: string, error: string, reportPath: string): Promise<void> {
  if (!moduleName) return;
  try {
    const pipeline = await readPipeline(moduleName);
    if (!pipeline) return;
    await writePipeline(markNs5Step(pipeline, 'finalize80', {
      status: 'failed',
      updatedAt: new Date().toISOString(),
      error,
      ...(reportPath ? { artifactPaths: [reportPath] } : {}),
    }));
  } catch { /* task trace remains the fallback */ }
}

function resolveArgs(context: mls.msg.ExecutionContext, value: unknown): FinalizeArgs {
  const root = parseRecord(value);
  return {
    planId: text(root.planId) || 'finalize80',
    moduleName: text(root.moduleName) || memoryString(context, 'moduleName'),
  };
}

function doneAnchor(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  moduleName: string,
  artifactPaths: string[],
  report: Ns5FinalizeReport,
): mls.msg.AgentIntentAddStep {
  return addStep(context, parentStep, {
    type: 'result',
    stepId: 0,
    interaction: null,
    stepTitle: 'Finalize done',
    status: 'completed',
    nextSteps: [],
    // l4_p4_439 s2: the report file goes with `pipeline/`, so its warnings stay in the task.
    result: JSON.stringify({
      moduleName,
      artifactPaths,
      completedStep: 'finalize80',
      nextStep: 'complete',
      warnings: report.warnings.map(({ code, message }) => ({ code, message })),
    }),
    planning: { planId: 'finalize80-done', dependsOn: [], executionMode: 'manual_later', executionHost: 'client' },
  } as mls.msg.AIResultStep);
}

function addStep(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIPayload,
): mls.msg.AgentIntentAddStep {
  return {
    type: 'add-step',
    messageId: context.message.orderAt,
    threadId: context.message.threadId,
    taskId: context.task?.PK || '',
    parentStepId: parentStep.stepId,
    step,
  };
}

function findMutableParent(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
): mls.msg.AIAgentStep {
  const all = getAllSteps(context.task?.iaCompressed?.nextSteps);
  const current = all.find(item => item.stepId === parentStep.stepId);
  if (isOpenAgent(current)) return current;
  const owner = all.find(candidate => isOpenAgent(candidate)
    && (candidate.nextSteps?.some(child => child.stepId === parentStep.stepId)
      || candidate.interaction?.payload?.some(child => child.stepId === parentStep.stepId)));
  if (isOpenAgent(owner)) return owner;
  const root = context.task?.iaCompressed?.nextSteps?.[0];
  return root?.type === 'agent' ? root : parentStep;
}

function isOpenAgent(step: mls.msg.AIPayload | undefined): step is mls.msg.AIAgentStep {
  return step?.type === 'agent' && step.status !== 'completed' && step.status !== 'failed';
}

function parseRecord(value: unknown): Record<string, unknown> {
  const parsed = parseMaybeJson(value);
  return isRecord(parsed) ? parsed : {};
}

function parseMaybeJson(value: unknown): unknown {
  if (typeof value !== 'string') return value;
  const clean = value.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  try { return JSON.parse(clean); } catch { return value; }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function memoryString(context: mls.msg.ExecutionContext, key: string): string {
  const value = context.task?.iaCompressed?.longMemory?.[key];
  return typeof value === 'string' ? value.trim() : '';
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

NS5_STEP_HOOKS.finalize80 = {
  beforePromptStep: beforeNs5FinalizePromptStep,
  afterPromptStep: afterNs5FinalizePromptStep,
};
