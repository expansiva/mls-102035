/// <mls fileReference="_102035_/l2/agentNewReleasePrompt/helpers/releaseGate.ts" enhancement="_blank" />

import type { NrpModuleArtifacts } from '/_102035_/l2/agentNewReleasePrompt/helpers/compactIndex.js';
import type { NrpArtifactKind } from '/_102035_/l2/agentNewReleasePrompt/steps/triage20/triage20.js';
import {
  assembleCandidateModule,
  classifyCandidateIssues,
  verifyCandidateModule,
  type CandidateOracleExtras,
} from '/_102035_/l2/solution/candidate/moduleVerification.js';
import { NRP_JSON_FENCE_NOTE, nrpJsonValueBlock } from '/_102035_/l2/agentNewReleasePrompt/helpers/jsonBlock.js';
import { promptHoldSummary, promptTwinSummary } from '/_102035_/l2/agentNewReleasePrompt/helpers/promptSummary.js';
import { createNs4FlexibleWorkerTool } from '/_102035_/l2/solution/helpers/ns4WorkerTools.js';
import { NRP_EDIT_SCHEMA, NRP_EDIT_TOOL, NRP_JOURNEY_EVIDENCE, NRP_JOURNEY_RULES, nrpModuleLanguageLine, nrpOccupiedSignatureBlock } from '/_102035_/l2/agentNewReleasePrompt/steps/edit30/edit30.js';
import { promptLanguage } from '/_102035_/l2/agentNewReleasePrompt/helpers/promptSummary.js';
import { completeNs5IntegrationPaths, dropEmptyOptionalMaps, type Ns5IntegrationFormNormalization } from '/_102035_/l2/solution/gates/integration70/contracts.js';
import { optionalFieldsOfEntities } from '/_102035_/l2/solution/integrationFit.js';
import type { Ns5IntegrationExternalSystem, Ns5IntegrationItem } from '/_102035_/l2/solution/types.js';
import { NS5_LIFECYCLE_ON_ENTITY } from '/_102035_/l2/solution/gates/finalize80/gate.js';
import type { Ns5OracleIssue } from '/_102035_/l2/solution/gates/finalize80/contracts.js';
import { integrationFitWarnings, shouldWriteIntegrationFit } from '/_102035_/l2/solution/gates/finalize80/integrationFitWarnings.js';
import type { IntegrationFitReport } from '/_102035_/l2/solution/integrationFit.js';
import type { IntegrationMapsGateContext } from '/_102035_/l2/solution/integrationMapsGuide.js';
import type { IntegrationFitRun } from '/_102035_/l2/solution/integrationFitRun.js';

export type NrpGateKind = NrpArtifactKind | 'coherence';

export interface NrpGateIssue {
  kind: NrpGateKind;
  code: string;
  message: string;
  path: string;
  /** Present when the same kind, code and path already failed before this edit. */
  baseline?: boolean;
}

export interface NrpAppliedEdit {
  mode: 'apply' | 'model';
  kind: NrpArtifactKind | null;
  artifact: unknown;
  /** What the model said it did, one line per distinct operation reason. Written while editing, after the decision. */
  reasons?: string[];
}

export type NrpGateActionName = 'write' | 'repair' | 'stop';

export interface NrpGateAction {
  action: NrpGateActionName;
  kind: NrpArtifactKind | null;
  /** Why a repair stops. Empty when the gate writes or asks for a repair. */
  reason: string;
}

/** One repair round already spent on a kind, with the errors it saw. */
export interface NrpRepairRound {
  kind: NrpArtifactKind;
  keys: string[];
  lines: string[];
}

/**
 * l4_p4_284: the integration fit of the candidate, carried to write50. It is NOT part of `NrpGateIssue[]`: that list is the
 * errors, and `nrpGateAction` sends every fresh item of it to repair or stop. A pending need of the fit is a warning, so it
 * travels on its own and reaches the report of the run and `integrationFit.json`, never the repair.
 */
