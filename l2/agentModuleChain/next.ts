/// <mls fileReference="_102035_/l2/agentModuleChain/next.ts" enhancement="_blank" />

/**
 * The chain's table: from what the module shows, the next command, `done` or a refusal. It reads nothing and writes
 * nothing; the caller fills `ModuleView` with what the existing functions return.
 */

import { l1SmokeCommand, type L4ImplementationPhase } from '/_102035_/l2/solution/candidate/moduleImplementation.js';
import type { ReadinessVerdict } from '/_102035_/l2/solution/candidate/implementationReadiness.js';
import type { ConfirmedChange, CreationCheck } from '/_102035_/l2/solution/candidate/releaseArchive.js';
import type { EffortAgentRef } from '/_102035_/l2/solution/poolPlan.js';

/** One command of the accepted application of the open change. */
export interface ImplementationItem {
  ref: EffortAgentRef;
  /** Status of its phase `runAgents:<index>` in the record; null when it has none. */
  phase: L4ImplementationPhase['status'] | null;
  readiness: ReadinessVerdict;
}

/** The open change of the module. */
export type OpenChange =
  /** Accepted by `/apply`: what is left is in its commands. */
  | { state: 'applied'; commands: ImplementationItem[] }
  /** The active revision is the adopted result of the review. */
  | { state: 'adopted' }
  /** The active revision has no review result yet. */
  | { state: 'toReview' }
  /** The review left an output revision (`outputRoot`) that is not adopted. */
  | { state: 'reviewed'; outputRoot: string; hasEffort: boolean }
  /** No output can come out of it: no active revision, or a review that did not complete. */
  | { state: 'stopped'; reason: string };

export interface L1Stage {
  n: number;
  complete?: boolean;
  stale?: boolean;
}

export interface L1Defs {
  finished: boolean;
  /** `stages[]` of `stages.json`; null without the file. */
  stages: L1Stage[] | null;
  /** `l1/<m>/layer_1_external/assembly.defs.ts` exists. */
  assembly: boolean;
  /** `notGenerated` of `stage4.json`. */
  notGenerated: { name: string; reason: string }[];
}

export type Materialization = 'finished' | ReadinessVerdict;

export interface ModuleView {
  project: number;
  moduleName: string;
  /** The person's request; only used while the module does not exist. */
  request?: string;
  hasModuleDefs: boolean;
  pendingConfirmed: ConfirmedChange[];
  change: OpenChange | null;
  /** Null when the module lacks the plan files. */
  creation: CreationCheck | null;
  l2DefsFinished: boolean;
  l1Defs: L1Defs;
  hasNotebook: boolean;
  /** L1 or L2 has a product `.ts`: the automatic turn is only before this. */
  materialized: boolean;
  /** The one automatic turn: marked in the Improve history, or a release that is not the creation's. */
  automaticUsed: boolean;
  hasEligibleMust: boolean;
  l2Materialized: Materialization;
  l1Materialized: 'finished' | { materialize: ReadinessVerdict; smoke: ReadinessVerdict };
}

export type ChainStep =
  /** `system`: a command of the shell, which no agent runs. */
  | { kind: 'command'; agent: string; command: string; system: boolean }
  /** `failed`: items whose task has `failed`; they stay in `tobe_` and are not work of the chain. */
  | { kind: 'done'; failed: string[] }
  | { kind: 'refused'; reason: string };

type Chosen = ChainStep & {
  /** The same command may be sent again: it takes up what is left. */
  resumes?: boolean;
};

/** Times the screen runner sends a phase again after the first one. */
const MAX_REPEATS = 8;

/**
 * `ran` is what this run of the chain already ran, in order. It is empty on a restart, so a command whose file says it
 * failed is sent again, once per run.
 */
export function nextStep(view: ModuleView, ran: readonly string[] = []): ChainStep {
  const { resumes, ...step } = choose(view, ran);
  if (step.kind !== 'command') return step;
  let repeated = 0;
  while (repeated < ran.length && ran[ran.length - 1 - repeated] === step.command) repeated++;
  if (!repeated) return step;
  if (!resumes) return { kind: 'refused', reason: `the command changed nothing: ${step.command}` };
  if (repeated > MAX_REPEATS) return { kind: 'refused', reason: `repeated ${MAX_REPEATS} times: ${step.command}` };
  return step;
}

function run(agent: string, args: string, resumes = false): Chosen {
  return { kind: 'command', agent, command: `@@${agent} ${args}`, system: false, resumes };
}

function commandOf(chosen: Chosen): string {
  return chosen.kind === 'command' ? chosen.command : '';
}

function refused(reason: string): Chosen {
  return { kind: 'refused', reason };
}

function smoke(command: string): Chosen {
  return { kind: 'command', agent: 'cli', command, system: true };
}

/** A verdict says the thing is done only when a file proves it. A stale or missing file is a phase that did not run. */
function judge(verdict: ReadinessVerdict): 'done' | 'run' | 'stop' {
  if (verdict.state === 'done') return verdict.verified ? 'done' : 'run';
  if (verdict.state === 'repeat') return 'run';
  return verdict.reason.startsWith('stale:') || verdict.reason === 'smoke: missing' ? 'run' : 'stop';
}

