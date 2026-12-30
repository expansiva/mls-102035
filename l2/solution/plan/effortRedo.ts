/// <mls fileReference="_102035_/l2/solution/plan/effortRedo.ts" enhancement="_blank"/>

/**
 * The line that says, per layer, what a version will redo. `/l4files` writes it and `/apply` reads it.
 * PURE: no `mls.*`, no I/O.
 */

import { planTexts } from '/_102035_/l2/solution/plan/marks.js';
import { planPageItem, type PlanEffortList } from '/_102035_/l2/solution/plan/types.js';

export interface PlanEffortLists {
  l2: PlanEffortList;
  l1: PlanEffortList;
}

/** Screens, then the server. An estimate is one figure for defs and code. A sum exists only when both layers have one. */
export function effortRedoText(lists: PlanEffortLists, userLanguage: string): string {
  const texts = planTexts(userLanguage);
  const parts = (['l2', 'l1'] as const).map(side => layerLine(texts, side, lists[side]));
  const screens = lists.l2.estimate;
  const server = lists.l1.estimate;
  if (screens && server) {
    parts.push(fill(texts.estimatedSum, figures({ usd: screens.usd + server.usd, minutes: screens.minutes + server.minutes })));
  }
  const testFile = lists.l2.testFile ?? lists.l1.testFile;
  if (testFile) {
    const left = [...(lists.l2.testFile?.left ?? []), ...(lists.l1.testFile?.left ?? [])];
    parts.push(fill(texts.testLeft, { path: testFile.path, left: left.join(', ') || texts.nothingLeft }));
  }
  return `${parts.join('. ')}.`;
}

function figures({ usd, minutes }: { usd: number; minutes: number }): { usd: string; minutes: number } {
  return { usd: usd.toFixed(2), minutes: Math.round(minutes * 10) / 10 };
}

function layerLine(texts: ReturnType<typeof planTexts>, side: 'l2' | 'l1', list: PlanEffortList): string {
  // The screens are the pages that stay: the menu, the registers and what left are not counted.
  const screens = list.items.filter(item => item.item.startsWith(planPageItem('')) && item.do !== 'remove').length;
  const what = list.all
    ? (side === 'l2' ? fill(texts.everyScreen, { n: screens }) : texts.wholeServer)
    : (list.items.map(item => item.item).join(', ') || texts.nothingLeft);
  const estimate = list.estimate ? `, ${fill(texts.estimated, figures(list.estimate))}` : '';
  return `${texts.effortSide[side]}: ${what}${estimate}`;
}

function fill(text: string, values: Record<string, string | number>): string {
  return Object.entries(values).reduce((line, [key, value]) => line.replaceAll(`{${key}}`, String(value)), text);
}