export interface NrpIntegrationFit {
  fit: IntegrationFitReport;
  /** `NS5_FINALIZE_INTEGRATION_FIT`, one per need of a sibling arrival that is not ok. */
  warnings: Ns5OracleIssue[];
  /** False when the fit is empty and none was written before: such a module keeps the files it writes today. */
  write: boolean;
}

export function nrpIntegrationFit(run: IntegrationFitRun): NrpIntegrationFit {
  return {
    fit: run.fit,
    warnings: integrationFitWarnings(run.fit),
    write: shouldWriteIntegrationFit(run.fit, run.previous),
  };
}

export const NRP_REPAIR_ROUNDS = 2;
export const NRP_REPAIR_KINDS = 2;

export function overlayNrpEdits(base: NrpModuleArtifacts, applied: NrpAppliedEdit[]): NrpModuleArtifacts {
  return dropEmptyOptionalRows(base, completeShortPaths(base, assembleCandidateModule(base, applied))).artifacts;
}

/**
 * l4_p4_427: the completion of integration70 on the edited module, with its function. A change that leaves the
 * integration as it was writes nothing there.
 */
function completeShortPaths(base: NrpModuleArtifacts, candidate: NrpModuleArtifacts): NrpModuleArtifacts {
  const integration = candidate.integration;
  if (!Array.isArray(integration?.inbound) || !Array.isArray(integration.outbound)) return candidate;
  if (JSON.stringify(integration) === JSON.stringify(base.integration)) return candidate;
  const normalizations: Ns5IntegrationFormNormalization[] = [];
  const { inbound, outbound } = completeNs5IntegrationPaths(integration.inbound, integration.outbound, candidate.entities, normalizations);
  return normalizations.length ? { ...candidate, integration: { ...integration, inbound, outbound } } : candidate;
}

/** One sentence, for the summary, per `maps` row the edit wrote and `overlayNrpEdits` removed. */
export function nrpDroppedMapsNotes(base: NrpModuleArtifacts, applied: NrpAppliedEdit[], language: string | null | undefined): string[] {
  const pt = promptLanguage(language) === 'pt';
  return dropEmptyOptionalRows(base, completeShortPaths(base, assembleCandidateModule(base, applied))).dropped.map(row => {
    // What the removed row said goes with the note, so nothing is lost without a trace.
    const said = row.whenMissing ? `${row.whenMissing.source}: ${row.whenMissing.how}` : '';
    return pt
      ? `a linha de maps do campo ${row.field} na chegada ${row.inboundId} foi retirada (campo opcional sem origem)${said ? `; ela dizia ${said}` : ''}`
      : `the maps row of ${row.field} in the arrival ${row.inboundId} was removed (optional field with no source)${said ? `; it said ${said}` : ''}`;
  });
}

/** The rule of integration70 on the edited module: a row of an optional field with `from` "" that `base` did not have. */
function dropEmptyOptionalRows(
  base: NrpModuleArtifacts,
  candidate: NrpModuleArtifacts,
): { artifacts: NrpModuleArtifacts; dropped: Ns5IntegrationFormNormalization[] } {
  const dropped: Ns5IntegrationFormNormalization[] = [];
  const inbound = candidate.integration?.inbound;
  // The entities are read only when an arrival has a row with no source: a malformed edit stays for the gate to refuse.
  if (!Array.isArray(inbound) || !inbound.some(item => Array.isArray(item?.maps) && item.maps.some(row => row?.from === ''))) {
    return { artifacts: candidate, dropped };
  }
  const optional = new Set(optionalFieldsOfEntities(candidate.entities.map(entity => entity.entityId), candidate.entities).map(item => item.field));
  const kept = dropEmptyOptionalMaps(inbound, optional, dropped, base.integration?.inbound || []);
  return { artifacts: dropped.length ? { ...candidate, integration: { ...candidate.integration, inbound: kept } } : candidate, dropped };
}

