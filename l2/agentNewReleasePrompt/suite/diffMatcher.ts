/// <mls fileReference="_102035_/l2/agentNewReleasePrompt/suite/diffMatcher.ts" enhancement="_blank" />

/**
 * l4_p4_298 s2: the matcher of the minimal diff of a New Release test case. A case says which files of the base module may change and, inside
 * each one, which JSON paths; `matchDiff` accepts a diff only when it stays inside that list and every required part is there.
 *
 * Pure: no file, no network, no `mls` global. The diff is computed from parsed JSON (`diffModules`), so the same code serves the test
 * of the cases (against the frozen fixtures) and the live runner of phase 2 (against the candidate of the run).
 *
 * How a diff is read:
 * - An object key that appears or disappears is ONE entry (`add` or `remove`) at that key: the subtree under it is not listed again.
 * - A list is compared by its common prefix and suffix; what is left in the middle is compared by position, so one item taken out
 *   or put in shifts nothing after it. `/rules/3` removed means the item that was at index 3 of the base; `/grants/4` added means the
 *   item at index 4 of the result.
 * - A value that differs at a path both sides have is a `change` at the deepest path where they differ.
 */

import type { NrpArtifactKind } from '/_102035_/l2/agentNewReleasePrompt/steps/triage20/triage20.js';

export type DiffOp = 'add' | 'remove' | 'change';
export type DiffStatus = 'added' | 'removed' | 'modified';

export interface DiffChange {
  /** RFC 6901 pointer inside the file. */
  path: string;
  op: DiffOp;
}

export interface DiffFile {
  /** Path of the file inside the module, for example `ontology/ContratoLocacao.defs.ts`. */
  file: string;
  status: DiffStatus;
  /** Only for `modified`. */
  changes: DiffChange[];
}

export interface PathRule {
  /** Pointer prefix. A segment `*` stands for any one segment. */
  path: string;
  /** The ops this rule accepts. Default: every op. Not with `new`. */
  ops?: DiffOp[];
  /** True: the change is at exactly this depth (a key or an item that appears or disappears), not anywhere under it. */
  exact?: boolean;
  /** True: the path does not exist in the base module and is only added. Same as `ops: ['add']`, and the test also checks the parent exists. */
  new?: boolean;
  /** True: the diff may leave this rule unused. */
  optional?: boolean;
  /** Rules with the same group are alternatives: at least one of them must be used. `optional` is ignored for them. */
  group?: string;
}

export interface FileRule {
  /** Path of the file inside the module. One `*` in a segment stands for any name without `/`. */
  file: string;
  status: DiffStatus;
  /** Only for `modified`: what may change. A modified file with no rule for a change is refused. */
  paths?: PathRule[];
  /** True: the diff may leave this file unchanged. */
  optional?: boolean;
  /** Rules with the same group are alternatives: at least one of them must be used. `optional` is ignored for them. */
  group?: string;
  /** How many files of the diff this rule may take. Default 1. */
  max?: number;
}

export interface DiffMatcher {
  files: FileRule[];
}

export interface MatchResult {
  ok: boolean;
  violations: string[];
}

/** What a case file (`suite/cases/<nn>_<type>.json`) holds. */
export interface NrpSuiteCase {
  id: string;
  number: number;
  type: string;
  title: string;
  /** The text of the request as the person writes it; it goes to the agent as it is. */
  request: string;
  /** The `moduleName` of the `@@agentNewReleasePrompt` call. */
  moduleName: string;
  /** The folder of `suite/fixtures/` that is the frozen base module. */
  fixture: string;
  /** Other fixtures the agent reads (the siblings of an integration). */
  siblings: string[];
  /** md5 over the manifest lines of the base fixture: a changed fixture invalidates its cases. */
  baseDigest: string;
  /** The kinds the triage is expected to name. `module` is not a kind of the agent today, see `knownGap`. */
  kinds: Array<NrpArtifactKind | 'module'>;
  /** Kinds the triage may also name without the case failing. */
  optionalKinds: Array<NrpArtifactKind | 'module'>;
  composite: boolean;
  /** The triage asks first (rename or remove of an existing item); `clarificationAnswer` is the second message. */
  triage: { mayClarify: boolean; clarificationAnswer: string | null };
  /** What the agent cannot do today for this case, or null. */
  knownGap: string | null;
  notes: string;
  matcher: DiffMatcher;
}

const ALL_OPS: readonly DiffOp[] = ['add', 'remove', 'change'];

