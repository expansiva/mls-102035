/// <mls fileReference="_102035_/l2/agentNewSolution5/helpers/ns5Log.ts" enhancement="_blank"/>

// l4_p4_463 s3: the lines NS5 writes in `l4/<module>/log.json`. A step that spends its retries goes on and says
// here what is missing. The items of a step are `<step>` and `<step>:<thing>`. Every sentence of `what` is here.

import { NS5_AGENT_NAME } from '/_102035_/l2/agentNewSolution5/helpers/ns5Core.js';
import { moduleFile, readDefsJson } from '/_102035_/l2/solution/fs.js';
import { addLogLines, closeLog, logPendingCount, openLog, readLog, type ModuleLogEntry } from '/_102035_/l2/solution/log/store.js';
import type { ModuleLog, ModuleLogLineType, ModuleLogTodo } from '/_102035_/l2/solution/log/types.js';
import type { Ns5ModuleArtifact } from '/_102035_/l2/solution/types.js';

export type Ns5LogStep = 'module' | 'operation' | 'journeys' | 'ontology' | 'settings' | 'register' | 'access' | 'rules' | 'workflows' | 'integration' | 'judge' | 'review' | 'assumptions' | 'onboarding' | 'finalize';

/** `missing`: nothing came out; `problem`: written with a defect; `unchecked`: a check did not run. */
export type Ns5LogWhat = 'missing' | 'problem' | 'unchecked' | 'stopped' | 'notCompiled' | 'check' | 'registry' | 'sibling' | 'undone' | 'accessClosed';

export interface Ns5LogEntry {
  item: string;
  type: ModuleLogLineType;
  what: Ns5LogWhat;
  /** What the sentence is about: an id, a file or a module. The step, when absent. */
  name?: string;
  where: string;
  why: string;
  todo: ModuleLogTodo;
}

type Language = 'en' | 'pt' | 'es';

const STEP_NAMES: Readonly<Record<Language, Record<Ns5LogStep, string>>> = {
  en: { module: 'module', operation: 'research on the request', journeys: 'journeys', ontology: 'records of the module', settings: 'register screens', register: 'register', access: 'access', rules: 'rules', workflows: 'processes', integration: 'integrations', judge: 'journey check', review: 'design review', assumptions: 'assumptions', onboarding: 'presentation of the module', finalize: 'final check' },
  pt: { module: 'módulo', operation: 'pesquisa sobre o pedido', journeys: 'jornadas', ontology: 'registros do módulo', settings: 'cadastros', register: 'cadastro', access: 'acesso', rules: 'regras', workflows: 'processos', integration: 'integrações', judge: 'conferência das jornadas', review: 'revisão do desenho', assumptions: 'suposições', onboarding: 'apresentação do módulo', finalize: 'conferência final' },
  es: { module: 'módulo', operation: 'investigación del pedido', journeys: 'recorridos', ontology: 'registros del módulo', settings: 'catálogos', register: 'catálogo', access: 'acceso', rules: 'reglas', workflows: 'procesos', integration: 'integraciones', judge: 'comprobación de los recorridos', review: 'revisión del diseño', assumptions: 'supuestos', onboarding: 'presentación del módulo', finalize: 'comprobación final' },
};

