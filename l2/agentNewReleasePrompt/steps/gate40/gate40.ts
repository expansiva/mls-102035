/// <mls fileReference="_102035_/l2/agentNewReleasePrompt/steps/gate40/gate40.ts" enhancement="_blank" />

import { NRP_AGENT_NAME, NRP_CANDIDATE_REL, parseNrpInvocation } from '/_102035_/l2/agentNewReleasePrompt/helpers/invocation.js';
import { loadNrpArtifacts } from '/_102035_/l2/agentNewReleasePrompt/helpers/artifacts.js';
import type { NrpModuleArtifacts } from '/_102035_/l2/agentNewReleasePrompt/helpers/compactIndex.js';
import {
  buildNrpRepairHumanPrompt,
  nrpAnnotateRepairRefusal,
  buildNrpRepairTool,
  checkNrpGates,
  classifyNrpGateIssues,
  nrpGateAction,
  nrpIndexOnlyRepairMessage,
  nrpIntegrationFit,
  nrpIssueKey,
  nrpIssueLines,
  nrpIssueOwner,
  nrpKindCatalog,
  nrpRepairPromptFiles,
  nrpRepairRoundCounts,
  nrpStopSummary,
  type NrpRepairRound,
  NRP_REPAIR_SYSTEM_PROMPT,
  overlayNrpEdits,
  type NrpAppliedEdit,
  type NrpGateIssue,
  type NrpRepairFile,
} from '/_102035_/l2/agentNewReleasePrompt/helpers/releaseGate.js';
import { applyNrpMechanical } from '/_102035_/l2/agentNewReleasePrompt/helpers/mechanical.js';
import { nrpRepairReferenceLines } from '/_102035_/l2/agentNewReleasePrompt/helpers/repairReferences.js';
import { nrpNewObjectBlock } from '/_102035_/l2/agentNewReleasePrompt/helpers/newObjectShapes.js';
import {
  nrpIntegrationMapsGateContext,
  nrpIntegrationMapsSection,
  readNrpIntegrationMaps,
  type NrpIntegrationMapsRead,
} from '/_102035_/l2/agentNewReleasePrompt/helpers/integrationMaps.js';
import {
  canonicalIntegrationFitFileForProject,
  integrationFitFile,
  pipelineJsonFileForProject,
  setModuleRoot,
  writeJson,
} from '/_102035_/l2/solution/fs.js';
import { runIntegrationFit } from '/_102035_/l2/solution/integrationFitRun.js';
import { readNs5SiblingSystems, readNs5Siblings } from '/_102035_/l2/solution/ns5Siblings.js';
import type { Ns5AccessGrant, Ns5IntegrationExternalSystem } from '/_102035_/l2/solution/types.js';
import { ns5OntologyEdges, ns5OntologyEntityViews } from '/_102035_/l2/solution/ontologyView.js';
import {
  NS5_ACCESS_STAT_SYSTEM_PROMPT,
  buildNs5AccessStatHumanPrompt,
  buildNs5AccessStatTool,
  parseNs5AccessStatPayload,
} from '/_102035_/l2/solution/gates/accessStat/judge.js';
import { runNs5AccessStat } from '/_102035_/l2/solution/gates/accessStat/run.js';
import { createNs4FlexibleWorkerTool, unwrapNs4FlexibleWorkerPayload } from '/_102035_/l2/solution/helpers/ns4WorkerTools.js';
import { unwrapNrpResult } from '/_102035_/l2/agentNewReleasePrompt/helpers/unwrapResult.js';
import {
  NrpEditRefusal,
  normalizeNrpEdit,
  nrpFileScope,
  nrpIndexFileGaps,
  nrpShapeReference,
  NRP_JOURNEY_SHAPE,
  NRP_ONTOLOGY_SHAPE,
} from '/_102035_/l2/agentNewReleasePrompt/steps/edit30/edit30.js';
import {
  NRP_ARTIFACT_KINDS,
  type NrpArtifactKind,
  type NrpTriage,
  normalizeNrpTriage,
  recordNrpTriageRefusal,
} from '/_102035_/l2/agentNewReleasePrompt/steps/triage20/triage20.js';
import { fieldsOnlyFix } from '/_102035_/l2/agentNewReleasePrompt/helpers/accessCoherence.js';
import { createWrite50Step } from '/_102035_/l2/agentNewReleasePrompt/steps/write50/write50.js';
import { recordNrpAnswer } from '/_102035_/l2/agentNewReleasePrompt/helpers/answerLog.js';

