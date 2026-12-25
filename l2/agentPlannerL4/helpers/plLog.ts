/// <mls fileReference="_102035_/l2/agentPlannerL4/helpers/plLog.ts" enhancement="_blank"/>

/**
 * The lines of the planner in `l4/<module>/log.json`: the run it opens and closes, and why a run stopped.
 * A run over a version (`/candidate`) writes no log: the log is of the ready module.
 */

import { moduleFile, readDefsJson } from '/_102035_/l2/solution/fs.js';
import { addLogLines, closeLog, openLog, type ModuleLogEntry } from '/_102035_/l2/solution/log/store.js';
import type { Ns5ModuleArtifact } from '/_102035_/l2/solution/types.js';
import { PL_AGENT_NAME, PL_L4FILES_STEP_ID } from '/_102035_/l2/agentPlannerL4/helpers/plCore.js';
import { updateStatus } from '/_102035_/l2/agentPlannerL4/helpers/plDispatch.js';

/** In the message of the step when the plan of a version does not pass the check (`finish.ts`). */
export const PL_REPROVED = 'does not pass the check';

/** Item of what is of the whole run, not of a page, an operation or a table. */
export const PL_LOG_ITEM = 'module';

export interface PlLogTexts {
  stopped: string;
  stepFailed: string;
  roundLost: string;
  pageKept: string;
  pageOut: string;
  /** A screen that stays although the plan, after what was taken out, still refuses something of it. */
  pageWrong: string;
  answerOut: string;
  rowOut: string;
  missingScreen: string;
  journeyHole: string;
  notDone: string;
  notClosed: string;
  workWithoutScreen: string;
  noPlace: string;
  searchWithoutText: string;
  /** What a version under review says first when it stops: it has no log, and the screen shows this. */
  versionReproved: string;
  versionStopped: string;
}

const TEXTS: Readonly<Record<'en' | 'pt' | 'es', PlLogTexts>> = {
  en: {
    stopped: 'The planning stopped before it ended.',
    stepFailed: 'A step of the planning failed: that part of the plan was not made.',
    roundLost: 'The last adjustments of the plan were not made: the round before was kept.',
    pageKept: 'This screen did not pass the check: the one from before was kept.',
    pageOut: 'This screen did not pass the check and is not in the plan.',
    pageWrong: 'This screen stayed in the plan with a problem.',
    answerOut: 'This action did not pass the check.',
    rowOut: 'An item of the plan did not pass the check and was left out.',
    missingScreen: 'Something the plan needs is not on any screen.',
    journeyHole: 'A step of a journey uses data the module does not have.',
    notDone: 'This could not be done.',
    notClosed: 'The version was not closed.',
    workWithoutScreen: 'A work of the day has no screen.',
    noPlace: 'Something the module can do is on no screen.',
    searchWithoutText: 'A search has no place to type.',
    versionReproved: 'The plan of this version did not pass the check, and nothing was written. The module in use stays as it is. Ask again.',
    versionStopped: 'The planning of this version stopped before it ended, and nothing was written. The module in use stays as it is. Ask again.',
  },
  pt: {
    stopped: 'O planejamento parou antes de terminar.',
    stepFailed: 'Um passo do planejamento falhou: essa parte do plano não foi feita.',
    roundLost: 'Os últimos ajustes do plano não foram feitos: ficou a rodada anterior.',
    pageKept: 'Esta tela não passou na conferência: ficou a anterior.',
    pageOut: 'Esta tela não passou na conferência e não está no plano.',
    pageWrong: 'Esta tela ficou no plano com um problema.',
    answerOut: 'Esta ação não passou na conferência.',
    rowOut: 'Um item do plano não passou na conferência e ficou de fora.',
    missingScreen: 'Algo que o plano precisa não está em nenhuma tela.',
    journeyHole: 'Um passo de uma jornada usa um dado que o módulo não tem.',
    notDone: 'Isto não pôde ser feito.',
    notClosed: 'A versão não foi fechada.',
    workWithoutScreen: 'Um trabalho do dia ficou sem tela.',
    noPlace: 'Algo que o módulo sabe fazer não está em nenhuma tela.',
    searchWithoutText: 'Uma busca não tem onde digitar.',
    versionReproved: 'O plano desta versão não passou na conferência, e nada foi gravado. O módulo em uso continua como está. Peça de novo.',
    versionStopped: 'O planejamento desta versão parou antes de terminar, e nada foi gravado. O módulo em uso continua como está. Peça de novo.',
  },
  es: {
    stopped: 'La planificación se detuvo antes de terminar.',
    stepFailed: 'Un paso de la planificación falló: esa parte del plan no se hizo.',
    roundLost: 'Los últimos ajustes del plan no se hicieron: quedó la ronda anterior.',
    pageKept: 'Esta pantalla no pasó la revisión: quedó la anterior.',
    pageOut: 'Esta pantalla no pasó la revisión y no está en el plan.',
    pageWrong: 'Esta pantalla quedó en el plan con un problema.',
    answerOut: 'Esta acción no pasó la revisión.',
    rowOut: 'Un elemento del plan no pasó la revisión y quedó fuera.',
    missingScreen: 'Algo que el plan necesita no está en ninguna pantalla.',
    journeyHole: 'Un paso de un recorrido usa un dato que el módulo no tiene.',
    notDone: 'Esto no se pudo hacer.',
    notClosed: 'La versión no se cerró.',
    workWithoutScreen: 'Un trabajo del día quedó sin pantalla.',
    noPlace: 'Algo que el módulo sabe hacer no está en ninguna pantalla.',
    searchWithoutText: 'Una búsqueda no tiene dónde escribir.',
    versionReproved: 'El plan de esta versión no pasó la revisión y no se grabó nada. El módulo en uso sigue como está. Pídalo de nuevo.',
    versionStopped: 'La planificación de esta versión se detuvo antes de terminar y no se grabó nada. El módulo en uso sigue como está. Pídalo de nuevo.',
  },
};