export function pointerSegments(pointer: string): string[] {
  if (pointer === '') return [];
  if (!pointer.startsWith('/')) throw new Error(`A pointer starts with "/": ${pointer}`);
  return pointer.slice(1).split('/').map(part => part.replace(/~1/gu, '/').replace(/~0/gu, '~'));
}

export function pointerFromSegments(segments: readonly string[]): string {
  return segments.map(part => `/${part.replace(/~/gu, '~0').replace(/\//gu, '~1')}`).join('');
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Structural equality; the order of the keys of an object does not matter, the order of a list does. */
export function jsonEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (Array.isArray(a)) {
    return Array.isArray(b) && a.length === b.length && a.every((item, index) => jsonEqual(item, b[index]));
  }
  if (isRecord(a)) {
    if (!isRecord(b)) return false;
    const keys = Object.keys(a);
    return keys.length === Object.keys(b).length && keys.every(key => Object.prototype.hasOwnProperty.call(b, key) && jsonEqual(a[key], b[key]));
  }
  return false;
}

function diffList(path: string[], before: unknown[], after: unknown[], out: DiffChange[]): void {
  let prefix = 0;
  while (prefix < before.length && prefix < after.length && jsonEqual(before[prefix], after[prefix])) prefix += 1;
  let suffix = 0;
  const room = Math.min(before.length, after.length) - prefix;
  while (suffix < room && jsonEqual(before[before.length - 1 - suffix], after[after.length - 1 - suffix])) suffix += 1;
  const beforeEnd = before.length - suffix;
  const afterEnd = after.length - suffix;
  for (let index = prefix; index < Math.max(beforeEnd, afterEnd); index += 1) {
    const here = [...path, String(index)];
    if (index < beforeEnd && index < afterEnd) diffValue(here, before[index], after[index], out);
    else if (index < afterEnd) out.push({ path: pointerFromSegments(here), op: 'add' });
    else out.push({ path: pointerFromSegments(here), op: 'remove' });
  }
}

function diffValue(path: string[], before: unknown, after: unknown, out: DiffChange[]): void {
  if (jsonEqual(before, after)) return;
  if (isRecord(before) && isRecord(after)) {
    const keys = [...new Set([...Object.keys(before), ...Object.keys(after)])].sort();
    for (const key of keys) {
      const here = [...path, key];
      const inBefore = Object.prototype.hasOwnProperty.call(before, key);
      const inAfter = Object.prototype.hasOwnProperty.call(after, key);
      if (inBefore && inAfter) diffValue(here, before[key], after[key], out);
      else out.push({ path: pointerFromSegments(here), op: inAfter ? 'add' : 'remove' });
    }
    return;
  }
  if (Array.isArray(before) && Array.isArray(after)) {
    diffList(path, before, after, out);
    return;
  }
  out.push({ path: pointerFromSegments(path), op: 'change' });
}

/** The changes that turn `before` into `after`, one entry per key or list item that appears, disappears or differs. */
export function jsonChanges(before: unknown, after: unknown): DiffChange[] {
  const out: DiffChange[] = [];
  diffValue([], before, after, out);
  return out;
}

/** The diff between two states of a module; each state maps a file path inside the module to its parsed JSON. */
export function diffModules(before: Readonly<Record<string, unknown>>, after: Readonly<Record<string, unknown>>): DiffFile[] {
  const files = [...new Set([...Object.keys(before), ...Object.keys(after)])].sort();
  const diff: DiffFile[] = [];
  for (const file of files) {
    const inBefore = Object.prototype.hasOwnProperty.call(before, file);
    const inAfter = Object.prototype.hasOwnProperty.call(after, file);
    if (!inBefore) diff.push({ file, status: 'added', changes: [] });
    else if (!inAfter) diff.push({ file, status: 'removed', changes: [] });
    else if (!jsonEqual(before[file], after[file])) diff.push({ file, status: 'modified', changes: jsonChanges(before[file], after[file]) });
  }
  return diff;
}

/** `*` stands for any name without `/`; every other character is literal. */
export function fileMatches(pattern: string, file: string): boolean {
  if (!pattern.includes('*')) return pattern === file;
  const source = pattern.split('*').map(part => part.replace(/[.+?^${}()|[\]\\]/gu, '\\$&')).join('[^/]+');
  return new RegExp(`^${source}$`, 'u').test(file);
}

function segmentsMatch(rule: readonly string[], entry: readonly string[]): boolean {
  return rule.every((part, index) => part === '*' || part === entry[index]);
}

export function ruleOps(rule: PathRule): readonly DiffOp[] {
  return rule.new ? ['add'] : rule.ops ?? ALL_OPS;
}