/** One statistic item the judge proposed and the code refused, with the reason. */
export interface NrpStatDiscard {
  code: string;
  actorRef: string;
  entityRef: string;
  stepRef: string;
  reason: string;
}

/**
 * The statistics judge (l4_p4_271) runs inside gate40, once, after the gate passes and before write50.
 * `ask` is the step that calls the model; `done` carries the outcome to the write. Absent when the judge did not run.
 * `added` are grantIds; `grants` is the access grant list with them, present only when something was added.
 */
export interface NrpStatState {
  phase: 'ask' | 'done';
  added: string[];
  discarded: NrpStatDiscard[];
  grants?: Ns5AccessGrant[];
  error?: string;
}

export interface NrpGateCursor {
  moduleName: string;
  request: string;
  triage: NrpTriage;
  applied: NrpAppliedEdit[];
  repaired: NrpRepairRound[];
  modelCalls: number;
  stat?: NrpStatState;
}

/** The artifact kinds whose edit can change what an actor sees of an entity. */
const NRP_STAT_KINDS: readonly NrpArtifactKind[] = ['journeys', 'ontology', 'access'];

export function createGate40Step(cursor: NrpGateCursor): mls.msg.AIAgentStep {
  return {
    type: 'agent',
    stepId: 0,
    interaction: null,
    nextSteps: [],
    status: 'waiting_human_input',
    agentName: NRP_AGENT_NAME,
    stepTitle: cursor.stat?.phase === 'ask'
      ? 'Judge statistics'
      : cursor.repaired.length ? `Repair ${cursor.repaired[cursor.repaired.length - 1].kind}` : 'Verify the edit',
    prompt: JSON.stringify({ moduleName: cursor.moduleName, request: cursor.request, nrpGate: cursor }),
    rags: [],
    planning: { planId: 'gate40', dependsOn: ['edit30-done'], executionMode: 'sequential', executionHost: 'client' },
  };
}

