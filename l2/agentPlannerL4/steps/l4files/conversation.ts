/// <mls fileReference="_102035_/l2/agentPlannerL4/steps/l4files/conversation.ts" enhancement="_blank"/>

/**
 * The files of the conversation of `/l4files`, under `l4/<module>/pool/`, and what code decides between two
 * rounds. The pool only talks: the decision stays in the `tobe_` files, written by each side.
 */

import {
  displayPath,
  fileExists,
  hostRemoveDir,
  indexedFile,
  moduleFile,
  moduleFolder,
  pipelineFile,
  readSourceText,
  writeJson,
  type Ns5FileInfo,
} from '/_102035_/l2/solution/fs.js';
import { plannerAgentPresent } from '/_102035_/l2/agentPlannerL4/helpers/plCore.js';
import { changedPlanActions, planScreenActions } from '/_102035_/l2/solution/plan/changed.js';
import { checkBackendPlan, planBroughtEntities } from '/_102035_/l2/solution/plan/check.js';
import {
  backendPlanFile,
  frontendPlanFile,
  readBackendPlan,
  readFrontendPlan,
  tobeBackendPlanFile,
  tobeFrontendPlanFile,
  writeBackendPlan,
  writeFrontendPlan,
} from '/_102035_/l2/solution/plan/files.js';
import {
  readMarkedBackend,
  readMarkedFrontend,
  readyAnswers,
} from '/_102035_/l2/agentPlannerL4/steps/l4files/markedFiles.js';
import { effectiveBackend, effectiveFrontend } from '/_102035_/l2/solution/plan/marks.js';
import { readL4PlanSources } from '/_102035_/l2/solution/plan/sources.js';
import {
  BACKEND_PLAN_SCHEMA_VERSION,
  FRONTEND_PLAN_SCHEMA_VERSION,
  type PlanBackendInput,
  PlanBackendRound,
  PlanAnswer,
  PlanDoubt,
  PlanFrontendRound,
  PlanOpenFile,
  PlanPageDraft,
} from '/_102035_/l2/solution/plan/types.js';

export type PlTalkSide = 'l2' | 'l1';

export const PL_TALK_MAX_ROUND = 3;

export const PL_TALK_SIDES = {
  l2: { agentName: 'agentPlannerL2', planId: 'frontend20', folder: 'l2/frontend20', askFile: 'open' },
  l1: { agentName: 'agentPlannerL1', planId: 'answer20', folder: 'l1/answer20', askFile: 'input' },
} as const;

export function plTalkPlanId(side: PlTalkSide, round: number): string {
  const { planId } = PL_TALK_SIDES[side];
  return round > 1 ? `${planId}-${round}` : planId;
}

/** The `file` a side receives, relative to `pool/`. The first round has none. */
export function plTalkAskFile(side: PlTalkSide, round: number): string {
  const { folder, askFile } = PL_TALK_SIDES[side];
  return round > 1 ? `${folder}/${askFile}-${round}.json` : '';
}

/** `path` is relative to `l4/<module>/pool/`. */
export function plTalkFile(moduleName: string, path: string): Ns5FileInfo {
  const parts = `${moduleFolder(moduleName)}/pool/${path}`.split('/');
  const name = parts.pop() ?? '';
  const dot = name.lastIndexOf('.');
  return {
    project: moduleFile(moduleName).project,
    level: 4,
    folder: parts.join('/'),
    shortName: name.slice(0, dot),
    extension: name.slice(dot),
  };
}

/** Why `/l4files` cannot start on this module; '' when it can. Nothing is touched before this. */
export async function plL4FilesEntryRefusal(moduleName: string, answersOnly: boolean): Promise<string> {
  // The last file the NS5 removes. Only its presence counts: `pipeline/changes/` may stay, and nothing is read.
  if (fileExists(pipelineFile(moduleName))) {
    return `Module "${moduleName}" still has ${displayPath(pipelineFile(moduleName))}: the NS5 did not end well on it.`;
  }
  const missing = [PL_TALK_SIDES.l2.agentName, PL_TALK_SIDES.l1.agentName].filter(name => !plannerAgentPresent(name));
  if (missing.length) return `${missing.join(' and ')} not available in this project: the plan needs both planners.`;
  if (answersOnly) {
    return await readMarkedFrontend(moduleName)
      ? ''
      : `/answers needs ${displayPath(tobeFrontendPlanFile(moduleName))}: run @@agentPlannerL4 ${moduleName} /l4files first.`;
  }
  // An empty ready file is what a new module has; planning over ready screens would be a revision.
  return (await readFrontendPlan(moduleName))?.pages.length
    ? `${displayPath(frontendPlanFile(moduleName))} has ready screens: planning over them is a revision, which /l4files does not do yet.`
    : '';
}

/**
 * Before the first round nothing of an earlier conversation may stay: a side that fails leaves no old answer
 * behind. With `answersOnly`, only what is of the backend side goes.
 */
