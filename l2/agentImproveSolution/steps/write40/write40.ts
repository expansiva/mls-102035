/// <mls fileReference="_102035_/l2/agentImproveSolution/steps/write40/write40.ts" enhancement="_blank" />

import { IMPROVE_AGENT_NAME, parseImproveInvocation } from '/_102035_/l2/agentImproveSolution/helpers/invocation.js';
import { doneAnchorStep, errorText, intentBase, isRecord, readAnchorResult } from '/_102035_/l2/agentImproveSolution/helpers/intents.js';
import { readImproveSuggestions } from '/_102035_/l2/agentImproveSolution/steps/moscow30/gate.js';
import {
  IMPROVE_RUN_SCHEMA_VERSION,
  deriveImproveRunId,
  improveRunObservations,
  type ImproveRunRecord,
} from '/_102035_/l2/agentImproveSolution/steps/write40/record.js';
import { readCurrentL4ReleaseId, withModuleWriter } from '/_102035_/l2/solution/candidate/moduleRevision.js';
import { isImproveAnalysisInputs, readImproveAnalysisInputs, sameImproveAnalysisInputs, type ImproveAnalysisInputs } from '/_102035_/l2/solution/improve/analysisInputs.js';
import {
  improveRunFiles,
  isImproveAnalysisRunIdentity,
  sameImproveAnalysisRunIdentity,
  type ImproveAnalysisRunIdentity,
} from '/_102035_/l2/solution/improve/analysisRun.js';
import { improveAutomaticEligibleIds } from '/_102035_/l2/solution/improve/model.js';
import { normalizeProposedChange } from '/_102035_/l2/solution/improve/request.js';
import { readImproveStore, writeImproveContribution } from '/_102035_/l2/solution/improve/store.js';
import { displayPath, fileExists, readJson, readSourceText, writeJson, writeSourceText, type Ns5FileInfo } from '/_102035_/l2/solution/fs.js';

export { improveRunFiles } from '/_102035_/l2/solution/improve/analysisRun.js';

export function createWrite40Step(prompt: string): mls.msg.AIAgentStep {
  return {
    type: 'agent',
    stepId: 0,
    interaction: null,
    nextSteps: [],
    status: 'waiting_human_input',
    agentName: IMPROVE_AGENT_NAME,
    stepTitle: 'Write the suggestions',
    prompt,
    rags: [],
    planning: { planId: 'write40', dependsOn: ['moscow30-done'], executionMode: 'sequential', executionHost: 'client' },
  };
}

function textList(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((line): line is string => typeof line === 'string') : [];
}

type RunConsolidation = { baseRevision: string; seenAt: string };

function assertRunReceipt(data: unknown, moduleName: string, runId: string): ImproveRunRecord & Record<string, unknown> {
  if (!isRecord(data)) throw new Error('write40 receipt is not a record.');
  if (data.schemaVersion !== IMPROVE_RUN_SCHEMA_VERSION) throw new Error('write40 receipt schema is not the current one.');
  if (data.moduleName !== moduleName || data.runId !== runId) throw new Error('write40 receipt is outside this run scope.');
  if (!readImproveSuggestions(data).ok) throw new Error('write40 receipt has no valid suggestion list.');
  return data as ImproveRunRecord & Record<string, unknown>;
}

function consolidationOf(data: Record<string, unknown>): RunConsolidation | undefined {
  if (!Object.prototype.hasOwnProperty.call(data, 'consolidation')) return undefined;
  const consolidation = data.consolidation;
  if (!isRecord(consolidation)
    || typeof consolidation.baseRevision !== 'string' || !consolidation.baseRevision.trim()
    || typeof consolidation.seenAt !== 'string' || !consolidation.seenAt.trim()) {
    throw new Error('write40 receipt consolidation is not valid.');
  }
  return { baseRevision: consolidation.baseRevision, seenAt: consolidation.seenAt };
}

/**
 * After the round is in the artifact, the request is the eligible Must lines of the current revision.
 * A non-empty file already written for this run stays as it is. No eligible line keeps 0 bytes.
 */
