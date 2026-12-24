/// <mls fileReference="_102035_/l2/agentPlannerL4/steps/l4files/conversation.ts" enhancement="_blank"/>

/**
 * The files of the conversation of `/l4files`, under `l4/<module>/pool/`, and what code decides between two
 * rounds. During the rounds nothing is written outside `pool/`: the four plan files are written at the end
 * (`finish.ts`).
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
import { planBroughtEntities } from '/_102035_/l2/solution/plan/check.js';
import {
  frontendPlanFile,
  planFromScratchRefusal,
  readFrontendPlan,
  readPlanScreens,
} from '/_102035_/l2/solution/plan/files.js';
import { readL4PlanSources } from '/_102035_/l2/solution/plan/sources.js';
import {
  type PlanBackendInput,
  PlanBackendRound,
  PlanAnswer,
  PlanDoubt,
  PlanFrontendRound,
  PlanOpenFile,
  PlanPage,
} from '/_102035_/l2/solution/plan/types.js';
import type { L4DiffItem } from '/_102035_/l2/solution/poolPlan.js';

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

/**
 * The `file` a side receives, relative to `pool/`. The first round has none, except in the review of a version:
 * the screen side receives the changes of the L4 and the backend side what the screen side did with them.
 */
export function plTalkAskFile(side: PlTalkSide, round: number, version = false): string {
  const { folder, askFile } = PL_TALK_SIDES[side];
  if (round === 1 && version) return `${folder}/${side === 'l2' ? 'changes' : askFile}-1.json`;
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
export async function plL4FilesEntryRefusal(moduleName: string): Promise<string> {
  // The last file the NS5 removes. Only its presence counts: `pipeline/changes/` may stay, and nothing is read.
  if (fileExists(pipelineFile(moduleName))) {
    return `Module "${moduleName}" still has ${displayPath(pipelineFile(moduleName))}: the NS5 did not end well on it.`;
  }
  return plMissingPlannersRefusal() || planFromScratchRefusal(moduleName);
}

export function plMissingPlannersRefusal(): string {
  const missing = [PL_TALK_SIDES.l2.agentName, PL_TALK_SIDES.l1.agentName].filter(name => !plannerAgentPresent(name));
  return missing.length ? `${missing.join(' and ')} not available in this project: the plan needs both planners.` : '';
}

/**
 * Before the first round nothing of an earlier conversation may stay in `pool/`: a side that fails leaves no
 * old answer behind. The four plan files are not touched.
 */
export async function clearPlConversation(moduleName: string): Promise<void> {
  const sides: PlTalkSide[] = ['l2', 'l1'];
  const targets = sides.flatMap(side => [
    plTalkFile(moduleName, `${PL_TALK_SIDES[side].folder}-draft.json`),
    ...talkFiles(moduleName, PL_TALK_SIDES[side].folder),
  ]);
  for (const info of targets) {
    const file = indexedFile(info);
    if (!file || file.status === 'deleted') continue;
    const { deleteFile } = await import('/_102027_/l2/libStor.js');
    await deleteFile(file);
  }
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
  const wrong = value?.round !== round ? `'round' must be ${round}` : roundProblem(value, side);
  if (wrong) throw new Error(`[l4files] cannot read ${displayPath(info)}: ${wrong}.`);
  return value as unknown as T;
}

/** Only what the next round and the final write depend on; what the items say is for the check. */
function roundProblem(value: Record<string, unknown>, side: PlTalkSide): string {
  const lists = side === 'l2'
    ? ['changed', 'replies', 'warnings', 'notes']
    : ['answered', 'doubts', 'warnings', 'answers', 'tables', 'unanswered'];
  const notList = lists.find(name => !Array.isArray(value[name]));
  if (notList) return `'${notList}' is not a list`;
  if (side === 'l1') {
    return (value.answers as Partial<PlanAnswer>[]).every(answer => typeof answer?.answerId === 'string'
      && (answer.answer === 'can' || (answer.answer === 'canIf' && !!answer.condition) || (answer.answer === 'cannot' && !!answer.missing)))
      ? '' : `'answers' has an item without 'answerId' or a whole 'answer'`;
  }
  const plan = value.plan as Partial<PlanFrontendRound['plan']> | undefined;
  return typeof (plan as { frontend?: unknown })?.frontend === 'string' && Array.isArray(plan?.withoutScreen) && Array.isArray(plan?.pages)
    && plan.pages.every(page => typeof page?.pageId === 'string' && Array.isArray(page.does) && Array.isArray(page.shows))
    ? '' : `'plan' is not the whole plan of screens`;
}

/**
 * After a round of the screen side that the backend did not get yet: what the backend is asked, or null when the
 * conversation is over because only offers went, nothing was done with them and the backend left no action
 * without an answer. An action that changed and is not in `changed` is an error of the screen side. `items` is
 * given in the review of a version, whose first round compares with the `frontend.json` of the version root and
 * is always asked.
 */
export async function plBackendInput(
  moduleName: string,
  said: PlanFrontendRound,
  items?: L4DiffItem[],
): Promise<PlanBackendInput | null> {
  const { round } = said;
  const first = round === 1;
  const [before, screens, open, served, sources] = await Promise.all([
    first ? readReadyScreens(moduleName) : readPlanScreens(moduleName, round - 1).then(plan => plan.pages),
    readPlanScreens(moduleName, round),
    first ? null : readTalkJson<PlanOpenFile>(plTalkFile(moduleName, `l2/frontend20/open-${round}.json`)),
    first ? null : readPlRound<PlanBackendRound>(moduleName, 'l1', round - 1),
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
  // What has no answer opens no round by itself; with the screens back anyway, it is asked again.
  if (!first && !open?.items.length && !changed.length && !gone && !served?.unanswered.length) return null;
  const input: PlanBackendInput = first
    ? { round, changed, replies: said.replies, removed: said.removed, items: items ?? [] }
    : { round, changed, replies: said.replies };
  await writeJson(plTalkFile(moduleName, plTalkAskFile('l1', round, first)), input);
  return input;
}

async function readReadyScreens(moduleName: string): Promise<PlanPage[]> {
  const plan = await readFrontendPlan(moduleName);
  if (!plan) throw new Error(`[l4files] ${displayPath(frontendPlanFile(moduleName))} is missing: there is no plan to review.`);
  return plan.pages;
}

/**
 * What of the plan is open for the screen side, after a round of the backend: a `cannot`, a condition of the
 * screen or a doubt, of a screen action only, each whole; and the offers of every screen action.
 */
export async function plOpenActs(
  moduleName: string,
  said: PlanBackendRound,
): Promise<Pick<PlanOpenFile, 'items' | 'offers'>> {
  const screens = await readPlanScreens(moduleName, said.round);
  const onScreen = planScreenActions(screens.pages, screens.frontend);
  const doubted = new Map(said.doubts.map(doubt => [doubt.answerId, doubt]));
  const answers = said.answers.filter(answer => onScreen.has(answer.answerId));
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

/** Writes what the screen side receives in `round`. */
export async function writePlOpenRound(
  moduleName: string,
  round: number,
  open: Pick<PlanOpenFile, 'items' | 'offers'>,
): Promise<void> {
  const file: PlanOpenFile = { round, ...open };
  await writeJson(plTalkFile(moduleName, plTalkAskFile('l2', round)), file);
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