const WHAT: Readonly<Record<Language, Record<Ns5LogWhat, (name: string) => string>>> = {
  en: {
    missing: name => `Not written: ${name}.`,
    problem: name => `Written with a problem: ${name}.`,
    unchecked: name => `Not done: ${name}.`,
    stopped: name => `The generation stopped at: ${name}.`,
    notCompiled: name => `A file of the module did not pass the compiler: ${name}.`,
    check: name => `The final check found a problem in: ${name}.`,
    registry: name => `The module was not recorded in the list of the organization: ${name}.`,
    sibling: name => `The systems declared by another module could not be read: ${name}.`,
    undone: name => `A correction of the review was not applied: ${name}.`,
    accessClosed: name => `Access was taken away for safety: ${name}.`,
  },
  pt: {
    missing: name => `Não foi escrito: ${name}.`,
    problem: name => `Escrito com problema: ${name}.`,
    unchecked: name => `Não foi feito: ${name}.`,
    stopped: name => `A geração parou em: ${name}.`,
    notCompiled: name => `Um arquivo do módulo não passou na compilação: ${name}.`,
    check: name => `A conferência final achou um problema em: ${name}.`,
    registry: name => `O módulo não entrou na lista da organização: ${name}.`,
    sibling: name => `Não foi possível ler os sistemas declarados por outro módulo: ${name}.`,
    undone: name => `Uma correção da revisão não foi aplicada: ${name}.`,
    accessClosed: name => `Um acesso foi retirado por segurança: ${name}.`,
  },
  es: {
    missing: name => `No se escribió: ${name}.`,
    problem: name => `Escrito con un problema: ${name}.`,
    unchecked: name => `No se hizo: ${name}.`,
    stopped: name => `La generación se detuvo en: ${name}.`,
    notCompiled: name => `Un archivo del módulo no pasó la compilación: ${name}.`,
    check: name => `La comprobación final encontró un problema en: ${name}.`,
    registry: name => `El módulo no quedó en la lista de la organización: ${name}.`,
    sibling: name => `No se pudieron leer los sistemas declarados por otro módulo: ${name}.`,
    undone: name => `No se aplicó una corrección de la revisión: ${name}.`,
    accessClosed: name => `Se retiró un acceso por seguridad: ${name}.`,
  },
};

const PENDING: Readonly<Record<Language, (count: number) => string>> = {
  en: count => `concluded with ${count} pending ${count === 1 ? 'item' : 'items'}`,
  pt: count => `concluída com ${count} ${count === 1 ? 'pendência' : 'pendências'}`,
  es: count => `concluida con ${count} ${count === 1 ? 'pendiente' : 'pendientes'}`,
};

const WHY_LIMIT = 800;

/** A step of a review repair: its failure is undone by review72 and stops nothing. */
export function ns5InReviewRepair(prompt: unknown): boolean {
  return typeof prompt === 'string' && /"reviewOwner"\s*:/.test(prompt);
}

export function ns5LogOwns(step: Ns5LogStep, item: string): boolean {
  return item === step || item.startsWith(`${step}:`);
}

/** Marks the run as open. No line leaves: a step only replaces its lines when it concludes. */
export async function ns5LogBegin(context: mls.msg.ExecutionContext, moduleName: string): Promise<void> {
  await open(context, moduleName, []);
}

/** The lines of the step become exactly `entries`. */
export async function ns5LogConclude(
  context: mls.msg.ExecutionContext, moduleName: string, step: Ns5LogStep, entries: Ns5LogEntry[] = [], also: string[] = [],
): Promise<void> {
  const log = await readLog(project(), moduleName, 'l4');
  const stale = (log?.lines || []).filter(line => line.agent === NS5_AGENT_NAME && ns5LogOwns(step, line.item)).map(line => line.item);
  await open(context, moduleName, [...stale, ...also]);
  await ns5LogAdd(moduleName, step, entries);
}

export async function ns5LogAdd(moduleName: string, step: Ns5LogStep, entries: Ns5LogEntry[]): Promise<void> {
  if (!entries.length) return;
  const language = await moduleLanguage(moduleName);
  const lines = entries.map((entry): ModuleLogEntry => ({
    type: entry.type,
    agent: NS5_AGENT_NAME,
    item: entry.item,
    what: WHAT[language][entry.what](entry.name || STEP_NAMES[language][step]),
    where: entry.where,
    why: entry.why.length > WHY_LIMIT ? `${entry.why.slice(0, WHY_LIMIT)}…` : entry.why,
    // No `command`: redoing an L4 needs the text of the request, and a button does not have it.
    todo: entry.todo,
  }));
  await addLogLines(project(), moduleName, 'l4', lines);
}

