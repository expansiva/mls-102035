/// <mls fileReference="_102035_/l2/solution/helpers/ns4WorkerTools.ts" enhancement="_blank"/>

/**
 * Shared mechanics for strict artifact workers.  Step-specific artifact schemas stay under
 * `schemas/`; this helper only makes their result a payload that collab-messages can schedule.
 *
 * An optional closed value (enum or const, not a boolean) with no neutral gains `"none"` on the
 * tool only. The same helper drops that added value when the payload is read, so it never reaches
 * a written file. A `"none"` that already belongs to the schema is left in place. `display` keeps
 * `normal` (see DECLARED_NEUTRAL) and does not gain a second neutral.
 */
const ADDED_NEUTRAL = 'none';
const NEUTRAL_SENTENCE = 'An optional property with a "none" value takes "none" when nothing in the request asks for another value.';
/** Property name → value that is already the neutral, so the tool must not gain `"none"`. */
const DECLARED_NEUTRAL: Record<string, string> = { display: 'normal' };

/**
 * The property names the tool builder opens with `"none"`, and the names whose own schema already has a
 * `"none"` (a domain value that is never dropped), over every schema the NS5 and the prompt edit send.
 * A payload saved by one session is read by another that never mounted the tool, so the read cannot depend
 * on the builder having run in the process: these two lists are fixed here, and the guard test
 * (`ns4OptionalNeutral.test.ts`, `optionalNeutral.test.ts` of the prompt edit) fails when the schemas on disk
 * need a name that is not listed. The builder still adds what it meets, for a schema this list does not know.
 */
const ADDED_NEUTRAL_NAMES: readonly string[] = ['class', 'effect', 'of', 'subtype'];
const ORIGINAL_NEUTRAL_NAMES: readonly string[] = ['mode'];

const addedNeutralNames = new Set<string>(ADDED_NEUTRAL_NAMES);
const originalNeutralNames = new Set<string>(ORIGINAL_NEUTRAL_NAMES);

/** What the builder does with `schema`: the names it opens with `"none"` and the names that already carry one. */
export function optionalNeutralNamesOf(schema: Record<string, unknown>): { added: string[]; original: string[] } {
  const added = new Set<string>();
  const original = new Set<string>();
  forEachClosed(structuredClone(schema), info => {
    if (info.values.includes(ADDED_NEUTRAL)) original.add(info.name);
    if (info.required || hasNeutral(info.name, info.values)) return;
    added.add(info.name);
  });
  return { added: [...added].sort(), original: [...original].sort() };
}

/** The fixed lists above, for the guard tests. */
export function fixedOptionalNeutralNames(): { added: string[]; original: string[] } {
  return { added: [...ADDED_NEUTRAL_NAMES].sort(), original: [...ORIGINAL_NEUTRAL_NAMES].sort() };
}

export function createNs4FlexibleWorkerTool(
  toolName: string,
  description: string,
  artifactSchema: Record<string, unknown>,
): mls.msg.LLMTool {
  const schema = structuredClone(artifactSchema);
  rememberNeutrals(schema);
  const result: Record<string, unknown> = { ...schema };
  const defs = result.$defs;
  delete result.$defs;
  delete result.$id;
  delete result.$schema;
  const parameters: Record<string, unknown> = {
    type: 'object',
    additionalProperties: false,
    required: ['type', 'result'],
    properties: {
      type: { type: 'string', const: 'flexible' },
      result,
    },
  };
  if (isRecord(defs)) parameters.$defs = defs;
  const text = description.includes(NEUTRAL_SENTENCE) ? description : `${description} ${NEUTRAL_SENTENCE}`;
  return { type: 'function', function: { name: toolName, description: text, parameters } } as mls.msg.LLMTool;
}

/** Paths of optional closed values that still have no neutral. Empty when the tool builder covered the schema. */
export function optionalClosedWithoutNeutral(schema: Record<string, unknown>): string[] {
  const missing: string[] = [];
  forEachClosed(schema, info => {
    if (!info.required && !hasNeutral(info.name, info.values)) missing.push(info.path);
  });
  return missing;
}

/** Keeps already persisted raw worker payloads resumable while new workers use the envelope. */
export function unwrapNs4FlexibleWorkerPayload(value: unknown): unknown {
  const root = parse(value);
  const payload = isRecord(root) && root.type === 'flexible' ? parse(root.result) : root;
  const argumentsValue = toolArguments(payload);
  const read = argumentsValue === undefined
    ? payload
    : (() => {
      const argumentsPayload = parse(argumentsValue);
      return isRecord(argumentsPayload) && argumentsPayload.type === 'flexible'
        ? parse(argumentsPayload.result)
        : argumentsPayload;
    })();
  return dropAddedNeutral(read);
}

function rememberNeutrals(schema: Record<string, unknown>): void {
  forEachClosed(schema, info => {
    if (info.values.includes(ADDED_NEUTRAL)) originalNeutralNames.add(info.name);
    if (info.required || hasNeutral(info.name, info.values)) return;
    addedNeutralNames.add(info.name);
    widenWithNone(info);
  });
}

function hasNeutral(name: string, values: readonly unknown[]): boolean {
  if (values.includes(ADDED_NEUTRAL)) return true;
  const declared = DECLARED_NEUTRAL[name];
  return declared !== undefined && values.includes(declared);
}

