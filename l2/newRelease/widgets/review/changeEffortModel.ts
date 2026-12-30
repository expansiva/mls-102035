/// <mls fileReference="_102035_/l2/newRelease/widgets/review/changeEffortModel.ts" enhancement="_blank" />

import type { ReviewArtifactRead } from '/_102035_/l2/newRelease/helpers/backendReader.js';
import type { ChangeEffortFile, EffortAnswer, L4DiffItem } from '/_102035_/l2/solution/poolPlan.js';
import type { PlanEffortItem, PlanEffortList } from '/_102035_/l2/solution/plan/types.js';
import { validateChangeEffort } from '/_102035_/l2/solution/gates/changeEffort/gate.js';

export interface ChangeEffortViewItem {
  item: Pick<L4DiffItem, 'kind' | 'op' | 'entity'> & { id: L4DiffItem['changeId'] };
  answers: EffortAnswer[];
}

export interface ChangeEffortListItem extends Pick<PlanEffortItem, 'item' | 'do'> {
  name: string;
  reasons: ChangeEffortViewItem['item'][];
}

export interface ChangeEffortListSide extends Pick<PlanEffortList, 'all' | 'estimate' | 'testFile'> {
  items: ChangeEffortListItem[];
}

export interface ChangeEffortListsView { l2: ChangeEffortListSide; l1: ChangeEffortListSide }

export type ChangeEffortView = {
  kind: 'ready';
  errorCode: '';
  status: ChangeEffortFile['status'];
  items: ChangeEffortViewItem[];
  merged: ChangeEffortFile['merged'];
  untouched: ChangeEffortFile['untouched'];
  lists?: ChangeEffortListsView;
} | {
  kind: 'missing' | 'invalid';
  errorCode: '' | 'review.effort.invalid';
  status: '';
  items: ChangeEffortViewItem[];
  merged: null;
  untouched: null;
};

function projectList(list: PlanEffortList, changes: ChangeEffortViewItem[], pageTitles: Readonly<Record<string, string>>): ChangeEffortListSide {
  const byReason = new Map(changes.map(({ item }) => [`${item.op} ${item.id}`, item]));
  return {
    all: list.all,
    items: list.items.map(row => {
      const pageId = row.item.startsWith('page:') ? row.item.slice('page:'.length) : '';
      const reasons = row.why.split('; ').flatMap(reason => {
        const item = byReason.get(reason);
        return item ? [item] : [];
      });
      return { item: row.item, do: row.do, name: pageId ? pageTitles[pageId] || pageId : row.item, reasons };
    }),
    ...(list.estimate ? { estimate: list.estimate } : {}),
    ...(list.testFile ? { testFile: list.testFile } : {}),
  };
}

export function buildChangeEffortView(read: ReviewArtifactRead, pageTitles: Readonly<Record<string, string>> = {}): ChangeEffortView {
  const empty = { status: '' as const, items: [], merged: null, untouched: null };
  if (read.status === 'missing') return { ...empty, kind: 'missing', errorCode: '' };
  const result = read.status === 'ok' ? validateChangeEffort(read.value) : null;
  if (!result?.ok) return { ...empty, kind: 'invalid', errorCode: 'review.effort.invalid' };
  const file = result.file;
  const items = file.request.items.map(item => ({
    item: { kind: item.kind, op: item.op, entity: item.entity, id: item.changeId },
    answers: file.perItem.filter(row => row.item === item.changeId).flatMap(row => row.answers),
  }));
  return {
    kind: 'ready', errorCode: '', status: file.status,
    items,
    merged: file.merged,
    untouched: file.untouched,
    ...(file.lists ? { lists: {
      l2: projectList(file.lists.l2, items, pageTitles),
      l1: projectList(file.lists.l1, items, pageTitles),
    } } : {}),
  };
}