/** One entry per gate error; the store joins the ones of the same item. */
export function ns5GateEntries(
  step: Ns5LogStep,
  issues: ReadonlyArray<{ severity: string; code: string; message: string; path?: string }>,
  where: string,
  idOf: (path: string) => string,
): Ns5LogEntry[] {
  return issues.filter(issue => issue.severity === 'error').map(issue => {
    const id = issue.path ? idOf(issue.path) : '';
    return {
      item: id ? `${step}:${id}` : step,
      type: 'error',
      what: 'problem',
      ...(id ? { name: id } : {}),
      where,
      why: `${issue.code}${issue.path ? ` ${issue.path}` : ''}: ${issue.message}`,
      todo: 'l4',
    };
  });
}

export function ns5CompileEntry(step: Ns5LogStep, where: string, errors: readonly string[] = []): Ns5LogEntry {
  return { item: `${step}:file`, type: 'error', what: 'notCompiled', name: where, where, why: errors.join('\n'), todo: 'generator' };
}

/**
 * The line of a step that stops the run, and the end of the run. It returns what to add to the trace: the
 * stop is already a failure, so a log that cannot be written is only said there.
 */
export async function ns5LogStop(
  context: mls.msg.ExecutionContext, moduleName: string, step: Ns5LogStep, reason: string,
): Promise<string> {
  if (!moduleName) return '';
  try {
    await ns5LogAdd(moduleName, step, [{
      item: step, type: 'error', what: 'stopped', where: `l4/${moduleName}/`, why: reason, todo: 'again',
    }]);
    await closeLog(project(), moduleName, 'l4', taskId(context));
    return '';
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.warn(`[agentNewSolution5] log of ${moduleName} could not be written.`, error);
    return ` (log write failed: ${message})`;
  }
}

/** True while this task has the run open in the log. */
export async function ns5LogRunning(context: mls.msg.ExecutionContext, moduleName: string): Promise<boolean> {
  const log = await readLog(project(), moduleName, 'l4');
  return !!log?.running.some(run => run.agent === NS5_AGENT_NAME && run.taskId === taskId(context));
}

/** Another module's file that cannot be read is not this module's failure. */
export function ns5SiblingEntries(step: Ns5LogStep, errors: ReadonlyArray<{ path: string; message: string }>): Ns5LogEntry[] {
  return errors.map(error => ({
    item: `${step}:sibling:${error.path.split('/')[1]}`, type: 'warning', what: 'sibling', name: error.path.split('/')[1],
    where: error.path, why: error.message, todo: 'l4',
  }));
}

/** Ends the run; returns the sentence of what stays pending, '' when nothing does. */
export async function ns5LogClose(context: mls.msg.ExecutionContext, moduleName: string): Promise<{ count: number; sentence: string }> {
  const log: ModuleLog = await closeLog(project(), moduleName, 'l4', taskId(context));
  const count = logPendingCount([log]);
  return { count, sentence: count ? PENDING[await moduleLanguage(moduleName)](count) : '' };
}

async function open(context: mls.msg.ExecutionContext, moduleName: string, clear: string[]): Promise<void> {
  await openLog({
    project: project(),
    moduleName,
    layer: 'l4',
    agent: NS5_AGENT_NAME,
    // Redoing an L4 needs the text of the request: there is nothing to send again as it is.
    command: '',
    taskId: taskId(context),
    clear,
  });
}

/** In the language of the module; English when it has none or cannot be read. */
async function moduleLanguage(moduleName: string): Promise<Language> {
  let language = '';
  try {
    language = (await readDefsJson<Ns5ModuleArtifact>(moduleFile(moduleName)))?.userLanguage || '';
  } catch (error) {
    console.warn(`[agentNewSolution5] module.defs.ts of ${moduleName} could not be read; the log goes in English.`, error);
  }
  const tag = language.trim().toLowerCase().split('-')[0];
  return tag === 'pt' || tag === 'es' ? tag : 'en';
}

function project(): number {
  return mls.actualProject || 0;
}

function taskId(context: mls.msg.ExecutionContext): string {
  return context.task?.PK || '';
}