/** Per-kind NS5 gate, then finalize80. Ontology v3 entity gates need platform catalogs this agent does not load. */
export function checkNrpGates(
  artifacts: NrpModuleArtifacts,
  kinds: readonly NrpArtifactKind[],
  siblingSystems: readonly Ns5IntegrationExternalSystem[],
  extras?: CandidateOracleExtras,
  integrationMaps?: IntegrationMapsGateContext,
  existingInbound?: readonly Ns5IntegrationItem[],
): NrpGateIssue[] {
  return verifyCandidateModule(artifacts, kinds, siblingSystems, extras, integrationMaps, existingInbound);
}

export function nrpIssueKey(issue: NrpGateIssue): string {
  return `${issue.kind}\u0000${issue.code}\u0000${issue.path}`;
}

/** Marks errors that already existed on the unedited module. Those do not fail the edit. */
export function classifyNrpGateIssues(
  baseline: readonly NrpGateIssue[],
  current: readonly NrpGateIssue[],
): NrpGateIssue[] {
  return classifyCandidateIssues(baseline, current);
}

export function nrpFreshIssues(issues: readonly NrpGateIssue[]): NrpGateIssue[] {
  return issues.filter(issue => !issue.baseline);
}

const PATH_OWNER: Record<string, NrpArtifactKind> = {
  journeys: 'journeys',
  journeyIndex: 'journeys',
  ontology: 'ontology',
  ontologyIndex: 'ontology',
  entities: 'ontology',
  rules: 'rules',
  access: 'access',
  grants: 'access',
  actors: 'access',
  workflows: 'workflows',
  integration: 'integration',
};

/** An external entity with no call operation is fixed on the integration file (cite it in `entityRefs`). */
function nrpExternalWithoutOperation(issue: NrpGateIssue): boolean {
  return issue.kind === 'coherence' && issue.code === 'NS5_FINALIZE_I14';
}

/** A transition or a branching origin the journey needs and the entity does not declare: the repair edits the entity file. */
function nrpLifecycleOnEntity(issue: NrpGateIssue): boolean {
  return issue.kind === 'coherence'
    && (issue.code === 'NS5_FINALIZE_I1' || issue.code === 'NS5_FINALIZE_I2')
    && issue.message.includes(NS5_LIFECYCLE_ON_ENTITY);
}

