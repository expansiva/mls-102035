/// <mls fileReference="_102035_/l2/solution/gates/access60/closeAccess.ts" enhancement="_blank"/>

/**
 * What `access60` writes when its attempts are over and the gate still refuses grants: **a defect in access
 * closes, it never opens** (l4_p4_463). First the cuts that only take away; then every grant that still has a
 * refusal leaves whole. Nothing here gives access to anybody, and the grants are not normalized again. PURE.
 *
 * What the readers of the grants do decides the cuts:
 * - an empty `allowedFields` or `entityRefs` reads as "no restriction", so a list that empties takes its grant;
 * - the hidden fields of all the grants of an actor add up, so a record that leaves with `deniedFields` leaves
 *   every grant of that actor;
 * - an actor whose person was cut keeps `personEntity: ''` and only its `organization` grants.
 */

import { validateNs5Access, type Ns5AccessGateContext, type Ns5AccessGateIssue } from '/_102035_/l2/solution/gates/access60/gate.js';
import type { Ns5AccessActor, Ns5AccessGrant } from '/_102035_/l2/solution/types.js';

/** A grant that lost something: all of it, or some records or fields. */
export interface Ns5ClosedGrant {
  grantId: string;
  actorRef: string;
  removed: boolean;
  /** Records it no longer reaches; all of them when it was removed. */
  entities: string[];
  /** Fields it no longer shows. */
  fields: string[];
  /** The refusals that did it. */
  codes: string[];
}

export interface Ns5ClosedAccess {
  grants: Ns5AccessGrant[];
  actors: Ns5AccessActor[];
  closed: Ns5ClosedGrant[];
  /** Errors that stay and open nothing: a title or a description of a grant, and what is only missing. */
  issues: Ns5AccessGateIssue[];
}

/** Not a refusal of the gate: the record left another grant of the actor together with its hidden fields. */
export const NS5_ACCESS_HIDDEN_LEFT = 'NS5_ACCESS_HIDDEN_FIELDS_LEFT';

/** Text for reading: it does not decide who sees what. */
const HARMLESS: ReadonlySet<string> = new Set(['NS5_ACCESS_GRANT_TITLE', 'NS5_ACCESS_GRANT_DESCRIPTION']);
const ENTITY_CUTS: ReadonlySet<string> = new Set([
  'NS5_ACCESS_GRANT_ENTITY', 'NS5_ACCESS_GRANT_ENTITY_UNKNOWN', 'NS5_ACCESS_ANCHOR_UNREACHABLE',
]);
const FIELD_CUTS: ReadonlySet<string> = new Set([
  'NS5_ACCESS_FIELD_FORMAT', 'NS5_ACCESS_FIELD_UNKNOWN', 'NS5_ACCESS_DISCLOSURE_PATH_UNKNOWN',
]);
const PERSON_CUTS: ReadonlySet<string> = new Set(['NS5_ACCESS_PERSON_UNKNOWN', 'NS5_ACCESS_PERSON_NOT_PERSON']);

interface Item {
  /** As it is now; undefined once it left. */
  grant?: Ns5AccessGrant;
  row?: Ns5ClosedGrant;
}