function widenWithNone(info: ClosedProperty): void {
  const target = info.owner === info.resolved ? info.owner : structuredClone(info.resolved);
  if (info.owner !== info.resolved) info.parent[info.name] = target;
  if (Array.isArray(target.enum)) target.enum = [...target.enum, ADDED_NEUTRAL];
  else {
    const current = target.const;
    delete target.const;
    target.enum = [current, ADDED_NEUTRAL];
  }
}

function dropAddedNeutral(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(dropAddedNeutral);
  if (!isRecord(value)) return value;
  const out: Record<string, unknown> = {};
  for (const [key, child] of Object.entries(value)) {
    if (child === ADDED_NEUTRAL && addedNeutralNames.has(key) && !originalNeutralNames.has(key)) continue;
    out[key] = dropAddedNeutral(child);
  }
  return out;
}

interface ClosedProperty {
  name: string;
  path: string;
  values: readonly unknown[];
  required: boolean;
  owner: Record<string, unknown>;
  resolved: Record<string, unknown>;
  parent: Record<string, unknown>;
}

function forEachClosed(root: Record<string, unknown>, visit: (info: ClosedProperty) => void): void {
  const walk = (node: unknown, path: string, refStack: string[]): void => {
    if (Array.isArray(node)) {
      node.forEach((item, index) => walk(item, `${path}[${index}]`, refStack));
      return;
    }
    if (!isRecord(node)) return;
    if (typeof node.$ref === 'string') {
      if (refStack.includes(node.$ref)) return;
      const resolved = resolveRef(root, node.$ref);
      if (resolved) walk(resolved, path, [...refStack, node.$ref]);
      return;
    }
    for (const key of ['allOf', 'anyOf', 'oneOf'] as const) {
      const list = node[key];
      if (Array.isArray(list)) list.forEach(item => walk(item, path, refStack));
    }
    if (isRecord(node.properties)) {
      const required = new Set(Array.isArray(node.required) ? node.required.filter((item): item is string => typeof item === 'string') : []);
      for (const [name, child] of Object.entries(node.properties)) {
        if (!isRecord(child)) continue;
        const resolved = resolveClosed(root, child, refStack);
        const values = resolved ? closedValues(resolved) : undefined;
        if (resolved && values) {
          visit({ name, path: `${path}/${name}`, values, required: required.has(name), owner: child, resolved, parent: node.properties });
        }
        walk(child, `${path}/${name}`, refStack);
      }
    }
    if ('items' in node) walk(node.items, `${path}/*`, refStack);
  };
  walk(root, '', []);
}

function resolveClosed(root: Record<string, unknown>, node: Record<string, unknown>, refStack: string[]): Record<string, unknown> | undefined {
  let current: Record<string, unknown> | undefined = node;
  const seen = [...refStack];
  while (current && typeof current.$ref === 'string') {
    if (seen.includes(current.$ref)) return undefined;
    seen.push(current.$ref);
    current = resolveRef(root, current.$ref);
  }
  return current && closedValues(current) ? current : undefined;
}

function closedValues(schema: Record<string, unknown>): readonly unknown[] | undefined {
  if (schema.type === 'boolean') return undefined;
  if (Array.isArray(schema.enum)) {
    if (schema.enum.every(item => typeof item === 'boolean')) return undefined;
    return schema.enum;
  }
  if ('const' in schema) {
    if (typeof schema.const === 'boolean') return undefined;
    return [schema.const];
  }
  return undefined;
}

function resolveRef(root: Record<string, unknown>, ref: string): Record<string, unknown> | undefined {
  if (!ref.startsWith('#/')) return undefined;
  let cursor: unknown = root;
  for (const part of ref.slice(2).split('/')) {
    if (!isRecord(cursor)) return undefined;
    cursor = cursor[part.replace(/~1/g, '/').replace(/~0/g, '~')];
  }
  return isRecord(cursor) ? cursor : undefined;
}

function toolArguments(value: unknown): unknown {
  if (!isRecord(value)) return undefined;
  if ('arguments' in value) return value.arguments;
  const calls = value.tool_calls;
  if (!Array.isArray(calls) || !isRecord(calls[0])) return undefined;
  const call = calls[0];
  return isRecord(call.function) && 'arguments' in call.function ? call.function.arguments : call.arguments;
}

function parse(value: unknown): unknown {
  if (typeof value !== 'string') return value;
  const clean = value.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  try { return JSON.parse(clean); } catch { /* the provider may close the object twice: see below */ }
  const trimmed = withoutStrayClosers(clean);
  if (trimmed === null) return value;
  console.warn('[ns4WorkerTools] tool arguments carried stray closing brackets after the JSON value; they were dropped.');
  try { return JSON.parse(trimmed); } catch { return value; }
}

/** The JSON value without extra `}` or `]` after it, or null when the text is not that case. */
function withoutStrayClosers(text: string): string | null {
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let index = 0; index < text.length; index++) {
    const char = text[index];
    if (inString) {
      if (escaped) escaped = false;
      else if (char === '\\') escaped = true;
      else if (char === '"') inString = false;
      continue;
    }
    if (char === '"') inString = true;
    else if (char === '{' || char === '[') depth++;
    else if ((char === '}' || char === ']') && --depth === 0) {
      return /^[\s}\]]+$/u.test(text.slice(index + 1)) ? text.slice(0, index + 1) : null;
    }
  }
  return null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}