function pathRuleAccepts(rule: PathRule, change: DiffChange): boolean {
  if (!ruleOps(rule).includes(change.op)) return false;
  const ruleSegments = pointerSegments(rule.path);
  const entrySegments = pointerSegments(change.path);
  if (rule.exact ? ruleSegments.length !== entrySegments.length : ruleSegments.length > entrySegments.length) return false;
  return segmentsMatch(ruleSegments, entrySegments);
}

/** True when the pointer (with `*` segments) names at least one value of `root`. */
export function jsonPathExists(root: unknown, pattern: string): boolean {
  const walk = (value: unknown, segments: readonly string[]): boolean => {
    if (!segments.length) return true;
    const [head, ...rest] = segments;
    if (Array.isArray(value)) {
      if (head === '*') return value.some(item => walk(item, rest));
      return /^(0|[1-9]\d*)$/u.test(head) && Number(head) < value.length && walk(value[Number(head)], rest);
    }
    if (isRecord(value)) {
      if (head === '*') return Object.values(value).some(item => walk(item, rest));
      return Object.prototype.hasOwnProperty.call(value, head) && walk(value[head], rest);
    }
    return false;
  };
  return walk(root, pointerSegments(pattern));
}

/** The pointer without its last segment. */
export function parentPointer(pointer: string): string {
  const segments = pointerSegments(pointer);
  return pointerFromSegments(segments.slice(0, -1));
}

function describe(rule: FileRule): string {
  return `${rule.status} ${rule.file}`;
}

/**
 * Accepts a diff only when every file and every change is allowed by the matcher, and every required file and path is there.
 * Every violation is one line naming the file and the path, so a failed case says what went outside.
 */
export function matchDiff(matcher: DiffMatcher, diff: readonly DiffFile[]): MatchResult {
  const violations: string[] = [];
  const takenBy = new Map<FileRule, DiffFile[]>();
  const usedPaths = new Map<FileRule, Set<PathRule>>();

  for (const file of diff) {
    const byName = matcher.files.filter(rule => fileMatches(rule.file, file.file));
    const rule = byName.find(candidate => candidate.status === file.status);
    if (!rule) {
      violations.push(byName.length
        ? `${file.file}: ${file.status} is not allowed (allowed: ${byName.map(candidate => candidate.status).join(', ')})`
        : `${file.file}: ${file.status} file is not allowed`);
      continue;
    }
    const taken = takenBy.get(rule) ?? [];
    taken.push(file);
    takenBy.set(rule, taken);
    if (taken.length > (rule.max ?? 1)) {
      violations.push(`${file.file}: ${describe(rule)} takes at most ${rule.max ?? 1} file(s)`);
      continue;
    }
    if (file.status !== 'modified') continue;
    const used = usedPaths.get(rule) ?? new Set<PathRule>();
    usedPaths.set(rule, used);
    for (const change of file.changes) {
      const accepting = (rule.paths ?? []).filter(pathRule => pathRuleAccepts(pathRule, change));
      if (!accepting.length) violations.push(`${file.file}: ${change.op} ${change.path || '(root)'} is not allowed`);
      for (const pathRule of accepting) used.add(pathRule);
    }
  }

  const groupsOfFiles = new Map<string, FileRule[]>();
  for (const rule of matcher.files) {
    if (rule.group) groupsOfFiles.set(rule.group, [...(groupsOfFiles.get(rule.group) ?? []), rule]);
    else if (!rule.optional && !takenBy.has(rule)) violations.push(`${describe(rule)}: required and missing`);
  }
  for (const [group, rules] of groupsOfFiles) {
    if (!rules.some(rule => takenBy.has(rule))) violations.push(`none of the files of group ${group} changed (${rules.map(describe).join('; ')})`);
  }

  for (const rule of matcher.files) {
    if (rule.status !== 'modified' || !takenBy.has(rule)) continue;
    const used = usedPaths.get(rule) ?? new Set<PathRule>();
    const groups = new Map<string, PathRule[]>();
    for (const pathRule of rule.paths ?? []) {
      if (pathRule.group) groups.set(pathRule.group, [...(groups.get(pathRule.group) ?? []), pathRule]);
      else if (!pathRule.optional && !used.has(pathRule)) violations.push(`${rule.file}: ${pathRule.path} is required and was not changed`);
    }
    for (const [group, pathRules] of groups) {
      if (!pathRules.some(pathRule => used.has(pathRule))) {
        violations.push(`${rule.file}: none of the paths of group ${group} changed (${pathRules.map(pathRule => pathRule.path).join(', ')})`);
      }
    }
  }
  return { ok: violations.length === 0, violations };
}
