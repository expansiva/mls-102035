/// <mls fileReference="_102035_/l2/solution/plan/registerAccess.ts" enhancement="_blank"/>

/**
 * What the access of the L4 lets the keeper of a register see. NS5 and the plan read the grants with these,
 * so they never disagree. The grants given are those of one actor.
 * PURE.
 */

export interface PlanRegisterGrant {
  entityRefs: readonly string[];
  dataScope?: { mode?: string };
  disclosure?: { mode?: string; allowedFields?: readonly string[]; deniedFields?: readonly string[] };
}

export type PlanRegisterSight = 'shown' | 'hidden' | 'denied';

/** The grants of the record that show records: totals and summaries do not count. */
export function planRegisterGrants<Grant extends PlanRegisterGrant>(grants: readonly Grant[], entityId: string): Grant[] {
  return grants.filter(grant => grant.entityRefs.includes(entityId) && !!grant.dataScope?.mode
    && grant.disclosure?.mode !== 'aggregateOnly' && grant.disclosure?.mode !== 'summaryOnly');
}

/**
 * A register reads and writes every record of the organization: at least one grant that counts, and every one
 * that counts is of the organization. A narrower scope beside it says the keeper does not see them all.
 */
export function planRegisterOpen(counting: readonly PlanRegisterGrant[]): boolean {
  return counting.length > 0 && counting.every(grant => grant.dataScope?.mode === 'organization');
}

/**
 * A path is `<Entity>.<path>`; an item covers itself and what is under it. Denied by any grant is denied;
 * shown by any is shown. An `allowedFields` list with no field of the record restricts nothing of it.
 */
export function planRegisterSight(counting: readonly PlanRegisterGrant[], entityId: string, path: string): PlanRegisterSight {
  const covers = (item: string) => item === path || path.startsWith(`${item}.`);
  if (counting.some(grant => grant.disclosure?.deniedFields?.some(covers))) return 'denied';
  const shows = counting.some(grant => {
    if (grant.disclosure?.mode !== 'fieldsOnly') return true;
    const allowed = (grant.disclosure.allowedFields ?? [])
      .filter(item => item === entityId || item.startsWith(`${entityId}.`));
    return !allowed.length || allowed.some(covers);
  });
  return shows ? 'shown' : 'hidden';
}