/** In the language of the module; English when it has none or cannot be read. */
export async function plLogTexts(moduleName: string): Promise<PlLogTexts> {
  let language = '';
  try {
    language = (await readDefsJson<Ns5ModuleArtifact>(moduleFile(moduleName)))?.userLanguage ?? '';
  } catch (error) {
    console.warn(`[agentPlannerL4] the module of ${moduleName} could not be read; its log goes in English.`, error);
  }
  const tag = language.trim().toLowerCase().split('-')[0];
  return tag === 'pt' || tag === 'es' ? TEXTS[tag] : TEXTS.en;
}

export async function addPlLogLines(moduleName: string, lines: ModuleLogEntry[]): Promise<void> {
  if (lines.length) await addLogLines(moduleFile(moduleName).project, moduleName, 'l4', lines);
}

/** One line of the run that could not do a part of its work. */
export async function plLogRunLine(
  moduleName: string,
  what: 'stopped' | 'stepFailed' | 'roundLost',
  type: ModuleLogEntry['type'],
  why: string,
  item: string = PL_LOG_ITEM,
): Promise<void> {
  const texts = await plLogTexts(moduleName);
  await addPlLogLines(moduleName, [
    { type, agent: PL_AGENT_NAME, item, what: texts[what], where: `l4/${moduleName}`, why, todo: 'again' },
  ]);
}

/**
 * Around the `beforePromptStep` of every step: opens the run on its first step, writes why it stopped, by a
 * throw or by a `failed` status, before that goes on, and closes it when it ends. A run that dies keeps its
 * `running` entry, which the next agent of the layer turns into an `abend`.
 */
export async function withPlLog(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
  run: () => Promise<mls.msg.AgentIntent[]>,
): Promise<mls.msg.AgentIntent[]> {
  const memory = context.task?.iaCompressed?.longMemory;
  const moduleName = memory?.moduleName ?? '';
  if (!moduleName) return run();
  if (memory?.candidate) return saidOfVersion(moduleName, step, run);
  const project = moduleFile(moduleName).project;
  const taskId = context.task?.PK || '';
  const planId = step.planning?.planId || '';
  const open = async (): Promise<mls.msg.AgentIntent[] | null> => {
    try {
      await openLog({
        project, moduleName, layer: 'l4', agent: PL_AGENT_NAME, taskId,
        command: `@@${PL_AGENT_NAME} ${moduleName}`,
        // The lines of `l4files` say what is wrong in the files on disk: they stay until those are written again.
        clear: planId === PL_L4FILES_STEP_ID ? [] : 'all',
      });
      return null;
    } catch (error) {
      console.error('[agentPlannerL4] the log was not opened', error);
      return [updateStatus(context, parentStep, step, hookSequential, 'failed', messageOf(error))];
    }
  };
  if (planId === PL_L4FILES_STEP_ID) {
    const refused = await open();
    if (refused) return refused;
  }
  const stop = async (why: string): Promise<string> => {
    try {
      await plLogRunLine(moduleName, 'stopped', 'error', why);
      await closeLog(project, moduleName, 'l4', taskId);
      return '';
    } catch (error) {
      console.error('[agentPlannerL4] the stop was not written in the log', error);
      return ` The log was not written: ${messageOf(error)}`;
    }
  };
  let intents: mls.msg.AgentIntent[];
  try {
    intents = await run();
  } catch (error) {
    await stop(messageOf(error));
    throw error;
  }
  const failed = intents.find((intent): intent is mls.msg.AgentIntentUpdateStatus =>
    intent.type === 'update-status' && intent.stepId === step.stepId && intent.status === 'failed');
  // `entry10` opens only when it lets the run go on: a refused invocation does not touch the log.
  if (planId === 'entry10' && !failed
    && !intents.some(intent => intent.type === 'add-step' && intent.step.planning?.planId === 'status')) {
    return await open() ?? intents;
  }
  if (failed) {
    failed.traceMsg = `${failed.traceMsg ?? ''}${await stop(failed.traceMsg ?? '')}`;
  } else if (intents.some(intent => intent.type === 'add-step'
    && [`${PL_L4FILES_STEP_ID}-done`, 'loop30-done'].includes(intent.step.planning?.planId || ''))) {
    await closeLog(project, moduleName, 'l4', taskId);
  }
  return intents;
}

/** A version writes no log: the message of the step that fails starts with what it means for who asked. */
async function saidOfVersion(
  moduleName: string, step: mls.msg.AIAgentStep, run: () => Promise<mls.msg.AgentIntent[]>,
): Promise<mls.msg.AgentIntent[]> {
  const said = async (why: string): Promise<string> => {
    const texts = await plLogTexts(moduleName);
    return `${texts[why.includes(PL_REPROVED) ? 'versionReproved' : 'versionStopped']} ${why}`;
  };
  let intents: mls.msg.AgentIntent[];
  try {
    intents = await run();
  } catch (error) {
    throw new Error(await said(messageOf(error)), { cause: error });
  }
  for (const intent of intents) {
    if (intent.type === 'update-status' && intent.stepId === step.stepId && intent.status === 'failed') {
      intent.traceMsg = await said(intent.traceMsg ?? '');
    }
  }
  return intents;
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