async function writeRequestFromArtifact(
  project: number,
  moduleName: string,
  request: Ns5FileInfo,
  currentBaseRevision: string,
): Promise<{ musts: number; staleBase: { count: number; bases: string[] } }> {
  const none = { count: 0, bases: [] as string[] };
  if (fileExists(request)) {
    const existing = await readSourceText(request);
    if (existing !== '') {
      return { musts: existing.split('\n').filter(line => line.startsWith('- ')).length, staleBase: none };
    }
  }
  const artifact = await readImproveStore(project, moduleName);
  const suggestions = new Map(artifact.suggestions.map(item => [item.id, item]));
  const lines: string[] = [];
  const bases: string[] = [];
  let leftOut = 0;
  for (const id of improveAutomaticEligibleIds(artifact)) {
    const suggestion = suggestions.get(id);
    if (!suggestion) throw new Error(`write40 eligible suggestion ${id} is not in the artifact.`);
    if (suggestion.baseRevision !== currentBaseRevision) {
      leftOut += 1;
      if (!bases.includes(suggestion.baseRevision)) bases.push(suggestion.baseRevision);
      continue;
    }
    const change = normalizeProposedChange(suggestion.proposedChange);
    if (!change) throw new Error(`write40 suggestion ${id} has an empty proposed change.`);
    lines.push(`- ${change}`);
  }
  const text = lines.length ? `${lines.join('\n')}\n` : '';
  await writeSourceText(request, text);
  if (await readSourceText(request) !== text) throw new Error('write40 request write could not be verified.');
  return { musts: lines.length, staleBase: { count: leftOut, bases } };
}