/**
 * The verdict stops the chain. A file that says a command failed does so only when one of the commands that write it
 * already ran; what the application itself lacks, and the smoke, always do.
 */
function stops(verdict: ReadinessVerdict, ran: readonly string[], ...writers: string[]): boolean {
  if (judge(verdict) !== 'stop') return false;
  if (/^(smoke:|implementation\.|review\.implementation\.)/u.test(reasonOf(verdict))) return true;
  return writers.some(command => ran.includes(command));
}

function choose(view: ModuleView, ran: readonly string[]): Chosen {
  const m = view.moduleName;
  const close = (): Chosen => run('agentPlannerL4', `${m} /implemented /confirm`);

  if (!view.hasModuleDefs) {
    const request = view.request?.trim();
    return request ? run('newSolution5', `${request} /fast /rebuild all ${m}`)
      : refused(`module "${m}" does not exist and there is no request`);
  }
  // `/implemented` does not close an older version while a change is open.
  if (view.pendingConfirmed.length && !view.change) return close();
  if (view.change) return openChange(m, view.change, ran) ?? close();
  if (!view.creation) return run('agentPlannerL4', m);
  if (!view.l2DefsFinished) return run('agentDefsL2', m);
  if (!view.l1Defs.finished) return l1Defs(m, view.l1Defs);
  const turnOpen = !view.automaticUsed && !view.materialized;
  if (turnOpen && view.hasNotebook) return run('agentImproveSolution', JSON.stringify({ moduleName: m, mode: 'notes' }));
  if (turnOpen && view.hasEligibleMust) return run('agentNewReleasePrompt', JSON.stringify({ moduleName: m, improve: 'must' }));

  const l2 = view.l2Materialized;
  if (l2 !== 'finished') {
    const materialize = run('agentMaterializeL2', m);
    if (stops(l2, ran, commandOf(materialize))) return refused(`materialize L2: ${reasonOf(l2)}`);
    if (judge(l2) !== 'done') return materialize;
  }
  const l1 = view.l1Materialized;
  if (l1 !== 'finished') {
    const materialize = run('agentMaterializeL1', JSON.stringify({ scope: m }));
    const report = run('agentMaterializeL1', JSON.stringify({ report: true, scope: m }));
    // Both commands write the same report.
    if (stops(l1.materialize, ran, commandOf(materialize), commandOf(report))) return refused(`materialize L1: ${reasonOf(l1.materialize)}`);
    if (judge(l1.materialize) !== 'done') return materialize;
    if (judge(l1.smoke) === 'stop') return refused(reasonOf(l1.smoke));
    if (judge(l1.smoke) === 'run') return smoke(l1SmokeCommand(view.project, m));
    return report;
  }
  const { open, missing, failed } = view.creation;
  if (open) return missing.length ? refused(`the creation cannot be closed: ${missing.join('; ')}`) : close();
  return { kind: 'done', failed };
}

function reasonOf(verdict: ReadinessVerdict): string {
  return verdict.state === 'done' ? '' : verdict.reason;
}

/** Null when every command of the application is done: what is left is to confirm it. */
function openChange(m: string, change: OpenChange, ran: readonly string[]): Chosen | null {
  switch (change.state) {
    case 'stopped': return refused(change.reason);
    case 'toReview': return run('agentReviewSolution', m);
    case 'reviewed': return change.hasEffort ? run('agentPlannerL4', `${m} /adopt`)
      : run('agentPlannerL4', `${m} /candidate ${change.outputRoot}`);
    case 'adopted': return run('agentPlannerL4', `${m} /apply`);
    case 'applied': return implementation(change.commands, ran);
  }
}

function implementation(commands: ImplementationItem[], ran: readonly string[]): Chosen | null {
  if (!commands.length) return refused('the applied change has no command to run');
  const unresolved = commands.find(item => item.phase === 'failed' || item.phase === 'running');
  if (unresolved) return refused(`phase ${unresolved.phase}: ${unresolved.ref.command}`);
  for (const { ref, phase, readiness } of commands) {
    if (phase === 'done') continue;
    const verdict = judge(readiness);
    if (verdict === 'done') continue;
    if (stops(readiness, ran, ref.command)) return refused(`${ref.command}: ${reasonOf(readiness)}`);
    if (ref.agent === 'cli') return smoke(ref.command);
    return { kind: 'command', agent: ref.agent, command: ref.command, system: false, resumes: ref.command.endsWith(' /stage newRelease') };
  }
  return null;
}

function l1Defs(m: string, defs: L1Defs): Chosen {
  const rebuild = (resumes = false): Chosen => run('agentDefsL1', `/rebuild ${m}`, resumes);
  if (!defs.stages) {
    return defs.assembly ? refused('L1 defs: assembly.defs.ts exists, the agent folder has no stages.json') : rebuild();
  }
  for (let n = 1; n <= 6; n++) {
    const stage = defs.stages.find(item => item.n === n);
    if (stage && stage.complete !== false && !stage.stale) continue;
    const resumes = stage?.complete === false;
    return n === 1 ? rebuild(resumes) : run('agentDefsL1', `/stage ${m} ${n}`, resumes);
  }
  const names = defs.notGenerated.map(item => `${item.name}: ${item.reason}`).join('; ');
  return refused(`L1 defs: stage 6 is complete and the agent folder is still there. ${names}`.trim());
}