export async function beforeNrpGateStep(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
): Promise<mls.msg.AgentIntent[]> {
  const base = {
    messageId: context.message.orderAt, threadId: context.message.threadId,
    taskId: context.task?.PK || '', parentStepId: parentStep.stepId,
  };
  try {
    const project = mls.actualProject || 0;
    const cursor = readCursor(String(step.prompt || ''), project);
    setModuleRoot(cursor.moduleName, `${cursor.moduleName}/${NRP_CANDIDATE_REL}`);
    const baseArtifacts = await loadNrpArtifacts(cursor.moduleName);
    const merged = overlayNrpEdits(baseArtifacts, cursor.applied);
    if (cursor.stat?.phase === 'ask') {
      const tool = buildNs5AccessStatTool(createNs4FlexibleWorkerTool);
      return [{
        type: 'prompt_ready',
        args: String(step.prompt || ''),
        messageId: context.message.orderAt,
        threadId: context.message.threadId,
        taskId: context.task?.PK || '',
        hookSequential,
        parentStepId: parentStep.stepId,
        systemPrompt: NS5_ACCESS_STAT_SYSTEM_PROMPT,
        humanPrompt: buildNs5AccessStatHumanPrompt({
          userLanguage: merged.module.userLanguage,
          actors: merged.access.actors || [],
          grants: merged.access.grants || [],
          journeys: merged.journeys,
          entities: ns5OntologyEntityViews(merged.entities),
        }),
        tools: [tool],
        toolChoice: { type: 'function', function: { name: tool.function.name } },
      }];
    }
    const siblingSystems = await readGateSiblingSystems(cursor.moduleName);
    const maps = await readGateIntegrationMaps(cursor, baseArtifacts, merged);
    const issues = gateIssues(baseArtifacts, merged, siblingSystems, maps);
    const decision = nrpGateAction(issues, cursor.triage.artifacts, cursor.repaired);
    if (decision.action === 'write') {
      if (!cursor.stat && cursor.triage.artifacts.some(kind => NRP_STAT_KINDS.includes(kind))) {
        const asking: NrpGateCursor = { ...cursor, stat: { phase: 'ask', added: [], discarded: [] } };
        return [
          { type: 'add-step', ...base, step: createGate40Step(asking) },
          done(base, step, hookSequential, 'gate40 scheduled the statistics judge.'),
        ];
      }
      const fix = fieldsOnlyFix(baseArtifacts, merged, baseArtifacts.module.userLanguage);
      const fixed = fix.notes.length > 0;
      const fixedArtifacts = fixed ? { ...merged, access: fix.access } : merged;
      const statGrants = statAddedGrants(cursor.stat);
      const artifacts = statGrants.length
        ? { ...fixedArtifacts, access: { ...fixedArtifacts.access, grants: [...(fixedArtifacts.access.grants || []), ...statGrants] } }
        : fixedArtifacts;
      const changed = fixed || statGrants.length > 0;
      const integrationFit = await candidateIntegrationFit(cursor.moduleName, project, artifacts);
      return [
        {
          type: 'add-step', ...base, step: createWrite50Step({
            moduleName: cursor.moduleName,
            project,
            request: cursor.request,
            triage: cursor.triage,
            artifacts,
            applied: cursor.applied,
            notes: [...fix.notes, ...statNotes(cursor.stat)],
            issues: changed ? gateIssues(baseArtifacts, artifacts, siblingSystems, maps) : issues,
            allowWrite: true,
            modelCalls: cursor.modelCalls,
            repairRounds: cursor.repaired,
            ...(integrationFit ? { integrationFit } : {}),
          }),
        },
        done(base, step, hookSequential, `gate40 passed. write50 will record the version. Rounds: ${roundNote(cursor.repaired)}.`),
      ];
    }
    if (decision.action === 'stop' || !decision.kind) {
      const reason = decision.reason
        ? `${decision.reason} Nothing was written.`
        : 'Verification failed. Nothing was written.';
      return [
        {
          type: 'add-step', ...base, step: {
            type: 'result', stepId: 0, status: 'completed', interaction: null, nextSteps: [],
            stepTitle: 'Verification failed',
            result: JSON.stringify({
              written: false,
              reason,
              summary: nrpStopSummary(reason, issues, baseArtifacts.journeyIndex.journeys.map(item => item.journeyId), baseArtifacts.module.userLanguage),
              issues,
              repairRounds: nrpRepairRoundCounts(cursor.repaired),
            }),
            planning: { planId: 'gate40-done', dependsOn: [], executionMode: 'manual_later', executionHost: 'client' },
          } as mls.msg.AIResultStep,
        },
        done(base, step, hookSequential, `${reason} Rounds: ${roundNote(cursor.repaired)}.`),
      ];
    }
    const tool = buildNrpRepairTool();
    return [{
      type: 'prompt_ready',
      args: String(step.prompt || ''),
      messageId: context.message.orderAt,
      threadId: context.message.threadId,
      taskId: context.task?.PK || '',
      hookSequential,
      parentStepId: parentStep.stepId,
      systemPrompt: NRP_REPAIR_SYSTEM_PROMPT,
      humanPrompt: repairHumanPrompt(cursor, baseArtifacts, siblingSystems, maps),
      tools: [tool],
      toolChoice: { type: 'function', function: { name: tool.function.name } },
    }];
  } catch (error) {
    console.error('[agentNewReleasePrompt] gate40 failed', error);
    return [fail(context, parentStep, step, hookSequential, error)];
  }
}

