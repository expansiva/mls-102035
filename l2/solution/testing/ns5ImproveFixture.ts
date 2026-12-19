/// <mls fileReference="_102035_/l2/solution/testing/ns5ImproveFixture.ts" enhancement="_blank"/>
import { createHash } from 'node:crypto';
import { buildCandidateResult, buildCandidateSnapshot, candidateMarkResult, candidatePublish, candidateRead } from '/_102035_/l2/solution/candidate/candidateGateway.js';
import { adoptL4ReviewResult, readCurrentL4ReleaseId, readSealedL4Candidate, writeL4OutputRevision, type L4CandidateManifest } from '/_102035_/l2/solution/candidate/moduleRevision.js';
import { sha256Tobe } from '/_102035_/l2/solution/candidate/tobeDiff.js';
import { writeSourceText, type Ns5FileInfo } from '/_102035_/l2/solution/fs.js';
import { readImproveAnalysisInputs, type ImproveAnalysisInputs } from '/_102035_/l2/solution/improve/analysisInputs.js';
import { recordNs5ImproveAnalysisCompletion } from '/_102035_/l2/solution/improve/analysisProgress.js';
import { deriveImproveRunId, IMPROVE_RUN_SCHEMA_VERSION, improveRunFiles } from '/_102035_/l2/solution/improve/analysisRun.js';
import { claimNs5ImproveCheckpoint, recordNs5ImproveReady } from '/_102035_/l2/solution/improve/initialCheckpoint.js';
import { prepareNs5ImproveRequest } from '/_102035_/l2/solution/improve/initialRequest.js';
import { bindImproveRound, claimImproveRequestAttempt, recordImproveRequestTask, recordImproveRoundCalculated, sealImprovePostPromptRevision } from '/_102035_/l2/solution/improve/round.js';
import { writeImproveContribution } from '/_102035_/l2/solution/improve/store.js';
import type { TaskData } from '/_102036_/l2/shared/interfaces.js';

export const project = 102035;
export const moduleName = 'orders';
export const finalizedAt = '2026-12-10T12:00:00.000Z';
export const ref = { project, moduleName, ns5TaskPk: 'task/#20261210120000.1001' };

export function installFixture() {
  const previous = (globalThis as { mls?: unknown }).mls;
  const files: Record<string, Ns5FileInfo & { status: string }> = {};
  const values = new Map<string, string>();
  const key = (info: Ns5FileInfo) => `${info.project}:${info.level}:${info.folder}:${info.shortName}${info.extension}`;
  function add(info: Ns5FileInfo, value = '') {
    const at = key(info);
    values.set(at, value);
    return files[at] = { ...info, status: 'unchanged', versionRef: '1',
      getContent: async () => values.get(at) ?? '',
      getValueInfo: async () => ({ content: values.get(at) ?? '' }),
    } as typeof files[string];
  }
  let writes = 0;
  (globalThis as { mls?: unknown }).mls = { actualProject: project, stor: {
    files, getKeyToFile: key, addOrUpdateFile: async (info: Ns5FileInfo) => add(info),
    localStor: { setContent: async (info: Ns5FileInfo, value: { content: string }) => {
      values.set(key(info), value.content);
      writes++;
      return true;
    } },
  } };
  const definitions = {
    module: { moduleName, schemaVersion: '2026-09-10-ns5-module-v2' },
    'journeys/index': { schemaVersion: 'fixture', journeys: [] },
    'ontology/index': { schemaVersion: 'fixture', entities: [] },
    rules: { schemaVersion: 'fixture' },
    workflows: { schemaVersion: 'fixture' },
    access: { schemaVersion: 'fixture' },
    integration: { schemaVersion: 'fixture' },
  };
  for (const [path, value] of Object.entries(definitions)) {
    const split = path.lastIndexOf('/');
    add({ project, level: 4, folder: split < 0 ? moduleName : `${moduleName}/${path.slice(0, split)}`,
      shortName: path.slice(split + 1), extension: '.defs.ts' }, `export const value = ${JSON.stringify(value)} as const;\n`);
  }
  function json(name: string, value: object) {
    return add({ project, level: 4, folder: `${moduleName}/pipeline`, shortName: name, extension: '.json' }, JSON.stringify(value));
  }
  json('pipeline', { moduleName, flowId: 'agentNewSolution5', status: 'complete', steps: { finalize80: { status: 'approved', updatedAt: finalizedAt } } });
  return { writes: () => writes, json, restore: () => { (globalThis as { mls?: unknown }).mls = previous; } };
}

