/// <mls fileReference="_102035_/l2/solution/plan/capabilities.ts" enhancement="_blank"/>

/**
 * Which capabilities of an entity need a place in the plan. The list is of the ones that only read or are the
 * engine's own: anything else, including an id the catalog does not have yet, needs a place.
 */

const READ_ONLY_PREFIXES = ['read.', 'locate.', 'aggregate.'] as const;

const READ_ONLY_IDS: ReadonlySet<string> = new Set([
  'count',
  'listByForeignKey',
  'listLinks',
  'uniqueKey',
  'transaction',
  'sequence.next',
  'audit',
  'statusHistory.read',
  'rebuild',
  'config.kv',
  'accessRequest.read',
]);

/** The generic capability is not an address: the entity's transitions are what a plan cites. */
export const GENERIC_TRANSITION_CAPABILITY = 'transition';

export function isReadOnlyCapability(capabilityId: string): boolean {
  return READ_ONLY_IDS.has(capabilityId) || READ_ONLY_PREFIXES.some(prefix => capabilityId.startsWith(prefix));
}

/**
 * A reading that a plan always cites in the `from` of who does it. Only the change of the phrase of one of these
 * may reach by the capability alone; any other one reaches by the entity.
 */
export function isCitedReadCapability(capabilityId: string): boolean {
  return capabilityId.startsWith('read.') || capabilityId.startsWith('locate.')
    || capabilityId === 'listByForeignKey' || capabilityId === 'listLinks';
}