export async function afterNrpGateStep(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
): Promise<mls.msg.AgentIntent[]> {
  if (!step.interaction?.payload?.[0]) return [];
  const base = {
    messageId: context.message.orderAt, threadId: context.message.threadId,
    taskId: context.task?.PK || '', parentStepId: parentStep.stepId,
  };
  try {
    const project = mls.actualProject || 0;
    const cursor = readCursor(String(step.prompt || ''), project);
    setModuleRoot(cursor.moduleName, `${cursor.moduleName}/${NRP_CANDIDATE_REL}`);
    const baseArtifacts = await loadNrpArtifacts(cursor.moduleName);
    const merged = overlayNrpEdits(baseArtifacts, cursor.applied);
    if (cursor.stat?.phase === 'ask') {
      const settled: NrpGateCursor = {
        ...cursor,
        modelCalls: cursor.modelCalls + 1,
        stat: settleStatistics(cursor, merged, step.interaction.payload[0]),
      };
      return [
        { type: 'add-step', ...base, step: createGate40Step(settled) },
        done(base, step, hookSequential, `gate40 statistics judge added ${settled.stat?.added.length ?? 0} grant(s).`),
      ];
    }
    const siblingSystems = await readGateSiblingSystems(cursor.moduleName);
    const maps = await readGateIntegrationMaps(cursor, baseArtifacts, merged);
    const issues = gateIssues(baseArtifacts, merged, siblingSystems, maps);
    const decision = nrpGateAction(issues, cursor.triage.artifacts, cursor.repaired);
    if (decision.action !== 'repair' || !decision.kind) return [];
    const marks = applyNrpMechanical(baseArtifacts, cursor.triage.mechanical).textMarks;
    const scope = repairScope(merged, decision.kind, cursor.triage, marks, issues);
    const payload = unwrapNrpResult(unwrapNs4FlexibleWorkerPayload(step.interaction.payload[0]), 'repair');
    const artifact = acceptNrpRepair(decision.kind, issues, scope, payload, nrpKindCatalog(merged, decision.kind));
    const spentBefore = cursor.repaired.filter(round => round.kind === decision.kind).length;
    await recordNrpAnswer({ project, moduleName: cursor.moduleName, context, step, kind: 'repair', attempt: spentBefore + 1 });
    const next: NrpGateCursor = {
      ...cursor,
      applied: [...cursor.applied, { mode: 'model', kind: decision.kind, artifact }],
      repaired: [...cursor.repaired, roundOf(decision.kind, issues)],
      modelCalls: cursor.modelCalls + 1,
    };
    const spent = next.repaired.filter(round => round.kind === decision.kind).length;
    return [
      { type: 'add-step', ...base, step: createGate40Step(next) },
      done(base, step, hookSequential, `gate40 repair round ${spent} of ${decision.kind}.`),
    ];
  } catch (error) {
    console.error('[agentNewReleasePrompt] gate40 repair rejected', error);
    const cited = await citeRepairRefusal(step, error);
    return [fail(context, parentStep, step, hookSequential, cited)];
  }
}

/**
 * l4_p4_284: the integration fit of the final candidate, run once when the gate passes. It only reports (warnings and
 * `integrationFit.json`) and never fails the round: a fit that cannot be run is logged and the write goes on without it.
 * The module as producer is recomputed here too (`asProducer`); another module's L4 is never written.
 * `previous` is read from the edited version first, then from the module itself.
 */
