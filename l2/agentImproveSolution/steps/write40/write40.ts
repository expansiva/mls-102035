/// <mls fileReference="_102035_/l2/agentImproveSolution/steps/write40/write40.ts" enhancement="_blank" />

import { IMPROVE_AGENT_NAME, parseImproveInvocation } from '/_102035_/l2/agentImproveSolution/helpers/invocation.js';
import { doneAnchorStep, errorText, intentBase, isRecord, readAnchorResult } from '/_102035_/l2/agentImproveSolution/helpers/intents.js';
import {
  assertImproveNoteIds,
  loadImproveNotes,
  removeReadImproveNotebooks,
  type ImproveNotebooksRemoval,
} from '/_102035_/l2/agentImproveSolution/helpers/notebooks.js';
import { readImproveSuggestions } from '/_102035_/l2/agentImproveSolution/steps/moscow30/gate.js';
import { readImproveNotesAnswer } from '/_102035_/l2/agentImproveSolution/steps/notes25/gate.js';
import type { ImproveNotesResult } from '/_102035_/l2/agentImproveSolution/steps/notes25/notes25.js';
import { readImprovePracticesAnswer } from '/_102035_/l2/agentImproveSolution/steps/practices27/gate.js';
import type { ImprovePracticesResult } from '/_102035_/l2/agentImproveSolution/steps/practices27/practices27.js';
import {
  IMPROVE_RUN_SCHEMA_VERSION,
  deriveImproveRunId,
  improveNotesNotRecorded,
  improveNotesWrites,
  improvePracticesObservations,
  improveRunObservations,
  type ImproveNotesWrites,
  type ImproveReviewedBefore,
  type ImproveRunNotes,
  type ImproveRunPractices,
  type ImproveRunRecord,
} from '/_102035_/l2/agentImproveSolution/steps/write40/record.js';
import { readActiveL4Change, readCurrentL4ReleaseId, withModuleWriter } from '/_102035_/l2/solution/candidate/moduleRevision.js';
import { archiveImproveRun, findArchivedImproveRun, hasL4Plan, pendingConfirmedChanges } from '/_102035_/l2/solution/candidate/releaseArchive.js';
import { isImproveAnalysisInputs, readImproveAnalysisInputs, sameImproveAnalysisInputs, type ImproveAnalysisInputs } from '/_102035_/l2/solution/improve/analysisInputs.js';
import {
  improveRunFiles,
  isImproveAnalysisRunIdentity,
  sameImproveAnalysisRunIdentity,
  type ImproveAnalysisRunIdentity,
} from '/_102035_/l2/solution/improve/analysisRun.js';
import { improveAutomaticEligibleIds, improveIdeaSuggestionId } from '/_102035_/l2/solution/improve/model.js';
import { normalizeProposedChange } from '/_102035_/l2/solution/improve/request.js';
import { readImproveStore, writeImproveContribution, writeImproveReviews } from '/_102035_/l2/solution/improve/store.js';
import { displayPath, fileExists, readJson, readSourceText, writeJson, writeSourceText, type Ns5FileInfo } from '/_102035_/l2/solution/fs.js';

export { improveRunFiles } from '/_102035_/l2/solution/improve/analysisRun.js';