/** The artifact kind that owns an error. Coherence uses the path prefix, including an index path. */
export function nrpIssueOwner(issue: NrpGateIssue): NrpArtifactKind | null {
  if (nrpLifecycleOnEntity(issue)) return 'ontology';
  if (nrpExternalWithoutOperation(issue)) return 'integration';
  if (issue.kind !== 'coherence') return issue.kind;
  const head = issue.path.split(/[./[]/u)[0];
  return PATH_OWNER[head] || null;
}

export function nrpIssueLines(issues: readonly NrpGateIssue[], kind: NrpArtifactKind): string[] {
  return nrpFreshIssues(issues)
    .filter(issue => nrpIssueOwner(issue) === kind)
    .map(issue => `${issue.code} ${issue.path}: ${issue.message}`);
}

export interface NrpLocatedIssue {
  file: string;
  pointer: string;
}

/**
 * Maps a gate path onto one file and a pointer inside that file.
 * A path that names no file (coherence, index against a file) stays unmapped.
 */
export function nrpLocateIssue(
  kind: NrpArtifactKind,
  path: string,
  catalog: readonly NrpRepairFile[],
): NrpLocatedIssue | null {
  if (path.includes('/')) return null;
  const parts = pathParts(path);
  if (!parts.length) return null;
  const head = parts[0];
  if ((head.key === 'journeys' || head.key === 'entities') && head.index !== null) {
    const file = nrpPositionalFileId(path, catalog.map(entry => entry.id));
    const pointer = pointerFrom(parts.slice(1));
    return file && pointer ? { file, pointer } : null;
  }
  if (head.key === 'journeyIndex' || head.key === 'ontologyIndex') {
    const pointer = pointerFrom(parts.slice(1));
    return catalog.some(file => file.id === 'index') && pointer ? { file: 'index', pointer } : null;
  }
  if (head.key === 'rules' && kind === 'rules') {
    const ruleId = ruleIdFrom(parts, catalog);
    return ruleId ? { file: 'rules', pointer: `/rules/${escapePointer(ruleId)}` } : null;
  }
  if (catalog.length !== 1) return null;
  const pointer = pointerFrom(parts);
  return pointer ? { file: catalog[0].id, pointer } : null;
}

/**
 * The file a positional path (`journeys[N]...`, `entities[N]...`) names: the Nth file of the catalog, not counting the index.
 * Null for any other path and for a position outside the catalog.
 */
export function nrpPositionalFileId(path: string, catalogIds: readonly string[]): string | null {
  if (path.includes('/')) return null;
  const head = pathParts(path)[0];
  if (!head || (head.key !== 'journeys' && head.key !== 'entities') || head.index === null) return null;
  return catalogIds.filter(id => id !== 'index')[head.index] ?? null;
}

/** Adds the file and pointer the error expects when the repair names a place that is not there. */
export function nrpAnnotateRepairRefusal(
  kind: NrpArtifactKind,
  issues: readonly NrpGateIssue[],
  catalog: readonly NrpRepairFile[],
  message: string,
): string {
  if (!/does not exist|is not a target/u.test(message)) return message;
  const expected = nrpFreshIssues(issues)
    .filter(issue => nrpIssueOwner(issue) === kind)
    .map(issue => nrpLocateIssue(kind, issue.path, catalog))
    .filter((located): located is NrpLocatedIssue => !!located);
  if (!expected.length) return message;
  const pairs = expected.map(located => `file: ${located.file} pointer: ${located.pointer}`).join('; ');
  return `${message} Expected ${pairs}.`;
}

function pathParts(path: string): Array<{ key: string; index: number | null }> {
  const parts: Array<{ key: string; index: number | null }> = [];
  const pattern = /([A-Za-z_][A-Za-z0-9_]*)(?:\[(\d+)\])?/gu;
  let match = pattern.exec(path);
  while (match) {
    parts.push({ key: match[1], index: match[2] === undefined ? null : Number(match[2]) });
    match = pattern.exec(path);
  }
  return parts;
}

function ruleIdFrom(parts: Array<{ key: string; index: number | null }>, catalog: readonly NrpRepairFile[]): string | null {
  const second = parts[1];
  if (second && second.index === null) return second.key;
  const rules = catalog.find(file => file.id === 'rules');
  const root = rules?.artifact;
  if (!root || typeof root !== 'object' || Array.isArray(root)) return null;
  const list = (root as Record<string, unknown>).rules;
  if (!Array.isArray(list) || parts[0].index === null) return null;
  const row = list[parts[0].index];
  if (!row || typeof row !== 'object' || Array.isArray(row)) return null;
  const ruleId = (row as Record<string, unknown>).ruleId;
  return typeof ruleId === 'string' && ruleId ? ruleId : null;
}

function pointerFrom(parts: Array<{ key: string; index: number | null }>): string | null {
  if (!parts.length) return null;
  const tokens: string[] = [];
  for (const part of parts) {
    tokens.push(escapePointer(part.key));
    if (part.index !== null) tokens.push(String(part.index));
  }
  return `/${tokens.join('/')}`;
}

function escapePointer(token: string): string {
  return token.replace(/~/g, '~0').replace(/\//g, '~1');
}

export function nrpRepairRoundCounts(rounds: readonly NrpRepairRound[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const round of rounds) counts[round.kind] = (counts[round.kind] || 0) + 1;
  return counts;
}

function sameKeySet(left: readonly string[], right: readonly string[]): boolean {
  if (left.length !== right.length) return false;
  const ranked = [...right].sort();
  return [...left].sort().every((key, index) => key === ranked[index]);
}

/**
 * Up to two repair rounds per kind, and two kinds per run.
 * A second round runs only when the kind's error set changed.
 */
export function nrpGateAction(
  issues: readonly NrpGateIssue[],
  changed: readonly NrpArtifactKind[],
  rounds: readonly NrpRepairRound[],
): NrpGateAction {
  const fresh = nrpFreshIssues(issues);
  if (!fresh.length) return { action: 'write', kind: null, reason: '' };
  const touched = new Set<NrpArtifactKind>(changed);
  const owners: NrpArtifactKind[] = [];
  for (const issue of fresh) {
    const owner = nrpIssueOwner(issue);
    if (!owner || owners.includes(owner)) continue;
    if (!touched.has(owner) && issue.kind !== 'coherence') continue;
    owners.push(owner);
  }
  const spentKinds = new Set(rounds.map(round => round.kind));
  let stalled = '';
  let capped = '';
  for (const owner of owners) {
    const spent = rounds.filter(round => round.kind === owner);
    const keys = nrpFreshIssues(issues).filter(issue => nrpIssueOwner(issue) === owner).map(nrpIssueKey);
    if (spent.length >= NRP_REPAIR_ROUNDS) {
      capped = `Repair of ${owner} already used ${NRP_REPAIR_ROUNDS} rounds.`;
      continue;
    }
    const previous = spent[spent.length - 1];
    if (previous && sameKeySet(previous.keys, keys)) {
      stalled = `Repair of ${owner} left the same errors.`;
      continue;
    }
    if (!spentKinds.has(owner) && spentKinds.size >= NRP_REPAIR_KINDS) {
      capped = `Repair already covered ${NRP_REPAIR_KINDS} artifact kinds.`;
      continue;
    }
    return { action: 'repair', kind: owner, reason: '' };
  }
  return { action: 'stop', kind: null, reason: stalled || capped };
}

export function nrpMayWrite(action: NrpGateActionName): boolean {
  return action === 'write';
}

export interface NrpRepairFile {
  id: string;
  artifact: unknown;
}

/** Every file of one kind. The repair prompt keeps the index and the files an error names. */
export function nrpKindCatalog(artifacts: NrpModuleArtifacts, kind: NrpArtifactKind): NrpRepairFile[] {
  if (kind === 'journeys') {
    return [
      { id: 'index', artifact: artifacts.journeyIndex },
      ...artifacts.journeys.map(journey => ({ id: journey.journeyId, artifact: journey })),
    ];
  }
  if (kind === 'ontology') {
    return [
      { id: 'index', artifact: artifacts.ontologyIndex },
      ...artifacts.entities.map(entity => ({ id: entity.entityId, artifact: entity })),
    ];
  }
  const slice = kind === 'rules' ? artifacts.rules
    : kind === 'access' ? artifacts.access
      : kind === 'workflows' ? artifacts.workflows
        : artifacts.integration;
  return [{ id: kind, artifact: slice }];
}

/** File ids named in an error message or path, or by position in a path. Longer ids win, so one id is not a piece of another. */
export function nrpCitedFileIds(
  issues: readonly NrpGateIssue[],
  kind: NrpArtifactKind,
  ids: readonly string[],
): string[] {
  const owned = nrpFreshIssues(issues).filter(issue => nrpIssueOwner(issue) === kind);
  const haystacks = owned.map(issue => `${issue.path}\n${issue.message}`);
  // A positional path (`journeys[5]...`) names its file by place; the same order the repair prompt locates it by.
  const positional = new Set(owned.map(issue => nrpPositionalFileId(issue.path, ids)));
  const cited: string[] = [];
  const ranked = [...ids].filter(id => id && id !== 'index').sort((a, b) => b.length - a.length);
  for (const id of ranked) {
    if (positional.has(id) || haystacks.some(hay => idInText(hay, id))) cited.push(id);
  }
  return cited;
}

/** Index of the kind, plus the files the errors cite. A single-file kind stays that one file. */
export function nrpRepairPromptFiles(
  kind: NrpArtifactKind,
  issues: readonly NrpGateIssue[],
  catalog: readonly NrpRepairFile[],
): NrpRepairFile[] {
  const cited = new Set(nrpCitedFileIds(issues, kind, catalog.map(file => file.id)));
  const chosen: NrpRepairFile[] = [];
  const index = catalog.find(file => file.id === 'index');
  const owned = nrpFreshIssues(issues).filter(issue => nrpIssueOwner(issue) === kind);
  if (kind === 'ontology' && owned.some(nrpLifecycleOnEntity)) {
    if (index) chosen.push(index);
    for (const file of catalog) if (file.id !== 'index') chosen.push(file);
    return chosen;
  }
  if (index && (kind === 'journeys' || kind === 'ontology')) chosen.push(index);
  for (const file of catalog) {
    if (file.id === 'index') continue;
    if (cited.has(file.id) || (!cited.size && catalog.length === 1)) chosen.push(file);
  }
  return chosen;
}

/**
 * A repair that edits only the index does not answer an error about a file.
 * Returns the refusal, or null when the edit touches a cited file or the error is about the index.
 */
export function nrpIndexOnlyRepairMessage(
  kind: NrpArtifactKind,
  issues: readonly NrpGateIssue[],
  edited: readonly { id: string }[],
): string | null {
  if (!edited.length || edited.some(file => file.id !== 'index')) return null;
  const owned = nrpFreshIssues(issues).filter(issue => nrpIssueOwner(issue) === kind);
  if (owned.length && owned.every(issue => issue.path.split(/[./[\]]/u).includes('index') || issue.path.includes('Index'))) {
    return null;
  }
  return `Repair changed only the index. ${nrpRepairAsk(owned)}`;
}

export function buildNrpRepairHumanPrompt(
  request: string,
  kind: NrpArtifactKind,
  issues: readonly NrpGateIssue[],
  catalog: readonly NrpRepairFile[],
  allowed: readonly string[] = [],
  shape: { rule: string; file: { id: string; artifact: unknown } } | null = null,
  earlier: readonly string[] = [],
  references: readonly string[] = [],
  mapsSection = '',
  newObjects = '',
  userLanguage?: string | null,
): string {
  const lines = nrpRepairIssueLines(issues, kind, catalog);
  const files = nrpRepairPromptFiles(kind, issues, catalog);
  const languageLine = nrpModuleLanguageLine(userLanguage);
  const parts = [
    `Kind: ${kind}`,
    `Request:\n${request}`,
    ...(languageLine ? [languageLine] : []),
    `Verification:\n${lines.join('\n')}`,
    'A pointer is inside the named file. It is not a path through the whole kind.',
  ];
  if (earlier.length) {
    parts.push(`Earlier verification:\n${earlier.join('\n')}\nThe error set changed since the previous repair of this kind.`);
  }
  if (allowed.length) parts.push(`Allowed files: ${allowed.join(', ')}`);
  parts.push(...references);
  if (kind === 'integration' && mapsSection) parts.push(mapsSection);
  if (newObjects) parts.push(newObjects);
  if (issues.some(issue => issue.code === 'NS5_JOURNEY_TWIN' || issue.code === 'NS5_JOURNEY_STEP_KIND')) {
    parts.push(NRP_JOURNEY_RULES);
  }
  if (issues.some(issue => issue.code === 'NS5_JOURNEY_EVIDENCE')) {
    parts.push(NRP_JOURNEY_EVIDENCE);
  }
  if (issues.some(issue => issue.code === 'NS5_JOURNEY_TWIN')) {
    parts.push(nrpOccupiedSignatureBlock(catalog, twinActors(issues)));
  }
  if (shape) {
    parts.push(`${shape.rule}\nSibling ${shape.file.id} (reference only):\n${nrpJsonValueBlock(shape.file.artifact)}`);
  }
  parts.push(`Files:\n${files.map(file => `${file.id}\n${nrpJsonValueBlock(file.artifact)}`).join('\n')}`);
  return parts.join('\n\n');
}

function nrpRepairIssueLines(
  issues: readonly NrpGateIssue[],
  kind: NrpArtifactKind,
  catalog: readonly NrpRepairFile[],
): string[] {
  return nrpFreshIssues(issues)
    .filter(issue => nrpIssueOwner(issue) === kind)
    .map(issue => {
      const located = nrpLocateIssue(kind, issue.path, catalog);
      if (!located) return `${issue.code} ${issue.path}: ${issue.message}`;
      return `${issue.code} file: ${located.file} pointer: ${located.pointer}: ${issue.message}`;
    });
}

/** The journeys of a twin group that were already in the module before this request. Empty when no group names one. */
export function nrpTwinExisting(issues: readonly NrpGateIssue[], baseJourneyIds: readonly string[]): string[] {
  const existing: string[] = [];
  for (const issue of issues) {
    if (issue.code !== 'NS5_JOURNEY_TWIN') continue;
    const match = /^Journeys (.+?) are twins/u.exec(issue.message);
    if (!match) continue;
    for (const id of match[1].split(',').map(item => item.trim())) {
      if (baseJourneyIds.includes(id) && !existing.includes(id)) existing.push(id);
    }
  }
  return existing;
}

/** What the user reads when nothing was written: the journey that already exists for a twin, else the reason. */
export function nrpStopSummary(
  reason: string,
  issues: readonly NrpGateIssue[],
  baseJourneyIds: readonly string[],
  userLanguage: string | null | undefined,
): string {
  const existing = nrpTwinExisting(issues, baseJourneyIds);
  return existing.length ? promptTwinSummary(userLanguage, existing) : promptHoldSummary(reason, userLanguage);
}

function twinActors(issues: readonly NrpGateIssue[]): string[] {
  const actors: string[] = [];
  for (const issue of issues) {
    if (issue.code !== 'NS5_JOURNEY_TWIN') continue;
    const match = /same actor \(([^)]+)\)/u.exec(issue.message);
    if (match && !actors.includes(match[1])) actors.push(match[1]);
  }
  return actors;
}

function nrpRepairAsk(issues: readonly NrpGateIssue[]): string {
  const text = issues.map(issue => `${issue.code} ${issue.message}`).join('\n');
  if (/twin|unique/iu.test(text)) {
    return 'A twin error asks you to extend the journey that already existed with what the request adds, and to remove the redundant file. Change the actor, the entity, or the operations only when the request is about something different; an act step that applies a transition counts with that transition, so journeys that apply different transitions of one entity are not twins. A uniqueness error asks you to change the cited file or remove the redundant one.';
  }
  if (/unknown|reference|not found|missing/iu.test(text)) {
    return 'A reference error asks you to create or correct the file the error names.';
  }
  if (!issues.length) return 'Change one of the files the error names.';
  return issues.map(issue => `${issue.code}: ${issue.message}`).join(' ');
}

function idInText(hay: string, id: string): boolean {
  const escaped = id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(^|[^A-Za-z0-9_])${escaped}([^A-Za-z0-9_]|$)`, 'u').test(hay);
}

export const NRP_REPAIR_SYSTEM_PROMPT = `<!-- modelType: reasoning -->
Repair the L4 files named in the message. The full user request is in the message. Keep every rule and value the request does not change.
Call submitNrpEdit. Return small operations. Do not repeat a file.
operations is a list of {file, op, pointer, expected, value, reason}. Every field is required. Use null for expected or value when it does not apply.
op is set, add, remove, or create.
pointer is an RFC 6901 pointer. add on a list ends with /- or with an index from 0 through the list length, which inserts before that item. add on an object ends with the new key.
value is the JSON value at the pointer: an object, list, text, number, boolean, or null, not a text that contains JSON. It is read for set, add, and create; for create it is the whole new file as an object. expected is the current JSON value at the pointer, written the same way; it is read for set and remove and must match the file. In the other cases the field is ignored and is null.
A twin error asks you to extend the journey that already existed with what the request adds, and to remove the redundant file. Change the actor, the entity, or the operations only when the request is about something different; an act step that applies a transition counts with that transition, so journeys that apply different transitions of one entity are not twins. A uniqueness error asks you to change the cited file or remove the redundant one.
A reference error asks you to create or correct the file the error names.
An error that is not about the index is not fixed by editing only the index.
${NRP_JSON_FENCE_NOTE}`;

export function buildNrpRepairTool(): mls.msg.LLMTool {
  return createNs4FlexibleWorkerTool(
    NRP_EDIT_TOOL,
    'Return small JSON operations that repair the named files. Do not return a file.',
    NRP_EDIT_SCHEMA,
  );
}