async function candidateIntegrationFit(moduleName: string, project: number, artifacts: NrpModuleArtifacts) {
  try {
    const run = await runIntegrationFit({
      moduleName,
      module: { integration: artifacts.integration, entities: artifacts.entities },
      siblings: await readNs5Siblings(moduleName),
      previousFiles: [integrationFitFile(moduleName), canonicalIntegrationFitFileForProject(project, moduleName)],
    });
    return run ? nrpIntegrationFit(run) : undefined;
  } catch (error) {
    console.error('[agentNewReleasePrompt] gate40 could not run the integration fit', error);
    return undefined;
  }
}

/** The judge never fails the round: an unusable answer or a throw is recorded in `error` and nothing is added. */
function settleStatistics(cursor: NrpGateCursor, merged: NrpModuleArtifacts, raw: unknown): NrpStatState {
  const payload = unwrapNs4FlexibleWorkerPayload(raw);
  const items = payload && typeof payload === 'object' && !Array.isArray(payload)
    ? (payload as { items?: unknown }).items
    : undefined;
  if (!Array.isArray(items)) {
    const text = payload && typeof payload === 'object' ? (payload as { result?: unknown }).result : undefined;
    const reason = typeof text === 'string' && text.trim() ? text.trim() : 'The statistics judge returned no usable payload.';
    console.error(`[agentNewReleasePrompt] gate40 statistics judge gave no usable payload: ${reason}`);
    return { phase: 'done', added: [], discarded: [], error: reason };
  }
  try {
    const result = runNs5AccessStat({
      items: parseNs5AccessStatPayload(payload),
      actors: merged.access.actors || [],
      entities: ns5OntologyEntityViews(merged.entities),
      relationships: ns5OntologyEdges(merged.ontologyIndex),
      journeys: merged.journeys,
      grants: merged.access.grants || [],
      moduleName: cursor.moduleName,
    });
    const added = result.added.map(grant => grant.grantId);
    return {
      phase: 'done',
      added,
      discarded: result.discarded.map(entry => ({
        code: entry.code,
        actorRef: entry.item.actorRef,
        entityRef: entry.item.entityRef,
        stepRef: entry.item.stepRef,
        reason: entry.reason,
      })),
      ...(added.length ? { grants: [...result.grants] } : {}),
    };
  } catch (error) {
    console.error('[agentNewReleasePrompt] gate40 statistics judge failed', error);
    return { phase: 'done', added: [], discarded: [], error: error instanceof Error ? error.message : String(error) };
  }
}

/** The grants the judge added, in the order it added them. */
function statAddedGrants(stat: NrpStatState | undefined): Ns5AccessGrant[] {
  if (!stat?.added.length || !stat.grants) return [];
  const added = new Set(stat.added);
  return stat.grants.filter(grant => added.has(grant.grantId));
}

function statNotes(stat: NrpStatState | undefined): string[] {
  if (!stat) return [];
  return [
    ...statAddedGrants(stat).map(grant => `statistics judge added grant ${grant.grantId}: ${grant.title}`),
    ...stat.discarded.map(item =>
      `statistics judge discarded ${item.actorRef} ${item.entityRef} (${item.stepRef}) ${item.code}: ${item.reason}`),
    ...(stat.error ? [`statistics judge added nothing: ${stat.error}`] : []),
  ];
}

async function citeRepairRefusal(step: mls.msg.AIAgentStep, error: unknown): Promise<unknown> {
  if (!(error instanceof NrpEditRefusal)) return error;
  try {
    const project = mls.actualProject || 0;
    const cursor = readCursor(String(step.prompt || ''), project);
    const info = pipelineJsonFileForProject(project, cursor.moduleName, 'newReleasePrompt-refused');
    const baseArtifacts = await loadNrpArtifacts(cursor.moduleName);
    const siblingSystems = await readGateSiblingSystems(cursor.moduleName);
    const maps = await readGateIntegrationMaps(cursor, baseArtifacts, overlayNrpEdits(baseArtifacts, cursor.applied));
    const citation = await recordNrpTriageRefusal(info, error.message, error.raw, writeJson, repairHumanPrompt(cursor, baseArtifacts, siblingSystems, maps));
    return new NrpEditRefusal(`${error.message} See ${citation}.`, error.raw);
  } catch (writeError) {
    console.error('[agentNewReleasePrompt] gate40 could not record the refused response', writeError);
    const writeMessage = writeError instanceof Error ? writeError.message : String(writeError);
    return new NrpEditRefusal(`${error.message} The refused response was not recorded: ${writeMessage}.`, error.raw);
  }
}