export function createWrite40Step(
  prompt: string,
  doneAnchor: 'moscow30-done' | 'notes25-done' | 'practices27-done' = 'moscow30-done',
): mls.msg.AIAgentStep {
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
    planning: { planId: 'write40', dependsOn: [doneAnchor], executionMode: 'sequential', executionHost: 'client' },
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
  if (data.practices !== undefined && !isImproveRunPractices(data.practices)) {
    throw new Error('write40 receipt practices are not valid.');
  }
  if (data.notes !== undefined && (!readImproveNotesAnswer(data.notes).ok || !isRecord(data.notes)
    || !(data.notes.reviewed as unknown[]).every(item => isRecord(item) && isRecord(item.before)))) {
    throw new Error('write40 receipt notes are not valid.');
  }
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

/** The part of the receipt that comes from one analysis, before the run identity and the store. */
type RunAnalysis = Pick<ImproveRunRecord, 'userLanguage' | 'modelCalls' | 'web' | 'suggestions'>;

function ideasAnalysis(context: mls.msg.ExecutionContext): RunAnalysis {
  const suggested = readAnchorResult(context, 'moscow30-done');
  const research = readAnchorResult(context, 'research20-done');
  if (!suggested || !research) throw new Error('write40 needs the moscow30-done and research20-done anchors and one is missing or unreadable.');
  const read = readImproveSuggestions(suggested);
  if (!read.ok) throw new Error(`The moscow30-done anchor does not hold a list of suggestions: ${read.message}`);
  const web = isRecord(research.web) ? research.web : {};
  return {
    userLanguage: typeof suggested.userLanguage === 'string' ? suggested.userLanguage : '',
    modelCalls: { research20: textList(research.calls), moscow30: textList(suggested.calls) },
    web: {
      requested: web.requested === true,
      usedReportedByModel: typeof web.usedReportedByModel === 'boolean' ? web.usedReportedByModel : null,
    },
    suggestions: read.suggestions,
  };
}

function isImproveRunPractices(value: unknown): value is ImproveRunPractices {
  if (!isRecord(value) || value.producer !== 'practices27' || !Array.isArray(value.calls)
    || value.calls.some(line => typeof line !== 'string')) return false;
  return readImprovePracticesAnswer(value).ok;
}

function practicesDone(context: mls.msg.ExecutionContext): ImprovePracticesResult {
  const done = readAnchorResult(context, 'practices27-done');
  const read = readImprovePracticesAnswer(done);
  if (!done || done.producer !== 'practices27' || !read.ok) {
    throw new Error(done && !read.ok ? read.message : 'write40 needs the practices27-done anchor and it is missing or unreadable.');
  }
  return { ...(done as unknown as ImprovePracticesResult), answers: read.answers };
}

function emptyAnalysis(userLanguage: string): RunAnalysis {
  return {
    userLanguage,
    modelCalls: { research20: [], moscow30: [] },
    web: { requested: false, usedReportedByModel: null },
    suggestions: [],
  };
}

function suggestionCount(raw: ImproveRunRecord): number {
  if (raw.practices) return raw.practices.answers.filter(item => item.fits).length;
  if (raw.notes) return raw.notes.subjects.filter(item => item.outcome === 'suggestion').length;
  return raw.suggestions.length;
}

function notesDone(context: mls.msg.ExecutionContext): ImproveNotesResult {
  const done = readAnchorResult(context, 'notes25-done');
  const read = readImproveNotesAnswer(done);
  if (!done || !read.ok || !Array.isArray(done.dropped) || !Array.isArray(done.fallback)) {
    throw new Error('write40 needs the notes25-done anchor and it is missing or unreadable.');
  }
  return done as unknown as ImproveNotesResult;
}

/**
 * The notes of the receipt, with what each reviewed suggestion says now. The caller holds the module writer and has
 * checked that the L4 and the store are the ones notes25 read.
 */
async function runNotes(
  context: mls.msg.ExecutionContext,
  project: number,
  moduleName: string,
  baseRevision: string,
  result: ImproveNotesResult,
): Promise<ImproveRunNotes> {
  const notes = await loadImproveNotes(project, moduleName, baseRevision);
  assertImproveNoteIds(readAnchorResult(context, 'context10-done'), notes);
  const suggestions = new Map((await readImproveStore(project, moduleName)).suggestions.map(item => [item.id, item]));
  const reviewed = result.reviewed.map(review => {
    const current = suggestions.get(review.id);
    if (!current) throw new Error(`write40 reviewed suggestion ${review.id} is not in the artifact.`);
    const before: ImproveReviewedBefore = {
      title: current.title,
      motivation: current.motivation,
      proposedChange: current.proposedChange,
      priority: current.priority,
      baseRevision: current.baseRevision,
      ...(current.basis ? { basis: current.basis } : {}),
    };
    return { ...review, before };
  });
  const { subjects, fallback, dropped, ignoredIds, calls } = result;
  return { notes, subjects, reviewed, fallback, dropped, ignoredIds, calls };
}

function notebooksTrace(removal: ImproveNotebooksRemoval): string {
  return (removal.deleted.length ? ` Notebooks deleted: ${removal.deleted.join(', ')}.` : '')
    + (removal.marked.length ? ` Plan notes marked as read: ${removal.marked.join(', ')}.` : '')
    + (removal.changed.length ? ` No notebook deleted and no plan note marked: ${removal.changed.join(', ')} changed during the run.` : '')
    + (removal.failed.length ? ` Recorded, but not deleted or marked: ${removal.failed.join(', ')}.` : '');
}

interface ImproveCleanup {
  /** `releases/improve-<n>.json`; empty when nothing was removed. */
  archived: string;
  /** What the message of the step adds. */
  said: string;
}

/**
 * With no Must the New Release is skipped and nothing else closes the run: its receipt goes to `releases/` and
 * `pipeline/improve/` leaves. Not with an open change. A receipt that is not written and read back removes nothing.
 */
async function closeRunWithoutMust(project: number, moduleName: string, receipt: Ns5FileInfo): Promise<ImproveCleanup> {
  try {
    if (await readActiveL4Change(project, moduleName)) return { archived: '', said: ' pipeline/improve/ stays: a change is open.' };
    // Its round still has to be closed from what is in pipeline/improve/.
    if ((await pendingConfirmedChanges(project, moduleName)).length) {
      return { archived: '', said: ' pipeline/improve/ stays: an applied version is not closed yet (/implemented /confirm).' };
    }
    const { path, stayed } = await archiveImproveRun(project, moduleName, receipt);
    return { archived: path, said: ` Closed in ${path}.` + (stayed.length ? ` Not removed: ${stayed.join(', ')}.` : '') };
  } catch (error) {
    console.error('[agentImproveSolution] the run was not closed; nothing was removed', error);
    return { archived: '', said: ` The run was not closed, nothing was removed: ${errorText(error)}` };
  }
}

function closedRunIntents(
  base: ReturnType<typeof intentBase>,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
  moduleName: string,
  runId: string,
  files: ReturnType<typeof improveRunFiles>,
  closed: { path: string; raw: Record<string, unknown> },
): mls.msg.AgentIntent[] {
  const raw = assertRunReceipt(closed.raw, moduleName, runId);
  const suggestions = suggestionCount(raw);
  const analysisInputs = isImproveAnalysisInputs(raw.analysisInputs) ? raw.analysisInputs : undefined;
  const savedIdentity = isImproveAnalysisRunIdentity(raw.runIdentity) ? raw.runIdentity : undefined;
  return [
    {
      type: 'add-step', ...base, step: doneAnchorStep('write40-done', 'Suggestions written', {
        moduleName, runId, files: { json: displayPath(files.json), request: displayPath(files.request) },
        suggestions, musts: 0, archived: closed.path,
        ...(analysisInputs ? { analysisInputs } : {}),
        ...(savedIdentity ? { completedStep: 'write40' as const, runIdentity: savedIdentity } : {}),
      }),
    },
    {
      type: 'update-status', ...base, stepId: step.stepId, hookSequential, status: 'completed', cleaner: 'input_output',
      traceMsg: `write40: this run is already closed in ${closed.path}; nothing was written.`,
    },
  ];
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
    const practiced = invocation.mode === 'practices' ? practicesDone(context) : undefined;
    const noted = invocation.mode === 'notes' ? notesDone(context) : undefined;
    // A notes or practices run has no research and no suggestion list: those fields of the receipt stay empty.
    const analysis: RunAnalysis = practiced
      ? emptyAnalysis(practiced.userLanguage)
      : noted
        ? emptyAnalysis(noted.userLanguage)
        : ideasAnalysis(context);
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
    if (noted && !capturedInputs) throw new Error('write40 notes run needs captured analysis inputs.');
    if (reserved !== undefined && (!capturedInputs || !runIdentity)) {
      throw new Error('write40 reserved run needs captured analysis inputs and a canonical run identity.');
    }

    const runId = deriveImproveRunId(context.task?.PK, context.message.orderAt);
    const record: ImproveRunRecord = {
      schemaVersion: IMPROVE_RUN_SCHEMA_VERSION,
      runId,
      moduleName: invocation.moduleName,
      direction: invocation.direction,
      ...analysis,
    };
    const moduleName = invocation.moduleName;
    const files = improveRunFiles(project, moduleName, runId);
    // A run already closed in releases/: the step was repeated, and there is nothing left to write.
    const closed = fileExists(files.json) ? null : await findArchivedImproveRun(project, moduleName, runId);
    if (closed) return closedRunIntents(base, step, hookSequential, moduleName, runId, files, closed);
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
          ...(noted ? { notes: await runNotes(context, project, moduleName, baseRevision, noted) } : {}),
          ...(practiced ? {
            practices: { producer: 'practices27' as const, answers: practiced.answers, calls: practiced.calls },
          } : {}),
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
    let decidedKeys: string[] = [];
    let noteWrites: ImproveNotesWrites | undefined;
    if (saved.consolidation) {
      const input = { ...saved.consolidation, receiptRef: displayPath(files.json) };
      noteWrites = saved.raw.notes
        ? improveNotesWrites(moduleName, saved.raw.notes, await readImproveStore(project, moduleName), input)
        : undefined;
      const contributions = noteWrites
        ? noteWrites.contributions
        : saved.raw.practices
          ? improvePracticesObservations(saved.raw, input)
          : improveRunObservations(saved.raw, input);
      if (contributions.length) await writeImproveContribution(project, moduleName, contributions);
      if (noteWrites?.reviews.length) await writeImproveReviews(project, moduleName, noteWrites.reviews);
      decidedKeys = noteWrites?.decidedKeys ?? [];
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
    let notebooks: ImproveNotebooksRemoval = { deleted: [], marked: [], changed: [], failed: [] };
    // The notebooks leave only after what they brought is in the artifact and in the request.
    if (noteWrites && saved.raw.notes && saved.consolidation) {
      const missing = improveNotesNotRecorded(noteWrites, await readImproveStore(project, moduleName));
      if (missing.length) {
        throw new Error(`write40 kept the notebooks: not recorded in the artifact: ${missing.join(', ')}.`);
      }
      notebooks = await removeReadImproveNotebooks(project, moduleName, saved.consolidation.baseRevision, saved.raw.notes.notes);
    }
    const suggestions = suggestionCount(saved.raw);
    const jsonPath = displayPath(files.json);
    const requestPath = displayPath(files.request);
    let cleanup: ImproveCleanup = { archived: '', said: '' };
    if (saved.consolidation && musts === 0 && hasL4Plan(project, moduleName)) {
      const artifact = await readImproveStore(project, moduleName);
      const listed = new Set(artifact.suggestions.map(item => item.id));
      const missing = noteWrites ? [] : (saved.raw.practices
        ? improvePracticesObservations(saved.raw, { ...saved.consolidation, receiptRef: jsonPath })
        : improveRunObservations(saved.raw, { ...saved.consolidation, receiptRef: jsonPath }))
        .map(item => improveIdeaSuggestionId(moduleName, item.ideaKey ?? '')).filter(id => !listed.has(id));
      cleanup = missing.length
        ? { archived: '', said: ` pipeline/improve/ stays: not in the list: ${missing.join(', ')}.` }
        : await closeRunWithoutMust(project, moduleName, files.json);
    }
    const analysisInputs = isImproveAnalysisInputs(saved.raw.analysisInputs) ? saved.raw.analysisInputs : undefined;
    const savedIdentity = isImproveAnalysisRunIdentity(saved.raw.runIdentity) ? saved.raw.runIdentity : undefined;

    return [
      {
        type: 'add-step', ...base, step: doneAnchorStep('write40-done', 'Suggestions written', {
          moduleName: invocation.moduleName, runId, files: { json: jsonPath, request: requestPath },
          suggestions, musts,
          ...(cleanup.archived ? { archived: cleanup.archived } : {}),
          ...(staleBase.count > 0 ? { staleBase } : {}),
          ...(analysisInputs ? { analysisInputs } : {}),
          ...(savedIdentity ? { completedStep: 'write40' as const, runIdentity: savedIdentity } : {}),
        }),
      },
      {
        type: 'update-status', ...base, stepId: step.stepId, hookSequential, status: 'completed', cleaner: 'input_output',
        traceMsg: `write40: ${suggestions} suggestions, ${musts} must; receipts ${jsonPath} and ${requestPath}.`
          + (decidedKeys.length > 0
            ? ` ${decidedKeys.length} suggestion${decidedKeys.length === 1 ? '' : 's'} of this run already decided by someone, not written: ${decidedKeys.join(', ')}.`
            : '')
          + (staleBase.count > 0
            ? ` ${staleBase.count} eligible suggestion${staleBase.count === 1 ? '' : 's'} left out: recorded on ${staleBase.bases.join(', ')}, current is ${saved.consolidation!.baseRevision}.`
            : '')
          + notebooksTrace(notebooks) + cleanup.said,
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