export async function clearPlConversation(moduleName: string, answersOnly: boolean): Promise<void> {
  const sides: PlTalkSide[] = answersOnly ? ['l1'] : ['l2', 'l1'];
  // An empty ready file goes too: during the conversation its presence says there is something ready, to the
  // planners and to the plan files. `writeMissingReadyPlans` puts it back. One with an item never goes.
  const [screens, backend] = await Promise.all([
    answersOnly ? null : readFrontendPlan(moduleName),
    readBackendPlan(moduleName),
  ]);
  const targets = [
    ...screens && !screens.pages.length ? [frontendPlanFile(moduleName)] : [],
    ...backend && !backend.operations.length && !backend.tables.length ? [backendPlanFile(moduleName)] : [],
    tobeBackendPlanFile(moduleName),
    ...answersOnly ? [] : [tobeFrontendPlanFile(moduleName)],
    ...sides.flatMap(side => [
      plTalkFile(moduleName, `${PL_TALK_SIDES[side].folder}-draft.json`),
      ...talkFiles(moduleName, PL_TALK_SIDES[side].folder),
    ]),
  ];
  for (const info of targets) {
    const file = indexedFile(info);
    if (!file || file.status === 'deleted') continue;
    const { deleteFile } = await import('/_102027_/l2/libStor.js');
    await deleteFile(file);
  }
}

/**
 * A conversation that did not fail leaves the four files on disk: a ready file that does not exist is written
 * empty, and one that exists is left as it is.
 */
export async function writeMissingReadyPlans(moduleName: string): Promise<void> {
  if (!await readFrontendPlan(moduleName)) {
    const tobe = await readMarkedFrontend(moduleName);
    if (tobe) {
      await writeFrontendPlan({
        schemaVersion: FRONTEND_PLAN_SCHEMA_VERSION, moduleName, frontend: tobe.frontend, pages: [], withoutScreen: [],
      });
    }
  }
  if (!await readBackendPlan(moduleName)) {
    await writeBackendPlan({ schemaVersion: BACKEND_PLAN_SCHEMA_VERSION, moduleName, operations: [], tables: [] });
  }
}

/**
 * The `answerId` that ask for an answer and have none, over the whole plan (ready and pending: an answer equal
 * to the ready one does not enter the `tobe_`). `cannot` and `canIf` are answers. An action that changed,
 * failed and has an old ready answer does not show here.
 */
export async function plUnanswered(moduleName: string): Promise<string[]> {
  const [screens, ready, tobe, sources] = await Promise.all([
    readScreens(moduleName),
    readBackendPlan(moduleName),
    readMarkedBackend(moduleName),
    readL4PlanSources(moduleName),
  ]);
  const { answers } = effectiveBackend(readyAnswers(ready), tobe);
  return checkBackendPlan({ ...screens, answers }, sources)
    .filter(item => item.code === 'L4PLAN_UNANSWERED')
    .map(item => item.where.slice('answers['.length, -1));
}

/**
 * The conversation ended well: every file of `pool/` of the module goes, and the folder where the program can
 * remove one. Returns what could not be removed; empty when nothing stayed.
 */
export async function removePlPool(moduleName: string): Promise<string[]> {
  const project = moduleFile(moduleName).project;
  const folder = `${moduleFolder(moduleName)}/pool`;
  const files = Object.values(mls.stor.files as Record<string, mls.stor.IFileInfo | undefined>).filter(
    (file): file is mls.stor.IFileInfo => !!file && file.project === project && Number(file.level) === 4
      && file.status !== 'deleted' && (file.folder === folder || String(file.folder || '').startsWith(`${folder}/`)),
  );
  const stayed: string[] = [];
  for (const file of files) {
    try {
      const { deleteFile } = await import('/_102027_/l2/libStor.js');
      await deleteFile(file);
    } catch {
      stayed.push(displayPath({ project, level: 4, folder: String(file.folder), shortName: String(file.shortName), extension: String(file.extension) }));
    }
  }
  const removeDir = hostRemoveDir();
  if (stayed.length || !removeDir) return stayed;
  try {
    return await removeDir(project, 4, folder);
  } catch (error) {
    return [`${folder} (${error instanceof Error ? error.message : String(error)})`];
  }
}

/**
 * `round-<n>.json` of a side: the last file it writes, so it is what says the round is over. Null when it is
 * not there; one that does not read as round `n` is an error.
 */
export async function readPlRound<T extends PlanFrontendRound | PlanBackendRound>(
  moduleName: string,
  side: PlTalkSide,
  round: number,
): Promise<T | null> {
  const info = plTalkFile(moduleName, `${PL_TALK_SIDES[side].folder}/round-${round}.json`);
  if (!fileExists(info)) return null;
  const value = await readTalkJson<Record<string, unknown>>(info);
  const lists = side === 'l2' ? ['changed', 'replies', 'warnings'] : ['answered', 'doubts', 'warnings'];
  const notList = lists.find(name => !Array.isArray(value?.[name]));
  const wrong = value?.round !== round ? `'round' must be ${round}` : notList ? `'${notList}' is not a list` : '';
  if (wrong) throw new Error(`[l4files] cannot read ${displayPath(info)}: ${wrong}.`);
  return value as unknown as T;
}