export function repairHumanPrompt(
  cursor: NrpGateCursor,
  baseArtifacts: NrpModuleArtifacts,
  siblingSystems: readonly Ns5IntegrationExternalSystem[],
  maps?: NrpIntegrationMapsRead,
): string {
  const merged = overlayNrpEdits(baseArtifacts, cursor.applied);
  const issues = gateIssues(baseArtifacts, merged, siblingSystems, maps);
  const decision = nrpGateAction(issues, cursor.triage.artifacts, cursor.repaired);
  if (!decision.kind) return '';
  const marks = applyNrpMechanical(baseArtifacts, cursor.triage.mechanical).textMarks;
  const scope = repairScope(merged, decision.kind, cursor.triage, marks, issues);
  const reference = scope.creates.length ? nrpShapeReference(merged, decision.kind) : null;
  const shape = reference
    ? { rule: decision.kind === 'journeys' ? NRP_JOURNEY_SHAPE : NRP_ONTOLOGY_SHAPE, file: reference }
    : null;
  return buildNrpRepairHumanPrompt(
    cursor.request,
    decision.kind,
    issues,
    nrpKindCatalog(merged, decision.kind),
    nrpAllowed(scope),
    shape,
    earlierLines(cursor.repaired, decision.kind),
    nrpRepairReferenceLines(merged, issues, decision.kind, cursor.triage.newIds ?? []),
    decision.kind === 'integration' ? nrpIntegrationMapsSection(merged, cursor.request, maps) : '',
    nrpNewObjectBlock(decision.kind, cursor.triage.newIds, baseArtifacts.journeys.map(journey => journey.journeyId)),
    merged.module.userLanguage,
  );
}

function repairScope(
  artifacts: NrpModuleArtifacts,
  kind: NrpArtifactKind,
  triage: NrpTriage,
  marks: ReturnType<typeof applyNrpMechanical>['textMarks'],
  issues: readonly NrpGateIssue[],
) {
  const scope = nrpFileScope(artifacts, kind, triage, marks);
  const extras = nrpRepairPromptFiles(kind, issues, nrpKindCatalog(artifacts, kind));
  const files = scope.files.slice();
  const present = scope.present.slice();
  for (const extra of extras) {
    if (files.some(file => file.id === extra.id)) continue;
    files.push(extra);
    present.push(extra.id);
  }
  return { ...scope, files, present };
}

function acceptNrpRepair(
  kind: NrpArtifactKind,
  issues: readonly NrpGateIssue[],
  scope: { present: string[]; creates: string[]; files: NrpRepairFile[] },
  payload: unknown,
  catalog: readonly NrpRepairFile[],
): { files: NrpRepairFile[] } {
  try {
    const artifact = normalizeNrpEdit(kind, payload, scope, { wholeFile: true });
    const indexOnly = nrpIndexOnlyRepairMessage(kind, issues, artifact.files);
    if (indexOnly) throw new NrpEditRefusal(indexOnly, payload);
    const gaps = nrpIndexFileGaps(kind, scope, artifact.files);
    if (gaps.messages.length) throw new NrpEditRefusal(gaps.messages.join('\n'), payload);
    return artifact;
  } catch (error) {
    if (!(error instanceof NrpEditRefusal)) throw error;
    const message = nrpAnnotateRepairRefusal(kind, issues, catalog, error.message);
    if (message === error.message) throw error;
    throw new NrpEditRefusal(message, error.raw);
  }
}