/** Save the run receipt, then merge its unmeasured observations through the common store. */
export async function beforeImproveWriteStep(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
): Promise<mls.msg.AgentIntent[]> {
  const base = intentBase(context, parentStep);
  try {
    const project = mls.actualProject || 0;
    const invocation = parseImproveInvocation(String(step.prompt || ''), project);
    const suggested = readAnchorResult(context, 'moscow30-done');
    const research = readAnchorResult(context, 'research20-done');
    if (!suggested || !research) throw new Error('write40 needs the moscow30-done and research20-done anchors and one is missing or unreadable.');
    const read = readImproveSuggestions(suggested);
    if (!read.ok) throw new Error(`The moscow30-done anchor does not hold a list of suggestions: ${read.message}`);
    const web = isRecord(research.web) ? research.web : {};
    const contextDone = readAnchorResult(context, 'context10-done');
    let capturedInputs: ImproveAnalysisInputs | undefined;
    if (contextDone && Object.prototype.hasOwnProperty.call(contextDone, 'analysisInputs')) {
      if (!isImproveAnalysisInputs(contextDone.analysisInputs)) {
        throw new Error('write40 context10 analysisInputs are not a valid proof.');
      }
      capturedInputs = contextDone.analysisInputs;
    }

    const reserved = invocation.analysisReservationId;
    const identityCandidate = {
      taskPk: context.task?.PK,
      messageId: context.task?.messageid_created,
      ...(reserved !== undefined ? { analysisReservationId: reserved } : {}),
    };
    const canonicalMessageId = context.message.threadId + '/' + context.message.orderAt;
    const runIdentity: ImproveAnalysisRunIdentity | undefined = capturedInputs
      && isImproveAnalysisRunIdentity(identityCandidate) && identityCandidate.messageId === canonicalMessageId
      ? identityCandidate : undefined;
    if (reserved !== undefined && (!capturedInputs || !runIdentity)) {
      throw new Error('write40 reserved run needs captured analysis inputs and a canonical run identity.');
    }

    const runId = deriveImproveRunId(context.task?.PK, context.message.orderAt);
    const record: ImproveRunRecord = {
      schemaVersion: IMPROVE_RUN_SCHEMA_VERSION,
      runId,
      moduleName: invocation.moduleName,
      direction: invocation.direction,
      userLanguage: typeof suggested.userLanguage === 'string' ? suggested.userLanguage : '',
      modelCalls: { research20: textList(research.calls), moscow30: textList(suggested.calls) },
      web: {
        requested: web.requested === true,
        usedReportedByModel: typeof web.usedReportedByModel === 'boolean' ? web.usedReportedByModel : null,
      },
      suggestions: read.suggestions,
    };
    const moduleName = invocation.moduleName;
    const files = improveRunFiles(project, moduleName, runId);
    const saved = await withModuleWriter(project, moduleName, async () => {
      if (!fileExists(files.json)) {
        const baseRevision = await readCurrentL4ReleaseId(project, moduleName);
        if (capturedInputs) {
          const reread = await readImproveAnalysisInputs(project, moduleName, invocation.direction);
          if (baseRevision !== capturedInputs.baseRevision || !sameImproveAnalysisInputs(reread, capturedInputs)) {
            throw new Error('Analysis inputs changed before consolidation.');
          }
        }
        const raw = {
          ...record,
          consolidation: { baseRevision, seenAt: context.message.orderAt },
          ...(capturedInputs ? { analysisInputs: capturedInputs } : {}),
          ...(runIdentity ? { runIdentity } : {}),
        };
        consolidationOf(raw);
        await writeJson(files.json, raw);
        if (JSON.stringify(await readJson(files.json)) !== JSON.stringify(raw)) {
          throw new Error('write40 receipt write could not be verified.');
        }
      }
      const raw = assertRunReceipt(await readJson(files.json), moduleName, runId);
      if (Object.prototype.hasOwnProperty.call(raw, 'analysisInputs') && !isImproveAnalysisInputs(raw.analysisInputs)) {
        throw new Error('write40 receipt analysisInputs are not a valid proof.');
      }
      if (capturedInputs && (!isImproveAnalysisInputs(raw.analysisInputs)
        || !sameImproveAnalysisInputs(raw.analysisInputs, capturedInputs))) {
        throw new Error('The stored analysis proof differs from context10.');
      }
      if (Object.prototype.hasOwnProperty.call(raw, 'runIdentity') && !isImproveAnalysisRunIdentity(raw.runIdentity)) {
        throw new Error('write40 receipt runIdentity is not valid.');
      }
      const storedIdentity = isImproveAnalysisRunIdentity(raw.runIdentity) ? raw.runIdentity : undefined;
      if ((reserved !== undefined && !storedIdentity)
        || (runIdentity && storedIdentity && !sameImproveAnalysisRunIdentity(storedIdentity, runIdentity))) {
        throw new Error('write40 receipt runIdentity does not match this run.');
      }
      const consolidation = consolidationOf(raw);
      return { raw, consolidation };
    });
    if (saved.consolidation && saved.raw.suggestions.length) {
      await writeImproveContribution(project, moduleName, improveRunObservations(saved.raw, {
        ...saved.consolidation,
        receiptRef: displayPath(files.json),
      }));
    }
    let musts = 0;
    let staleBase = { count: 0, bases: [] as string[] };
    if (saved.consolidation) {
      const written = await withModuleWriter(project, moduleName, () => writeRequestFromArtifact(
        project, moduleName, files.request, saved.consolidation!.baseRevision,
      ));
      musts = written.musts;
      staleBase = written.staleBase;
    }
    const suggestions = saved.raw.suggestions.length;
    const jsonPath = displayPath(files.json);
    const requestPath = displayPath(files.request);
    const analysisInputs = isImproveAnalysisInputs(saved.raw.analysisInputs) ? saved.raw.analysisInputs : undefined;
    const savedIdentity = isImproveAnalysisRunIdentity(saved.raw.runIdentity) ? saved.raw.runIdentity : undefined;

    return [
      {
        type: 'add-step', ...base, step: doneAnchorStep('write40-done', 'Suggestions written', {
          moduleName: invocation.moduleName, runId, files: { json: jsonPath, request: requestPath },
          suggestions, musts,
          ...(staleBase.count > 0 ? { staleBase } : {}),
          ...(analysisInputs ? { analysisInputs } : {}),
          ...(savedIdentity ? { completedStep: 'write40' as const, runIdentity: savedIdentity } : {}),
        }),
      },
      {
        type: 'update-status', ...base, stepId: step.stepId, hookSequential, status: 'completed', cleaner: 'input_output',
        traceMsg: `write40: ${suggestions} suggestions, ${musts} must; receipts ${jsonPath} and ${requestPath}.`
          + (staleBase.count > 0
            ? ` ${staleBase.count} eligible suggestion${staleBase.count === 1 ? '' : 's'} left out: recorded on ${staleBase.bases.join(', ')}, current is ${saved.consolidation!.baseRevision}.`
            : ''),
      },
    ];
  } catch (error) {
    console.error('[agentImproveSolution] write40 failed', error);
    return [{
      type: 'update-status', ...base, stepId: step.stepId, hookSequential, status: 'failed', cleaner: 'input_output',
      traceMsg: errorText(error),
    }];
  }
}
