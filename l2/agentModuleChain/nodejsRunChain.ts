/// <mls fileReference="_102035_/l2/agentModuleChain/nodejsRunChain.ts" enhancement="_blank" />

/**
 * The chain from the command line. From `mls-base`:
 * `npx tsx --import ./test/register-hooks.mjs mls-102035/l2/agentModuleChain/nodejsRunChain.ts <module> --project <id>
 * [--request "<text>"] [--thread <id>] [--max-cost <usd>] [--max-steps <n>]`.
 * It sends the conductor with `collabmsg`, runs the smoke when the conductor stops at it, and sends the conductor again.
 * `--max-cost` and `--max-steps` hold for each task, not for the chain; the sum of the cost is shown at the end.
 */

import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { moduleTokenOk } from '/_102035_/l2/agentPlannerL4/helpers/plCore.js';
import { l1SmokeCommand } from '/_102035_/l2/solution/candidate/moduleImplementation.js';

export interface SendAnswer {
  exit: number;
  output: string;
  /** Status of the conductor's task; '' when no task record came. */
  status: string;
  /** The last result of the conductor's task: `done:`, `system:`, `refused:` or `failed:`. */
  final: string;
}

export interface RunChainDependencies {
  send: (content: string) => SendAnswer | Promise<SendAnswer>;
  system: (argv: string[]) => { exit: number; output: string };
  log: (text: string) => void;
}

export interface RunChainInput {
  project: number;
  moduleName: string;
  request?: string;
}

export interface RunChainOutcome {
  ok: boolean;
  text: string;
  /** Sum of the cost of the commands the chain ran. */
  totalCost: number;
}

/** The only command of the system this script runs: the smoke of the module asked, built here. Null for any other text. */
export function smokeArgs(project: number, moduleName: string, offered: unknown): string[] | null {
  if (!moduleTokenOk(moduleName) || !Number.isSafeInteger(project) || project <= 0) return null;
  const expected = l1SmokeCommand(project, moduleName);
  return offered === expected ? expected.split(' ') : null;
}

function parseFinal(final: string): { kind: string; data: { command?: unknown; totalCost?: unknown } } | null {
  const match = /^(done|system|refused|failed): (\{.*\})$/su.exec(final);
  if (!match) return null;
  try {
    return { kind: match[1], data: JSON.parse(match[2]) as { command?: unknown; totalCost?: unknown } };
  } catch (error) {
    console.error('[runChain] the result of the conductor is not JSON', error);
    return null;
  }
}

export async function runChain(input: RunChainInput, dependencies: RunChainDependencies): Promise<RunChainOutcome> {
  const content = `@@agentModuleChain ${JSON.stringify({ moduleName: input.moduleName, ...(input.request ? { request: input.request } : {}) })}`;
  let cost = 0;
  const end = (ok: boolean, text: string): RunChainOutcome => ({ ok, text, totalCost: Math.round(cost * 1e6) / 1e6 });
  let smokeRan = false;
  for (;;) {
    const answer = await dependencies.send(content);
    const final = parseFinal(answer.final);
    cost += Number(final?.data.totalCost) || 0;
    if (answer.status !== 'done' || !final) {
      return end(false, `the conductor did not finish (exit ${answer.exit}, status "${answer.status}"): ${answer.output}`);
    }
    dependencies.log(answer.final);
    if (final.kind === 'done') return end(true, answer.final);
    if (final.kind !== 'system') return end(false, answer.final);
    if (smokeRan) return end(false, `the smoke ran and the chain asks for it again: ${answer.final}`);
    const argv = smokeArgs(input.project, input.moduleName, final.data.command);
    if (!argv) return end(false, `refused: not the smoke command of "${input.moduleName}": ${String(final.data.command)}`);
    const smoke = dependencies.system(argv);
    if (smoke.exit !== 0) return end(false, `failed: the smoke exited ${smoke.exit}: ${smoke.output}`);
    dependencies.log(smoke.output);
    smokeRan = true;
  }
}

interface TaskNode {
  type?: string;
  result?: unknown;
  nextSteps?: TaskNode[] | null;
  interaction?: { payload?: TaskNode[] | null } | null;
}

/** The status and the last result of the raw task record that `--task-json` writes. */
export function readTaskRecord(record: unknown): { status: string; final: string } {
  const task = record as { status?: unknown; iaCompressed?: { nextSteps?: TaskNode[] } } | null;
  let final = '';
  const walk = (steps: TaskNode[] | null | undefined): void => {
    for (const step of steps ?? []) {
      if (step.type === 'result' && /^(done|system|refused|failed): /u.test(String(step.result))) final = String(step.result);
      walk(step.nextSteps);
      walk(step.interaction?.payload);
    }
  };
  walk(task?.iaCompressed?.nextSteps);
  return { status: String(task?.status ?? ''), final };
}

function option(argv: string[], name: string): string {
  const at = argv.indexOf(name);
  return at >= 0 ? argv[at + 1] ?? '' : '';
}

async function main(argv: string[]): Promise<number> {
  const moduleName = argv[0] ?? '';
  const project = Number(option(argv, '--project'));
  if (!moduleTokenOk(moduleName) || !Number.isSafeInteger(project) || project <= 0) {
    console.error('usage: nodejsRunChain.ts <module> --project <id> [--request "<text>"] [--thread <id>] [--max-cost <usd>] [--max-steps <n>]');
    return 2;
  }
  const base = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
  const work = mkdtempSync(path.join(tmpdir(), 'chain.'));
  let sends = 0;
  const passed = ['--thread', '--max-cost', '--max-steps'].flatMap(name => option(argv, name) ? [name, option(argv, name)] : []);
  try {
    const outcome = await runChain({ project, moduleName, request: option(argv, '--request') || undefined }, {
      log: text => console.log(text),
      send: content => {
        const taskFile = path.join(work, `task-${++sends}.json`);
        const sent = spawnSync('collabmsg', ['--project', String(project), ...passed, 'send', content, '--task-json', taskFile],
          { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
        let task = { status: '', final: '' };
        try {
          task = readTaskRecord(JSON.parse(readFileSync(taskFile, 'utf8')));
        } catch (error) {
          console.error('[runChain] no task record of this send', error);
        }
        return { exit: sent.status ?? 1, output: `${sent.stdout ?? ''}${sent.stderr ?? ''}${sent.error?.message ?? ''}`, ...task };
      },
      system: command => {
        const ran = spawnSync(command[0], command.slice(1), { cwd: base, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
        return { exit: ran.status ?? 1, output: `${ran.stdout ?? ''}${ran.stderr ?? ''}${ran.error?.message ?? ''}` };
      },
    });
    console.log(outcome.text);
    console.log(`total cost of the commands: US$ ${outcome.totalCost}`);
    return outcome.ok ? 0 : 1;
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) void main(process.argv.slice(2)).then(code => process.exit(code));