function nrpAllowed(scope: { present: string[]; creates: string[] }): string[] {
  const ids = [...scope.present];
  for (const id of scope.creates) if (!ids.includes(id)) ids.push(id);
  return ids;
}

function roundOf(kind: NrpArtifactKind, issues: readonly NrpGateIssue[]): NrpRepairRound {
  const owned = issues.filter(issue => !issue.baseline && nrpIssueOwner(issue) === kind);
  return {
    kind,
    keys: owned.map(nrpIssueKey),
    lines: nrpIssueLines(issues, kind),
  };
}

function earlierLines(rounds: readonly NrpRepairRound[], kind: NrpArtifactKind): string[] {
  const prior = rounds.filter(round => round.kind === kind);
  return prior.length ? prior[prior.length - 1].lines : [];
}

function roundNote(rounds: readonly NrpRepairRound[]): string {
  const counts = nrpRepairRoundCounts(rounds);
  const text = Object.entries(counts).map(([kind, count]) => `${kind}=${count}`).join(', ');
  return text || 'none';
}

async function readGateSiblingSystems(moduleName: string): Promise<Ns5IntegrationExternalSystem[]> {
  const read = await readNs5SiblingSystems(await readNs5Siblings(moduleName));
  const first = read.errors[0];
  if (first) throw new Error(`${first.path}: ${first.message}`);
  return read.groups.flatMap(group => group.systems);
}

/**
 * l4_p4_284 s6: the siblings of the `maps` check, read in the hook and only when the triage edits the integration file.
 * Absent for any other New Release: the gate then checks the form of `maps` as before. The siblings come from the one
 * read, so the gate and the prompt of a round see the same L4.
 */
async function readGateIntegrationMaps(
  cursor: NrpGateCursor,
  base: NrpModuleArtifacts,
  merged: NrpModuleArtifacts,
): Promise<NrpIntegrationMapsRead | undefined> {
  if (!cursor.triage.artifacts.includes('integration')) return undefined;
  return readNrpIntegrationMaps(cursor.moduleName, cursor.request, [base, merged]);
}

function gateIssues(
  base: NrpModuleArtifacts,
  merged: NrpModuleArtifacts,
  siblingSystems: readonly Ns5IntegrationExternalSystem[],
  maps?: NrpIntegrationMapsRead,
): NrpGateIssue[] {
  const kinds = NRP_ARTIFACT_KINDS;
  return classifyNrpGateIssues(
    checkNrpGates(base, kinds, siblingSystems, undefined, nrpIntegrationMapsGateContext(base, maps)),
    checkNrpGates(merged, kinds, siblingSystems, undefined, nrpIntegrationMapsGateContext(merged, maps)),
  );
}

function readCursor(prompt: string, project: number): NrpGateCursor {
  const invocation = parseNrpInvocation(strip(prompt), project);
  let raw: unknown;
  try { raw = JSON.parse(prompt); }
  catch (error) {
    console.error('[agentNewReleasePrompt] gate prompt is not JSON', error);
    throw new Error('Gate step prompt must be JSON.');
  }
  const root = record(raw, 'Gate step prompt');
  const body = record(root.nrpGate, 'Gate cursor');
  const repaired = roundsOf(body.repaired);
  const modelCalls = body.modelCalls;
  if (typeof modelCalls !== 'number' || modelCalls < 0) throw new Error('Gate modelCalls must be a number.');
  return {
    moduleName: invocation.moduleName,
    request: invocation.request,
    triage: normalizeNrpTriage(body.triage),
    applied: appliedOf(body.applied),
    repaired,
    modelCalls,
    ...(body.stat === undefined ? {} : { stat: statOf(body.stat) }),
  };
}