/**
 * After the second or third round of the screen side: what the backend is asked, or null when the
 * conversation is over because only offers went and nothing was done with them. An action that changed and
 * is not in `changed` is an error of the screen side.
 */
export async function plBackendInput(moduleName: string, said: PlanFrontendRound): Promise<PlanBackendInput | null> {
  const { round } = said;
  const [before, screens, open, sources] = await Promise.all([
    readTalkJson<PlanPageDraft[]>(plTalkFile(moduleName, `l2/frontend20/before-${round}.json`)),
    readScreens(moduleName),
    readTalkJson<PlanOpenFile>(plTalkFile(moduleName, `l2/frontend20/open-${round}.json`)),
    readL4PlanSources(moduleName),
  ]);
  const unlisted = changedPlanActions(before, screens.pages, screens.frontend, planBroughtEntities(sources))
    .filter(answerId => !said.changed.includes(answerId));
  if (unlisted.length) {
    throw new Error(`[l4files] agentPlannerL2 round ${round} changed actions it did not list in 'changed': ${unlisted.join(', ')}.`);
  }
  const changed = [...new Set(said.changed)];
  const now = planScreenActions(screens.pages, screens.frontend);
  const gone = [...planScreenActions(before, screens.frontend).keys()].some(answerId => !now.has(answerId));
  if (!open.items.length && !changed.length && !gone) return null;
  const input: PlanBackendInput = { round, changed, replies: said.replies };
  await writeJson(plTalkFile(moduleName, plTalkAskFile('l1', round)), input);
  return input;
}

/**
 * What of the plan is open for the screen side, after a round of the backend: a `cannot`, a condition of the
 * screen or a doubt, of a screen action only, each whole; and the offers of every screen action.
 */
export async function plOpenActs(
  moduleName: string,
  doubts: readonly PlanDoubt[],
): Promise<Pick<PlanOpenFile, 'items' | 'offers'>> {
  const [screens, ready, tobe] = await Promise.all([
    readScreens(moduleName),
    readBackendPlan(moduleName),
    readMarkedBackend(moduleName),
  ]);
  const onScreen = planScreenActions(screens.pages, screens.frontend);
  const doubted = new Map(doubts.map(doubt => [doubt.answerId, doubt]));
  const answers = effectiveBackend(readyAnswers(ready), tobe).answers.filter(answer => onScreen.has(answer.answerId));
  return {
    items: answers.flatMap<PlanAnswer | PlanDoubt>(answer => {
      const doubt = doubted.get(answer.answerId);
      if (doubt) return [doubt];
      const open = answer.answer === 'cannot' || (answer.answer === 'canIf' && answer.condition.owner === 'screen');
      return open ? [answer] : [];
    }),
    offers: answers.flatMap(answer => (answer.offers ?? []).map(({ text, basis }) => ({ answerId: answer.answerId, text, basis }))),
  };
}

/** Writes what the screen side receives in `round`, and keeps the plan as it was to compare with its answer. */
export async function writePlOpenRound(
  moduleName: string,
  round: number,
  open: Pick<PlanOpenFile, 'items' | 'offers'>,
): Promise<void> {
  const file: PlanOpenFile = { round, ...open };
  await writeJson(plTalkFile(moduleName, `l2/frontend20/before-${round}.json`), (await readScreens(moduleName)).pages);
  await writeJson(plTalkFile(moduleName, plTalkAskFile('l2', round)), file);
}

/** The whole plan of screens, ready and pending. */
async function readScreens(moduleName: string): Promise<{ frontend: string; pages: PlanPageDraft[] }> {
  const [ready, tobe] = await Promise.all([readFrontendPlan(moduleName), readMarkedFrontend(moduleName)]);
  const frontend = tobe?.frontend ?? ready?.frontend;
  if (!frontend) {
    throw new Error(`[l4files] ${moduleName} has no tobe_frontend.json nor frontend.json.`);
  }
  return { frontend, pages: effectiveFrontend(ready, tobe).pages.map(({ contract: _contract, ...page }) => page) };
}

async function readTalkJson<T>(info: Ns5FileInfo): Promise<T> {
  const source = await readSourceText(info);
  try {
    return JSON.parse(source) as T;
  } catch (error) {
    throw new Error(`[l4files] cannot read ${displayPath(info)}: ${error instanceof Error ? error.message : String(error)}.`);
  }
}

function talkFiles(moduleName: string, folder: string): Ns5FileInfo[] {
  const project = moduleFile(moduleName).project;
  const wanted = `${moduleFolder(moduleName)}/pool/${folder}`;
  return Object.values(mls.stor.files as Record<string, mls.stor.IFileInfo | undefined>).flatMap(file =>
    file && file.project === project && Number(file.level) === 4 && String(file.folder || '') === wanted
      ? [{ project, level: 4, folder: wanted, shortName: String(file.shortName), extension: String(file.extension || '') }]
      : []);
}