export function observedTask(evidence: { oracleReportPath: string }, pk = ref.ns5TaskPk) {
  return { task: { PK: pk, status: 'done', messageid_created: 'thread-1/message-1' },
    results: [JSON.stringify({ moduleName, completedStep: 'finalize80', artifactPaths: [evidence.oracleReportPath] })] };
}

export async function recordReadyForClaim(host: ReturnType<typeof installFixture>) {
  const evidence = { finalizedAt, baseId: await readCurrentL4ReleaseId(project, moduleName),
    oracleReportPath: `l4/${moduleName}/pipeline/finalize-report.json` };
  host.json('finalize-report', { moduleName, finalStatus: 'passed' });
  await recordNs5ImproveReady(ref, evidence);
  return evidence;
}

export const analysisUserId = 'planner';
export const analysisThreadId = 'thread-1';
export const analysisCreateAt = '20261210120000.2002';
export const analysisOrderAt = '20261210120001.3003';
export const analysisTaskPk = 'task/#20261210123000.1001';

export function analysisTask(messageId: string): TaskData {
  return {
    PK: analysisTaskPk,
    SK: 'metadata',
    title: 'NS5 analysis',
    owner: analysisUserId,
    team: null,
    status: 'in progress',
    last_updated: 0,
    last_update_log: null,
    messageid_created: messageId,
  };
}

export async function analysisOutcome(inputs: ImproveAnalysisInputs, analysisReservationId?: string) {
  const messageId = analysisThreadId + '/' + analysisOrderAt;
  const runIdentity = {
    taskPk: analysisTaskPk,
    messageId,
    ...(analysisReservationId ? { analysisReservationId } : {}),
  };
  const runId = deriveImproveRunId(runIdentity.taskPk, undefined);
  const files = improveRunFiles(project, moduleName, runId);
  await writeSourceText(files.json, JSON.stringify({
    schemaVersion: IMPROVE_RUN_SCHEMA_VERSION, runId, moduleName, direction: inputs.direction,
    suggestions: [], analysisInputs: inputs, runIdentity,
    consolidation: { baseRevision: inputs.baseRevision, seenAt: analysisOrderAt },
  }));
  await writeSourceText(files.request, '');
  const task: TaskData = {
    ...analysisTask(messageId), status: 'done',
    iaCompressed: { longMemory: {}, queueBackEnd: [], queueFrontEnd: [], nextSteps: [{
      type: 'result', stepId: 1, stepTitle: 'Analysis stored', interaction: null, nextSteps: [],
      status: 'completed', planning: { planId: 'write40-done', dependsOn: [], executionMode: 'manual_later', executionHost: 'client' },
      result: JSON.stringify({ completedStep: 'write40', moduleName, runId, analysisInputs: inputs, runIdentity }),
    }] },
  };
  return { inputs, runIdentity, task };
}

export async function recordReusedAnalysis() {
  const inputs = await readImproveAnalysisInputs(project, moduleName, 'make the module complete');
  const { task, runIdentity } = await analysisOutcome(inputs);
  return recordNs5ImproveAnalysisCompletion(ref, { source: 'reused', inputs, runIdentity }, task);
}