export function closeNs5Access(input: readonly Ns5AccessGrant[], context: Ns5AccessGateContext): Ns5ClosedAccess {
  const actors = context.actors.map(actor => ({ ...actor }));
  const items: Item[] = input.map(grant => ({ grant }));
  /** `<actor> <record>`: a hidden field of the record left with a grant of the actor. */
  const hiddenLeft = new Set<string>();
  const standing = (): { item: Item; grant: Ns5AccessGrant }[] =>
    items.flatMap(item => item.grant ? [{ item, grant: item.grant }] : []);
  const errorsOf = (grants: Ns5AccessGrant[]): Ns5AccessGateIssue[] =>
    validateNs5Access(grants, { ...context, actors }).issues.filter(issue => issue.severity === 'error');

  const rowOf = (item: Item, grant: Ns5AccessGrant, code: string): Ns5ClosedGrant => {
    item.row ||= { grantId: grant.grantId, actorRef: grant.actorRef, removed: false, entities: [], fields: [], codes: [] };
    if (!item.row.codes.includes(code)) item.row.codes.push(code);
    return item.row;
  };
  const hide = (grant: Ns5AccessGrant, records: readonly string[]): void => {
    const denied = grant.disclosure.deniedFields || [];
    if (!denied.length) return;
    for (const record of records) hiddenLeft.add(`${grant.actorRef} ${record}`);
  };
  const remove = (item: Item, grant: Ns5AccessGrant, code: string): void => {
    const row = rowOf(item, grant, code);
    row.removed = true;
    row.entities = [...new Set([...row.entities, ...grant.entityRefs])];
    row.fields = [];
    hide(grant, [...grant.entityRefs, ...(grant.disclosure.deniedFields || []).map(ref => ref.split('.')[0])]);
    item.grant = undefined;
  };
  /** Takes records and shown fields out of a grant; a list that empties takes the whole grant. */
  const cut = (item: Item, grant: Ns5AccessGrant, records: ReadonlySet<string>, fields: ReadonlySet<number>, code: string): void => {
    const allowed = grant.disclosure.allowedFields || [];
    const entityRefs = grant.entityRefs.filter(record => !records.has(record));
    const kept = allowed.filter((ref, position) => !fields.has(position) && !records.has(ref.split('.')[0]));
    if (!entityRefs.length || (allowed.length > 0 && !kept.length)) {
      remove(item, grant, code);
      return;
    }
    const row = rowOf(item, grant, code);
    row.entities = [...new Set([...row.entities, ...grant.entityRefs.filter(record => records.has(record))])];
    row.fields.push(...allowed.filter((_, position) => fields.has(position)));
    hide(grant, grant.entityRefs.filter(record => records.has(record)));
    item.grant = {
      ...grant,
      entityRefs,
      disclosure: { ...grant.disclosure, ...(grant.disclosure.allowedFields ? { allowedFields: kept } : {}) },
    };
  };

  // 1. The cuts that only take away, told by the refusals of the grants as they came.
  const first = errorsOf(input.map(grant => ({ ...grant })));
  const cutPeople = new Map<string, string>();
  for (const issue of first) {
    const found = /^actors\[(\d+)\]\.personEntity$/.exec(issue.path || '');
    if (!found || !PERSON_CUTS.has(issue.code)) continue;
    const actor = actors[Number(found[1])];
    // `''`, never a missing key: without the key the gate says nothing of the grants that need a person.
    actor.personEntity = '';
    cutPeople.set(actor.actorId, issue.code);
  }
  items.forEach((item, index) => {
    const grant = item.grant!;
    const person = cutPeople.get(grant.actorRef);
    if (person && grant.dataScope.mode !== 'organization') {
      remove(item, grant, person);
      return;
    }
    const own = first.filter(issue => issue.path?.startsWith(`grants[${index}].`));
    const at = (pattern: RegExp, codes: ReadonlySet<string>): Map<number, string> => new Map(own.flatMap(issue => {
      const found = pattern.exec(issue.path || '');
      return found && codes.has(issue.code) ? [[Number(found[1]), issue.code] as const] : [];
    }));
    const badRecords = at(/\.entityRefs\[(\d+)\]$/, ENTITY_CUTS);
    const badFields = at(/\.disclosure\.allowedFields\[(\d+)\]$/, FIELD_CUTS);
    if (!badRecords.size && !badFields.size) return;
    const allowed = grant.disclosure.allowedFields || [];
    const records = new Set([...badRecords.keys()].map(position => grant.entityRefs[position]));
    // A record whose whole list of shown fields fell must not be read as "nothing restricts it".
    for (const position of badFields.keys()) {
      const record = allowed[position].split('.')[0];
      const stillShown = allowed.some((ref, other) => !badFields.has(other) && ref.split('.')[0] === record);
      if (grant.entityRefs.includes(record) && !stillShown) records.add(record);
    }
    const codes = [...badRecords.values(), ...badFields.values()];
    cut(item, grant, records, new Set(badFields.keys()), codes[0]);
    for (const code of codes) rowOf(item, grant, code);
  });

  // 2. What is still refused leaves whole, and what left takes its hidden records along, until nothing changes.
  for (;;) {
    let changed = false;
    for (const { item, grant } of standing()) {
      const records = new Set(grant.entityRefs.filter(record => hiddenLeft.has(`${grant.actorRef} ${record}`)));
      if (!records.size) continue;
      cut(item, grant, records, new Set(), NS5_ACCESS_HIDDEN_LEFT);
      changed = true;
    }
    if (changed) continue;
    const current = standing();
    const errors = errorsOf(current.map(row => row.grant));
    const out = new Map<Item, { grant: Ns5AccessGrant; code: string }>();
    const refuse = (rows: typeof current, code: string): void => {
      for (const row of rows) out.set(row.item, { grant: row.grant, code });
    };
    for (const issue of errors) {
      if (HARMLESS.has(issue.code)) continue;
      const grant = /^grants\[(\d+)\]/.exec(issue.path || '');
      const actor = /^actors\[(\d+)\]/.exec(issue.path || '');
      if (grant) {
        const found = current[Number(grant[1])];
        // A repeated id does not say which of them was meant.
        refuse(issue.code === 'NS5_ACCESS_GRANT_ID_DUPLICATE'
          ? current.filter(row => row.grant.grantId === found.grant.grantId) : [found], issue.code);
      } else if (actor) {
        refuse(current.filter(row => row.grant.actorRef === actors[Number(actor[1])]?.actorId), issue.code);
      }
    }
    if (!out.size) {
      return {
        grants: current.map(row => row.grant),
        actors,
        closed: items.flatMap(item => item.row ? [item.row] : []),
        issues: errors,
      };
    }
    for (const [item, { grant, code }] of out) remove(item, grant, code);
  }
}
