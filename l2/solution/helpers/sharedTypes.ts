/// <mls fileReference="_102035_/l2/solution/helpers/sharedTypes.ts" enhancement="_blank"/>
// Project-wide document and contact codes live in l5/project.json `sharedTypes`.
// Pure: the step that writes the file stays a thin layer.

// `document` is quoted on purpose: the createAgent graph guard reads the bare word as the DOM global.
export interface SharedTypes {
  'document': string[];
  contact: string[];
}

export const DEFAULT_CONTACT_TYPES = ['PHONE', 'WHATSAPP', 'EMAIL', 'OTHER'] as const;

const CODE_PATTERN = /^[A-Z][A-Z0-9_]*$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function textItems(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === 'string');
}

/** Compare without case, accents or separators. */
function fold(value: string): string {
  return value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

function canonicalCode(code: string): string {
  const plain = code.normalize('NFD').replace(/\p{M}/gu, '');
  const split = plain
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .replace(/[^A-Za-z0-9]+/g, '_');
  const codeText = split.toUpperCase().replace(/_+/g, '_').replace(/^_|_$/g, '').replace(/^[^A-Z]+/, '');
  return CODE_PATTERN.test(codeText) ? codeText : '';
}

/** `{ document, contact }` from `l5/project.json`. Missing key: empty documents, the four contacts. Non-text items are dropped. */
export function readSharedTypes(projectJson: unknown): SharedTypes {
  const shared = isRecord(projectJson) && isRecord(projectJson.sharedTypes) ? projectJson.sharedTypes : undefined;
  if (!shared) return { 'document': [], contact: [...DEFAULT_CONTACT_TYPES] };
  return {
    'document': textItems(shared['document']),
    contact: Array.isArray(shared.contact) ? textItems(shared.contact) : [...DEFAULT_CONTACT_TYPES],
  };
}

/** The list spelling when the code is already there; otherwise `^[A-Z][A-Z0-9_]*$`. */
export function sharedTypeCode(code: string, list: readonly string[]): string {
  const folded = fold(code);
  if (folded) {
    for (const item of list) {
      if (fold(item) === folded) return item;
    }
  }
  return canonicalCode(code);
}

function docTypeField(entity: Record<string, unknown>): Record<string, unknown> | undefined {
  const record = entity.record;
  if (!isRecord(record) || !isRecord(record.fields)) return undefined;
  const details = record.fields.details;
  if (!isRecord(details) || !isRecord(details.fields)) return undefined;
  const identification = details.fields.identification;
  if (!isRecord(identification) || !isRecord(identification.fields)) return undefined;
  const docType = identification.fields.docType;
  return isRecord(docType) ? docType : undefined;
}

function rawCode(item: unknown): string | undefined {
  if (typeof item === 'string') return item;
  if (isRecord(item) && typeof item.value === 'string') return item.value;
  return undefined;
}

function mappedValues(values: unknown[], list: readonly string[]): unknown[] {
  const seen = new Set<string>();
  const next: unknown[] = [];
  for (const item of values) {
    const raw = rawCode(item);
    if (raw === undefined) {
      next.push(item);
      continue;
    }
    // A code the format cannot hold (another alphabet) stays as it came, instead of leaving the enum.
    const code = sharedTypeCode(raw, list) || raw;
    const key = fold(code) || code;
    if (!key || seen.has(key)) continue;
    seen.add(key);
    if (typeof item === 'string') next.push(code);
    else next.push({ ...(item as Record<string, unknown>), value: code });
  }
  return next;
}

function sameValues(before: unknown[], after: unknown[]): boolean {
  if (before.length !== after.length) return false;
  return before.every((item, index) => {
    const other = after[index];
    if (item === other) return true;
    if (typeof item === 'string' || typeof other === 'string' || !isRecord(item) || !isRecord(other)) return false;
    const keys = new Set([...Object.keys(item), ...Object.keys(other)]);
    for (const key of keys) {
      if (item[key] !== other[key]) return false;
    }
    return true;
  });
}

function withDocValues(entity: Record<string, unknown>, values: unknown[]): Record<string, unknown> {
  const record = { ...(entity.record as Record<string, unknown>) };
  const recordFields = { ...(record.fields as Record<string, unknown>) };
  const details = { ...(recordFields.details as Record<string, unknown>) };
  const detailFields = { ...(details.fields as Record<string, unknown>) };
  const identification = { ...(detailFields.identification as Record<string, unknown>) };
  const idFields = { ...(identification.fields as Record<string, unknown>) };
  const docType = { ...(idFields.docType as Record<string, unknown>), values };
  idFields.docType = docType;
  identification.fields = idFields;
  detailFields.identification = identification;
  details.fields = detailFields;
  recordFields.details = details;
  record.fields = recordFields;
  return { ...entity, record };
}

/**
 * On a role, rewrite `details.identification.docType` enum values through `sharedTypeCode`.
 * A code that repeats after the rewrite is dropped. Title and description stay.
 * Any other entity is returned as the same object.
 */
export function adoptSharedTypes<T>(entity: T, shared: SharedTypes): T {
  if (!isRecord(entity) || entity.kind !== 'role') return entity;
  const docType = docTypeField(entity);
  if (!docType || docType.type !== 'enum' || !Array.isArray(docType.values)) return entity;
  const values = mappedValues(docType.values, shared['document']);
  if (sameValues(docType.values, values)) return entity;
  return withDocValues(entity, values) as T;
}

function roleDocCodes(entity: unknown): string[] {
  if (!isRecord(entity) || entity.kind !== 'role') return [];
  const docType = docTypeField(entity);
  if (!docType || docType.type !== 'enum' || !Array.isArray(docType.values)) return [];
  return docType.values.flatMap(item => {
    const code = rawCode(item);
    return code === undefined ? [] : [code];
  });
}

/** A role that keeps `details.base.contacts`. */
function hasContacts(entity: unknown): boolean {
  if (!isRecord(entity) || entity.kind !== 'role' || !isRecord(entity.record) || !isRecord(entity.record.fields)) return false;
  const details = entity.record.fields.details;
  if (!isRecord(details) || !isRecord(details.fields)) return false;
  const base = details.fields.base;
  return isRecord(base) && isRecord(base.fields) && isRecord(base.fields.contacts);
}

/**
 * Append role document codes that are not already in `sharedTypes.document` (order kept).
 * Write `contact` when it is missing. The key is written only when the module has a
 * document or contact type. Other keys of the file, and other keys inside `sharedTypes`, stay.
 */
export function mergeSharedTypes(
  projectJson: unknown,
  entities: readonly unknown[],
): { projectJson: Record<string, unknown>; changed: boolean } {
  const json = isRecord(projectJson) ? { ...projectJson } : {};
  const codes = entities.flatMap(roleDocCodes);
  const contact = entities.some(hasContacts);
  if (codes.length === 0 && !contact) return { projectJson: json, changed: false };

  const previous = isRecord(json.sharedTypes) ? { ...json.sharedTypes } : {};
  const hadShared = isRecord(json.sharedTypes);
  const docList = Array.isArray(previous['document']) ? [...previous['document']] : [];
  const known = textItems(docList);
  let changed = !hadShared || !Array.isArray(previous['document']);
  for (const code of codes) {
    const adopted = sharedTypeCode(code, known);
    if (!adopted || known.some(item => fold(item) === fold(adopted))) continue;
    docList.push(adopted);
    known.push(adopted);
    changed = true;
  }
  if (!Array.isArray(previous.contact)) {
    previous.contact = [...DEFAULT_CONTACT_TYPES];
    changed = true;
  }
  previous['document'] = docList;
  if (!changed) return { projectJson: json, changed: false };
  return { projectJson: { ...json, sharedTypes: previous }, changed: true };
}