function statOf(value: unknown): NrpStatState {
  const root = record(value, 'Gate stat');
  const phase = root.phase;
  if (phase !== 'ask' && phase !== 'done') throw new Error('Gate stat phase must be ask or done.');
  const discarded = root.discarded;
  if (!Array.isArray(discarded)) throw new Error('Gate stat discarded must be an array.');
  const grants = root.grants;
  if (grants !== undefined && (!Array.isArray(grants) || grants.some(item => !item || typeof item !== 'object'))) {
    throw new Error('Gate stat grants must be a list of grants.');
  }
  const error = root.error;
  if (error !== undefined && typeof error !== 'string') throw new Error('Gate stat error must be a string.');
  return {
    phase,
    added: stringList(root.added, 'Gate stat added'),
    discarded: discarded.map(item => {
      const row = record(item, 'Gate stat discard');
      return {
        code: statText(row.code), actorRef: statText(row.actorRef), entityRef: statText(row.entityRef),
        stepRef: statText(row.stepRef), reason: statText(row.reason),
      };
    }),
    ...(grants === undefined ? {} : { grants: grants as Ns5AccessGrant[] }),
    ...(error === undefined ? {} : { error }),
  };
}

function statText(value: unknown): string {
  if (typeof value !== 'string') throw new Error('Gate stat discard fields must be strings.');
  return value;
}

function appliedOf(value: unknown): NrpAppliedEdit[] {
  if (!Array.isArray(value)) throw new Error('Gate applied must be an array.');
  return value.map(item => {
    const root = record(item, 'Applied edit');
    const mode = root.mode;
    if (mode !== 'apply' && mode !== 'model') throw new Error('Applied edit mode must be apply or model.');
    const kind = root.kind;
    if (kind !== null && (typeof kind !== 'string' || !NRP_ARTIFACT_KINDS.includes(kind as NrpArtifactKind))) {
      throw new Error('Applied edit kind must be an artifact kind or null.');
    }
    return { mode, kind: kind as NrpArtifactKind | null, artifact: root.artifact };
  });
}

function roundsOf(value: unknown): NrpRepairRound[] {
  if (!Array.isArray(value)) throw new Error('Gate repaired must be an array.');
  return value.map(item => {
    const root = record(item, 'Repair round');
    const kind = root.kind;
    if (typeof kind !== 'string' || !NRP_ARTIFACT_KINDS.includes(kind as NrpArtifactKind)) {
      throw new Error('Repair round has an unknown kind.');
    }
    return {
      kind: kind as NrpArtifactKind,
      keys: stringList(root.keys, 'Repair round keys'),
      lines: stringList(root.lines, 'Repair round lines'),
    };
  });
}

function stringList(value: unknown, label: string): string[] {
  if (!Array.isArray(value) || value.some(item => typeof item !== 'string')) {
    throw new Error(`${label} must be a list of strings.`);
  }
  return value as string[];
}

function strip(value: string): string {
  let raw: unknown;
  try { raw = JSON.parse(value); }
  catch (error) {
    console.error('[agentNewReleasePrompt] gate prompt is not JSON', error);
    return value;
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return value;
  const { nrpGate: _ignored, ...invocation } = raw as Record<string, unknown>;
  return JSON.stringify(invocation);
}

function done(
  base: { messageId: string; threadId: string; taskId: string; parentStepId: number },
  step: mls.msg.AIAgentStep,
  hookSequential: number,
  traceMsg: string,
): mls.msg.AgentIntentUpdateStatus {
  return {
    type: 'update-status', ...base, stepId: step.stepId, hookSequential,
    status: 'completed', cleaner: 'input_output', traceMsg,
  };
}

function fail(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
  error: unknown,
): mls.msg.AgentIntentUpdateStatus {
  return {
    type: 'update-status',
    messageId: context.message.orderAt, threadId: context.message.threadId,
    taskId: context.task?.PK || '', parentStepId: parentStep.stepId, stepId: step.stepId,
    hookSequential, status: 'failed', cleaner: 'input_output',
    traceMsg: error instanceof Error ? error.message : String(error),
  };
}

function record(value: unknown, label: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(`${label} must be an object.`);
  return value as Record<string, unknown>;
}

export type { NrpGateIssue };