export async function prepareNs5ImproveFixtureQuota(host: ReturnType<typeof installFixture>) {
  const ready = await recordReadyForClaim(host);
  const baseId = ready.baseId;
  const { artifact } = await writeImproveContribution(project, moduleName, [{
    moduleName, requirement: 'r', target: 'field.x', motivation: 'proof', proposedChange: 'Add X',
    priority: 'must', classification: 'moduleGap', verificationStatus: 'verified', seenAt: finalizedAt,
    title: 'Verified X', cause: 'missing.x', baseRevision: baseId,
    source: { producer: 'plannerL2', layer: 'L2', code: 'case', authorId: 'planner', evidenceRefs: ['proof:x'] },
  }]);
  const suggestionId = artifact.suggestions[0].id;
  const completion = observedTask(ready);
  const observed = { ...completion, task: { ...completion.task, owner: 'owner-of-ns5' } };
  await recordReusedAnalysis();
  await claimNs5ImproveCheckpoint(ref, completion);
  const claim = await claimNs5ImproveCheckpoint(ref, observed);
  return { baseId, suggestionId, observed, claim };
}

export function ns5ImproveFixtureSetupJson(): (folder: string, shortName: string, value: unknown) => Promise<void> {
  return async (folder, shortName, value) => {
    await writeSourceText({ project, level:4, folder: moduleName + '/' + folder, shortName, extension:'.json' }, JSON.stringify(value));
  };
}

export async function publishNs5ImproveFixtureCandidate(input: {
  baseId: string;
  late: L4CandidateManifest;
  request: string;
  runId: string;
  setupJson: (folder: string, shortName: string, value: unknown) => Promise<void>;
}) {
  const { baseId, late, request, runId, setupJson } = input;
  const hash = (source: string) => 'sha256:' + createHash('sha256').update(source).digest('hex');
  const inputSeal = await readSealedL4Candidate(project,moduleName,late.changeId,late.revisionId);
  if (!inputSeal || !late.requestHash) throw new Error('fixture input seal missing');
  const inputSnapshot = await buildCandidateSnapshot({ baseId,requestRevision:late.requestRevision,request,sources:inputSeal.sources });
  const published = await candidatePublish({ project, moduleName, changeId:late.changeId, revisionId:late.revisionId,
    requestId:'publish-input', expectedRevisionId:null, snapshot:inputSnapshot });
  if (published.status !== 'committed') throw new Error('fixture input publication failed');
  const resultRunId = 'result-2b9774db38c20e91680bb38a671c1588';
  const outputRevisionId = 'review-2b9774db38c20e91680bb38a671c1588';
  const outputSources = inputSeal.sources.map((file,index)=>index===0?{...file,source:file.source+'// review output\n'}:file);
  const output = await writeL4OutputRevision(project,moduleName,{
    changeId:late.changeId,revisionId:outputRevisionId,baseId,requestRevision:late.requestRevision,
    requestHash:late.requestHash,changedPaths:['module.defs.ts'],sources:outputSources,
  });
  const outputSnapshot = await buildCandidateSnapshot({baseId,requestRevision:late.requestRevision,request,sources:outputSources});
  const revision = {changeId:late.changeId,revisionId:outputRevisionId,baseId,manifestHash:await sha256Tobe(output.files)};
  const reviewSeal = {schemaVersion:'2026-09-22-agent-review-planner-seal-v1',flowId:'agentReviewSolution',moduleName,
    revision:{...revision,manifestHash:outputSnapshot.hash}};
  const traceHash = hash(JSON.stringify(reviewSeal)).slice(7);
  const manifest = {runId:resultRunId,taskId:'task-123',status:'completed' as const,
    outputSnapshotHash:outputSnapshot.hash,artifacts:outputSnapshot.files.map(({path,sha256})=>({path,sha256})),traceHash};
  const marked = await candidateMarkResult(await buildCandidateResult({
    project,moduleName,expectedRevisionId:late.revisionId,expectedSnapshotHash:inputSnapshot.hash,
    expectedRevisionNumber:published.pointer.revisionNumber,resultId:'result-one',result:manifest,outputSnapshot,
  }));
  if (marked.status !== 'marked') throw new Error('fixture result marking failed');
  const next = await candidatePublish({project,moduleName,changeId:late.changeId,revisionId:outputRevisionId,
    expectedRevisionId:late.revisionId,requestId:'publish-output',snapshot:outputSnapshot,permit:marked.permit});
  if (next.status !== 'committed') throw new Error('fixture output publication failed');
  const candidate = await candidateRead({project,moduleName});
  if (!candidate.pointer || !candidate.result) throw new Error('fixture candidate missing');
  const run = {runId,status:'ready',binding:{project,moduleName,changeId:late.changeId,baseId,
    inputRevisionId:late.revisionId,requestHash:late.requestHash,inputSnapshotHash:`sha256:${inputSnapshot.hash}`},
    candidateResult:{...candidate.result}};
  const pipeline = {schemaVersion:'2026-09-22-agent-review-planner-pipeline-v1',flowId:'agentReviewSolution',moduleName,
    status:'complete',revision,reviewSeal,reviewSealHash:traceHash};
  const path = `pipeline/changes/${late.changeId}/revisions/${outputRevisionId}/l4/pipeline`;
  await setupJson(path,'pipeline',pipeline);
  return { inputSeal, published, marked, next, candidate, outputRevisionId, run, pipeline, path };
}

