/// <mls fileReference="_102035_/l2/solution/workflowTasksBench.ts" enhancement="_blank"/>
/**
 * Bench fora da suíte (l4_p4_338 s2). Lê o `workflows.defs.ts` do L4 de cada módulo de `mls-102047/l4` pelo leitor único
 * e imprime problemas, contagem por `kind` e todas as tarefas automáticas com todas as entradas de efeito (as de mais de uma entrada marcadas).
 * Só lê. Uso (cwd: mls-102035; importa por alias, logo com os hooks do mls-base):
 *   TSX_TSCONFIG_PATH=<mls-base>/test/tsconfig.runtime.json <mls-base>/node_modules/.bin/tsx --import <mls-base>/test/register-hooks.mjs --import <mls-base>/test/setup-l2.ts l2/solution/workflowTasksBench.ts
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseNs4ClassicDefsSource } from '/_102035_/l2/solution/helpers/ns4ClassicDefs.js';
import { readNs5WorkflowTasks } from '/_102035_/l2/solution/workflowTasks.js';

const here = dirname(fileURLToPath(import.meta.url));
const l4Root = join(here, '..', '..', '..', 'mls-102047', 'l4');

function main(): void {
  const total: Record<string, number> = {};
  const triggers: Record<string, number> = {};
  let functionCount = 0;
  let decisionCount = 0;
  let problemCount = 0;
  let taskCount = 0;
  const modules = readdirSync(l4Root, { withFileTypes: true })
    .filter(entry => entry.isDirectory() && existsSync(join(l4Root, entry.name, 'workflows.defs.ts')))
    .map(entry => entry.name)
    .sort();
  console.log(`${modules.length} modules`);
  const wide: string[] = [];
  for (const moduleName of modules) {
    const source = readFileSync(join(l4Root, moduleName, 'workflows.defs.ts'), 'utf8');
    const read = readNs5WorkflowTasks(parseNs4ClassicDefsSource<unknown>(source));
    if (!read.ok) {
      problemCount += read.problems.length;
      console.log(`${moduleName}\t${read.problems.length} problem(s)`);
      for (const problem of read.problems) console.log(`   ${problem.path}\t${problem.message}`);
      continue;
    }
    const kinds: Record<string, number> = {};
    decisionCount += read.file.journeyDecisions.length;
    for (const process of read.file.processes) {
      triggers[process.trigger.kind] = (triggers[process.trigger.kind] ?? 0) + 1;
      functionCount += process.functions?.length ?? 0;
      for (const task of process.tasks) {
        kinds[task.kind] = (kinds[task.kind] ?? 0) + 1;
        total[task.kind] = (total[task.kind] ?? 0) + 1;
        taskCount += 1;
        if (task.kind === 'mechanical' || task.kind === 'llm') {
          const mark = task.entityEffects.length > 1 ? 'MULTI' : 'one';
          wide.push(`${moduleName}\t${process.processId}.${task.taskId}\t${mark}\t${task.entityEffects.map(entry => `${entry.entityId}[${entry.effects.join(',')}]`).join(' ')}`);
        }
      }
    }
    console.log(`${moduleName}\t0 problem(s)\t${JSON.stringify(kinds)}`);
  }
  console.log(`TOTAL\t${problemCount} problem(s)\t${taskCount} task(s)\t${JSON.stringify(total)}`);
  console.log(`triggers\t${Object.values(triggers).reduce((a, b) => a + b, 0)}\t${JSON.stringify(triggers)}\tfunctions ${functionCount}\tjourneyDecisions ${decisionCount}`);
  console.log('automatic tasks (mechanical and llm), every entityEffects entry:');
  for (const line of wide) console.log(`   ${line}`);
}

main();
