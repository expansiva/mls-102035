/// <mls fileReference="_102035_/l2/solution/helpers/ontologyFlatList.ts" enhancement="_blank"/>

/**
 * The entity call returns `fields` as a flat list of dotted ids. This module rebuilds the nested
 * `record.fields` the gate already knows, and flattens a saved entity back for a repair round.
 * List order is the order of the items (l4_p4_400). `details` is created here for a role, and for a
 * table only as the parent of its `details.*` items: a table with none gets it from the normalizer,
 * with empty `fields`. An external entity never gets one.
 */

type Json = Record<string, unknown>;

const isJson = (value: unknown): value is Json => value !== null && typeof value === 'object' && !Array.isArray(value);

export interface FlatJoinOptions {
  kind?: string;
  moduleName?: string;
  subtype?: string;
  /** Branch ids under `details` that the starting point always has. */
  roleBranches?: string[];
}

export interface FlatJoinResult {
  ok: boolean;
  result: Json | null;
  notes: string[];
  ids: string[];
  fields?: Json[];
}

function parentPath(id: string): string {
  const dot = id.lastIndexOf('.');
  return dot === -1 ? '' : id.slice(0, dot);
}

function localId(id: string): string {
  const dot = id.lastIndexOf('.');
  return dot === -1 ? id : id.slice(dot + 1);
}

function nodesOf(fields: unknown): Json[] {
  if (Array.isArray(fields)) return fields.filter(isJson);
  if (isJson(fields)) return Object.entries(fields).map(([id, value]) => ({ id, ...(isJson(value) ? value : {}) }));
  return [];
}

/** Tree (`record.fields`, list or the normalized map) → flat items. A node keeps every key except `fields`. */
export function flattenNs5Record(record: unknown): Json[] {
  const root = isJson(record) ? record.fields : record;
  const out: Json[] = [];
  const walk = (fields: unknown, prefix: string) => {
    for (const node of nodesOf(fields)) {
      const name = String(node.id || '');
      if (!name) continue;
      const id = prefix ? `${prefix}.${name}` : name;
      const item: Json = {};
      for (const [key, value] of Object.entries(node)) if (key !== 'fields') item[key] = value;
      item.id = id;
      if (Array.isArray(node.fields) && node.fields.length === 0) item.fields = [];
      out.push(item);
      if (node.fields !== undefined) walk(node.fields, id);
    }
  };
  walk(root, '');
  return out;
}

/** Accepted entity (nested `record`) → the shape the flat tool returns. */
export function flattenNs5Entity(entity: Json): Json {
  const fields = flattenNs5Record(entity.record);
  const rest: Json = {};
  for (const [key, value] of Object.entries(entity)) if (key !== 'record') rest[key] = value;
  return { ...rest, fields };
}

function roleBranchIds(options: FlatJoinOptions): string[] {
  if (options.kind !== 'role') return [];
  if (options.roleBranches) return options.roleBranches;
  return ['identification', 'base', options.subtype || '', 'general', options.moduleName || ''].filter(Boolean);
}

function storesDetails(kind: string | undefined): boolean {
  return kind === 'role' || kind === 'entity';
}

/** Flat `fields` → nested `record.fields`. Children keep the list order. A group this function creates stands where its first child stands. */
export function joinNs5FlatFields(items: readonly Json[], options: FlatJoinOptions = {}): FlatJoinResult {
  const notes: string[] = [];
  const ids = items.map(item => String(item.id || ''));
  const bad: string[] = [];
  const seen = new Set<string>();
  for (const id of ids) {
    if (!id || seen.has(id)) bad.push(id);
    seen.add(id);
  }
  const hasChild = new Set<string>();
  for (const id of ids) {
    let parent = parentPath(id);
    while (parent) {
      hasChild.add(parent);
      parent = parentPath(parent);
    }
  }
  for (const item of items) {
    const id = String(item.id || '');
    if (hasChild.has(id) && item.type !== 'object') bad.push(id);
    if (Array.isArray(item.fields) && item.fields.length > 0) bad.push(id);
  }
  if (bad.length) return { ok: false, result: null, notes, ids: [...new Set(bad)] };

  const byId = new Map<string, Json>();
  for (const item of items) byId.set(String(item.id), { ...item });
  const ensure = (id: string, required: boolean, annotate: boolean) => {
    if (byId.has(id)) return;
    byId.set(id, { id, type: 'object', required });
    hasChild.add(id);
    if (annotate) notes.push(`group without its own item: ${id}`);
  };
  if (options.kind === 'role') ensure('details', true, false);
  for (const branch of roleBranchIds(options)) ensure(`details.${branch}`, true, false);
  for (const id of [...byId.keys()]) {
    let parent = parentPath(id);
    while (parent) {
      const privileged = parent === 'details' || roleBranchIds(options).includes(parent.slice('details.'.length)) && parent.startsWith('details.');
      ensure(parent, privileged, !privileged);
      parent = parentPath(parent);
    }
  }
  for (const [id, item] of byId) {
    if (!hasChild.has(id) || !('filledBy' in item)) continue;
    delete item.filledBy;
    notes.push(`filledBy removed from group: ${id}`);
  }

  const build = (id: string): Json => {
    const src = byId.get(id)!;
    const node: Json = {};
    for (const [key, value] of Object.entries(src)) if (key !== 'fields') node[key] = value;
    node.id = localId(id);
    const kids = childrenInListOrder(id);
    if (kids.length) node.fields = kids.map(build);
    else if (Array.isArray(src.fields) || (id === 'details' && storesDetails(options.kind))) node.fields = [];
    return node;
  };
  const childrenInListOrder = (parent: string): string[] => {
    const emitted = new Set<string>();
    const out: string[] = [];
    const take = (id: string) => {
      if (parentPath(id) !== parent || emitted.has(id) || !byId.has(id)) return;
      emitted.add(id);
      out.push(id);
    };
    for (const item of items) {
      let id = String(item.id || '');
      while (id && parentPath(id) !== parent) id = parentPath(id);
      take(id);
    }
    for (const id of byId.keys()) take(id);
    return out;
  };
  return { ok: true, result: null, notes, ids: [], fields: childrenInListOrder('').map(build) };
}

/** Flat tool payload → today's entity (`record.fields` nested). */
export function joinNs5FlatEntity(payload: Json, options: FlatJoinOptions = {}): FlatJoinResult {
  if (!Array.isArray(payload.fields)) return { ok: false, result: null, notes: [], ids: [] };
  const joined = joinNs5FlatFields(payload.fields as Json[], options);
  if (!joined.ok) return joined;
  const result: Json = {};
  for (const [key, value] of Object.entries(payload)) if (key !== 'fields' && key !== 'record') result[key] = value;
  result.record = { fields: joined.fields };
  return { ...joined, result };
}

/** Keeps one `<!-- only: plan|entity -->` block and drops the other. A file with no marker is unchanged. */
export function selectNs5OntologyOnly(text: string, pass: 'plan' | 'entity'): string {
  return text.replace(/<!-- only: (plan|entity) -->\n([\s\S]*?)\n<!-- \/only -->\n/g, (_full, who: string, body: string) => (
    who === pass ? `${body}\n` : ''
  ));
}