export async function prepareNs5ImproveFixtureReview(baseId: string, actorId: string) {
  const prepared = await prepareNs5ImproveRequest(ref, actorId);
  const { request, ref: requestRef, selectedIds } = prepared.binding;
  const attemptId = 'attempt-1';
  const taskId = 'prompt-task';
  const threadId = 'thread-1';
  const messageId = threadId + '/message-1';
  const setupJson = ns5ImproveFixtureSetupJson();
  await claimImproveRequestAttempt(requestRef, { attemptId, occurredAt: finalizedAt });
  await recordImproveRequestTask(requestRef, { attemptId, taskId, messageId, threadId });
  await setupJson('tobe/operations', 'prompt-operation', { source:'prompt', taskId, request, changes:[{ file:'module.defs.ts' }] });
  const late = await sealImprovePostPromptRevision(requestRef, {
    expectedChangeId:requestRef.changeId, expectedRevisionId:requestRef.requestRevisionId, attemptId, expectedSelectedIds:selectedIds,
    outcome:{ task:{ PK:taskId, messageid_created:messageId, status:'done' }, results:[JSON.stringify({
      written:true, files:['l4/' + moduleName + '/tobe/operations/prompt-operation.json'], report:{ written:true, request },
    })] },
  });
  const roundRef = { project, moduleName, changeId:late.changeId, inputRevisionId:late.revisionId, runId:'auto-review' };
  await bindImproveRound(roundRef, { origin:'automatic', baseRevision:baseId, selectedIds, requestRevisionId:requestRef.requestRevisionId });
  const publishedCandidate = await publishNs5ImproveFixtureCandidate({ baseId, late, request, runId: roundRef.runId, setupJson });
  return { prepared, selectedIds, roundRef, late, ...publishedCandidate, setupJson };
}

export async function createCalculatedNs5ImproveFixture() {
  const host = installFixture();
  try {
    const { baseId, observed } = await prepareNs5ImproveFixtureQuota(host);
    const { roundRef, late, outputRevisionId, run } = await prepareNs5ImproveFixtureReview(baseId, observed.task.owner);
    await adoptL4ReviewResult(project, moduleName, { inputRevisionId: late.revisionId, outputRevisionId });
    await recordImproveRoundCalculated(roundRef, run);
    return { project, moduleName, creationRef: ref, roundRef, outputRevisionId, baseId, writes: host.writes, restore: host.restore };
  } catch (error) {
    host.restore();
    throw error;
  }
}
