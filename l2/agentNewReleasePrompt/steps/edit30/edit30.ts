/// <mls fileReference="_102035_/l2/agentNewReleasePrompt/steps/edit30/edit30.ts" enhancement="_blank" />

import { ddm } from '/_102034_/l4/ontology/ddm.defs.js';
import { mdm } from '/_102034_/l4/ontology/mdm.defs.js';
import { tdm } from '/_102034_/l4/ontology/tdm.defs.js';
import { normalizeNs5OntologyEntityV3 } from '/_102035_/l2/solution/gates/ontology30/contractsV3.js';
import { deriveOntologyPlan } from '/_102035_/l2/solution/candidate/ontologyPlanDerive.js';
import { adoptSharedTypes, readSharedTypes, type SharedTypes } from '/_102035_/l2/solution/helpers/sharedTypes.js';
import type { Ns5OntologyEntityV3, Ns5OntologyIndexV3 } from '/_102035_/l2/solution/types.js';
import type { Ns5OntologyV3Kind } from '/_102035_/l2/solution/gates/ontology30/contractsV3.js';
import { NS5_WORKFLOW_RECEIVES_FORM } from '/_102035_/l2/solution/helpers/workflowReceivesForm.js';
import { NS5_LIFECYCLE_FORM } from '/_102035_/l2/solution/helpers/ontologyLifecycleForm.js';
import { NS5_STEP_WRITES_FORM } from '/_102035_/l2/solution/helpers/journeyStepForm.js';
import { ns5JourneyStepOperation } from '/_102035_/l2/solution/gates/journeys20/contracts.js';
import { NRP_AGENT_NAME, NRP_CANDIDATE_REL, parseNrpInvocation } from '/_102035_/l2/agentNewReleasePrompt/helpers/invocation.js';
import { loadNrpArtifacts } from '/_102035_/l2/agentNewReleasePrompt/helpers/artifacts.js';
import { readL5Project } from '/_102035_/l2/solution/lib.js';
import { applyNrpMechanical, nrpFreeTextHits, nrpModelKinds, type NrpTextMark } from '/_102035_/l2/agentNewReleasePrompt/helpers/mechanical.js';
import type { NrpModuleArtifacts } from '/_102035_/l2/agentNewReleasePrompt/helpers/compactIndex.js';
import type { NrpAppliedEdit } from '/_102035_/l2/agentNewReleasePrompt/helpers/releaseGate.js';
import { promptLanguage } from '/_102035_/l2/agentNewReleasePrompt/helpers/promptSummary.js';
import { pipelineJsonFileForProject, setModuleRoot } from '/_102035_/l2/solution/fs.js';
import { recordNrpAnswer } from '/_102035_/l2/agentNewReleasePrompt/helpers/answerLog.js';
import { ns5IntegrationSchemaVersion, ns5UpgradeArrivalForm } from '/_102035_/l2/solution/gates/integration70/contracts.js';
import {
  NS5_INTEGRATION_SCHEMA_VERSION,
  NS5_INTEGRATION_SCHEMA_VERSION_V4,
  NS5_INTEGRATION_SCHEMA_VERSION_V5,
  type Ns5IntegrationConnection,
  type Ns5IntegrationExternalSystem,
  type Ns5IntegrationItem,
} from '/_102035_/l2/solution/types.js';
import { createNs4FlexibleWorkerTool, unwrapNs4FlexibleWorkerPayload } from '/_102035_/l2/solution/helpers/ns4WorkerTools.js';
import { NRP_JSON_FENCE_NOTE, nrpJsonValueBlock } from '/_102035_/l2/agentNewReleasePrompt/helpers/jsonBlock.js';
import { unwrapNrpResult } from '/_102035_/l2/agentNewReleasePrompt/helpers/unwrapResult.js';
import { nrpJourneyFileShapes, nrpNewObjectBlock } from '/_102035_/l2/agentNewReleasePrompt/helpers/newObjectShapes.js';
import { nrpShapeIssues } from '/_102035_/l2/agentNewReleasePrompt/helpers/shapeCheck.js';
import { nrpIntegrationMapsSection, readNrpIntegrationMaps } from '/_102035_/l2/agentNewReleasePrompt/helpers/integrationMaps.js';
import {
  NRP_ARTIFACT_KINDS,
  type NrpArtifactKind,
  type NrpNewId,
  type NrpNewIdKind,
  type NrpTriage,
  normalizeNrpTriage,
  recordNrpTriageRefusal,
} from '/_102035_/l2/agentNewReleasePrompt/steps/triage20/triage20.js';

export const NRP_EDIT_TOOL = 'submitNrpEdit' as const;

export interface NrpEditOrder {
  mode: 'apply' | 'model';
  kind: NrpArtifactKind | null;
  triage: NrpTriage;
}

export interface NrpEditFollow {
  mode: 'apply' | 'model';
  kind: NrpArtifactKind | null;
}

export interface NrpEditCursor extends NrpEditOrder {
  rest: NrpEditFollow[];
  applied: NrpAppliedEdit[];
  attempts?: number;
  editErrors?: string[];
  pendingCreates?: string[];
}

export const NRP_JOURNEY_SHAPE = 'The new file has the same shape as the sibling (schemaVersion, journeyId, business with actorRef, title, goal, entry, steps and outcome).';
export const NRP_ONTOLOGY_SHAPE = 'The new file has the same shape as the sibling (schemaVersion, moduleName, entityId, and the same sections the sibling uses).';
/** Step kinds the journey gate accepts, and the twin rule it enforces. The gate constant is not exported. */
export const NRP_JOURNEY_RULES = 'A journey step kind is locate, inspect, act, decide, handoff, or explain. A journey whose group is settings may also have crud and crudDeactivate, one step for each register: the person lists, adds and corrects its records; crud deletes them, and crudDeactivate takes them out of use and brings them back. crudDeactivate always has deactivate, with where (module or organization), why, and confirm, which is what the person reads before confirming. crud never has it. explain: the step only explains something to the person; it reads and writes nothing. Its entity is what the explanation is about, and its description is the intention (what the person needs to understand at that point), not the final text. Use it only when the request asks for an explanation or a guidance step. A new journey cannot share the same actor and the same set of operations (kind plus entity) as another journey; an act step that applies a transition counts with that transition (act:Entity#transition), so two journeys that apply different transitions of one entity are not the same. When a journey of that actor already does what the request asks for, extend that journey with what the request adds (a filter, a column, an action) and do not create another one. Make a separate journey only when the request is about a different actor, entity, or operations. Do not invent a step kind. If the request does not say who acts, ask; do not pick an actor.';
/** Outcome evidence, the same sentence in the edit that creates a journey and in the repair of NS5_JOURNEY_EVIDENCE. */
export const NRP_JOURNEY_EVIDENCE = 'Every journey has an outcome with a statement and observable evidence. evidence is a list of one or more short texts: never empty, never objects. For a journey made only of explain steps, the evidence is what the person can say or do after reading.';
/** Arrival shape for an integration edit. The model sees the current file, which may still use the old pair. */
export const NRP_INTEGRATION_SHAPE = 'An arrival is an inbound row or a connections row with direction serve. It says what it does to each entity in entityEffects: a list of { entityId, effects }, one entry per entity, an entity may have several effects (inbound: create, update, transition; serve: list, read, create, update, remove). When the request changes what an arrival does, write entityEffects and remove the old writes and effect (inbound) or entityRefs and effect (serve) of that row. An arrival that only informs and writes nothing has entityEffects []. An entity that lives outside the module is not written by an arrival. call rows keep entityRefs and effect. An inbound event from a sibling module may carry maps: a list of { field, from } rows, one for each required field of an entity the arrival creates; field is <Entity>.<path> of this module, from is <ProducerEntity>.<path> in the record the producer publishes, and from is an empty string when the producer has no such data. When `from` is empty, `whenMissing` says what this module does without it. `source` is `fixed` (a value this module always writes), `computed` (calculated from what did arrive), `person` (someone completes it later) or `none` (the record begins without it), and `how` says it in one sentence: which value, from what, who completes it and in which journey, or how the record begins. When `from` is filled, leave `whenMissing` out. `outbound.on` is the entity record at that transition or create, and `carries` lists the fields of that record that another module may count on. The facts the act produced, as `<Entity>.<path>`: what identifies the record, who it is about when the record knows it, what changed, the values and when. Whoever receives the event cannot read this module\'s database, so an id alone tells it nothing. A field the record does not have is never listed.';
/** Introduces the shared lifecycle text. The text itself is `NS5_LIFECYCLE_FORM`, the one the ontology30 prompt uses. */
export const NRP_LIFECYCLE_INTRO = 'How an entity declares a lifecycle: `lifecycleStates` and `transitions` are properties at the top of the entity file, next to `record`. There is no `lifecycle` block. `required: true` on a field means that no record can be created without it. A field that only a transition asks for goes in its `payload` and is not `required`; the `description` of the transition says that it has to be given.';
/** Shown with the signatures the code already measured for the actor. */
export const NRP_NEW_SIGNATURE_RULE = 'a jornada nova precisa de uma assinatura que não esteja na lista';

/** A workflow task that does more than one thing to an entity says so in entityEffects, beside entityRef and effect. */
export const NRP_WORKFLOW_EFFECTS_SHAPE = 'A mechanical or llm task says what it does in entityRef and effect. When it does more than one thing to an entity (it creates the record the first time and updates it afterwards), it also carries entityEffects: a list of { entityId, effects } whose first entry is the entity of entityRef and whose effects include effect. Add entityEffects with an add operation and keep entityRef and effect.';

export const NRP_EDIT_OPS = ['set', 'add', 'remove', 'create'] as const;
export type NrpEditOp = typeof NRP_EDIT_OPS[number];

export const NRP_EDIT_OP_LIMIT = 40;
export const NRP_EDIT_JSON_LIMIT = 6000;
export const NRP_EDIT_REASON_LIMIT = 300;

export const NRP_EDIT_SCHEMA: Record<string, unknown> = {
  $id: 'https://collab.codes/schemas/agentNewReleasePrompt/edit/2026-12-04-nrp-edit-ops-v2',
  type: 'object',
  additionalProperties: false,
  required: ['operations'],
  properties: {
    operations: {
      type: 'array',
      maxItems: NRP_EDIT_OP_LIMIT,
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['file', 'op', 'pointer', 'expected', 'value', 'reason'],
        properties: {
          file: { type: 'string', minLength: 1 },
          op: { type: 'string', enum: [...NRP_EDIT_OPS] },
          pointer: { type: 'string' },
          // Any JSON value (no `type`): an object, list, text, number, boolean or null. The size limit is checked in `readOperations`.
          expected: {},
          value: {},
          reason: { type: 'string', maxLength: NRP_EDIT_REASON_LIMIT },
        },
      },
    },
  },
};

export const NRP_EDIT_SYSTEM_PROMPT = `<!-- modelType: reasoning -->
Edit the L4 files named in the message. You receive only those files, the intent, and the target ids.
Call submitNrpEdit. Return small operations. Do not repeat a file.
operations is a list of {file, op, pointer, expected, value, reason}. Every field is required. Use null for expected or value when it does not apply.
op is set, add, remove, or create.
file is the id you were given: the entity id or the journey id, index for that kind's index, or the kind name for a single file: rules, access, workflows, integration.
A file is allowed when triage named it, when the message marks it so its text stops citing a term, or when triage creates it. Stay inside that list.
pointer is an RFC 6901 pointer inside that file. add on a list ends with /- or with an index from 0 through the list length, which inserts before that item. add on an object ends with the new key.
value is the JSON value at the pointer: an object, list, text, number, boolean, or null, not a text that contains JSON. It is read for set, add, and create. expected is the current JSON value at the pointer, written the same way; it is read for set and remove and must match the file. In the other cases the field is ignored and is null.
create adds a journey file or an ontology entity when Creates lists that id, or when this same list adds that id to the index. Its pointer is empty and its value is the whole new file as an object. When the message includes a sibling, the new file uses that shape. The sibling is a reference, not an example module.
Change only what the request requires. Keep every other value.
When the message lists marked texts, rewrite only those texts so they no longer cite the named item.
Do not invent an example module.
${NRP_JSON_FENCE_NOTE}`;

export interface NrpEditFile {
  id: string;
  artifact: unknown;
}

export interface NrpFileScope {
  present: string[];
  creates: string[];
  files: NrpEditFile[];
}

/** One line after `Request:`. Empty when the module has no language, so existing prompts stay byte-identical. */
export function nrpModuleLanguageLine(userLanguage?: string | null): string {
  const language = (userLanguage ?? '').trim();
  if (!language) return '';
  return `Module language: ${language}. Write every human-facing value (title, goal, description, statement, evidence) in that language, whatever the language of the request. Ids stay lowerCamel. Entities stay UpperCamel.`;
}

export function buildNrpEditHumanPrompt(
  request: string,
  triage: NrpTriage,
  kind: NrpArtifactKind,
  files: readonly NrpEditFile[],
  textMarks: readonly NrpTextMark[] = [],
  creates: readonly string[] = [],
  editErrors: readonly string[] = [],
  reference: NrpEditFile | null = null,
  occupied: readonly NrpEditFile[] | null = null,
  mapsSection = '',
  userLanguage?: string | null,
  /** Document codes of the project. Absent: the request stays as it was. */
  docCodes: readonly string[] | null = null,
): string {
  const marked = textMarks.filter(mark => mark.kind === kind);
  const lines = [
    `Kind: ${kind}`,
    `Intent: ${triage.intent || ''}`,
    `Targets:\n${nrpJsonValueBlock(triage.targets)}`,
    `Creates:\n${nrpJsonValueBlock(creates)}`,
    `Request:\n${request}`,
  ];
  const languageLine = nrpModuleLanguageLine(userLanguage);
  if (languageLine) lines.push(languageLine);
  if (triage.newIds?.length) {
    lines.push(`New ids (use exactly these ids; do not invent another for the same thing):\n${triage.newIds.map(item => `${item.id} — ${item.kind}, declared in ${item.owner}`).join('\n')}`);
  }
  if (marked.length) {
    lines.push(`Marked texts:\n${marked.map(mark => `${mark.path} — adjust the text so it does not cite ${mark.item}:\n${nrpJsonValueBlock(mark.text)}`).join('\n')}`);
  }
  lines.push(`Allowed files:\n${files.map(file => `${file.id} — ${nrpFileReason(file, kind, marked, creates)}`).join('\n')}`);
  if (kind === 'journeys' && creates.length) {
    lines.push(NRP_JOURNEY_RULES);
    lines.push(NRP_JOURNEY_EVIDENCE);
    lines.push(nrpOccupiedSignatureBlock(occupied ?? files));
  }
  if (kind === 'integration') lines.push(NRP_INTEGRATION_SHAPE);
  if (kind === 'integration' && mapsSection) lines.push(mapsSection);
  if (kind === 'ontology') lines.push(`${NRP_LIFECYCLE_INTRO}\n${NS5_LIFECYCLE_FORM}`);
  if (kind === 'ontology' && docCodes) {
    const sharedSection = nrpSharedTypesSection(files, docCodes);
    if (sharedSection) lines.push(sharedSection);
  }
  if (kind === 'journeys') lines.push(NS5_STEP_WRITES_FORM);
  if (kind === 'workflows') lines.push(NS5_WORKFLOW_RECEIVES_FORM, NRP_WORKFLOW_EFFECTS_SHAPE);
  // The form of the objects this change creates (l4_p4_295): only when the triage listed a new id of this kind.
  const existingJourneyIds = kind === 'journeys' ? (occupied ?? files).map(file => file.id) : [];
  const newObjects = nrpNewObjectBlock(kind, triage.newIds, existingJourneyIds);
  // l4_p4_309: the same journey shape, when the triage did not announce a new journey.
  const journeyForm = nrpJourneyFormUnannounced(kind, files, creates, editErrors, triage.newIds, existingJourneyIds);
  if (newObjects) lines.push(newObjects);
  else if (journeyForm) lines.push(nrpJourneyFileShapes());
  if (creates.length && reference) {
    const rule = kind === 'journeys' ? NRP_JOURNEY_SHAPE : NRP_ONTOLOGY_SHAPE;
    lines.push(`${rule}\nSibling ${reference.id} (reference only; do not edit it unless it is an allowed file):\n${nrpJsonValueBlock(reference.artifact)}`);
  } else if (journeyForm) {
    const sibling = reference
      ? `\nSibling ${reference.id} (reference only; do not edit it unless it is an allowed file):\n${nrpJsonValueBlock(reference.artifact)}`
      : '';
    lines.push(`${NRP_JOURNEY_SHAPE}${sibling}`);
    lines.push(NRP_JOURNEY_EVIDENCE);
  }
  if (editErrors.length) {
    lines.push(`Previous operations were refused:\n${editErrors.join('\n')}\nSubmit a corrected list. The request is unchanged.`);
  }
  lines.push(`Files:\n${files.map(file => `${file.id}\n${nrpJsonValueBlock(file.artifact)}`).join('\n')}`);
  return lines.join('\n\n');
}

export function buildNrpEditTool(): mls.msg.LLMTool {
  return createNs4FlexibleWorkerTool(
    NRP_EDIT_TOOL,
    'Return small JSON operations for the named files. Do not return a file.',
    NRP_EDIT_SCHEMA,
  );
}

const SINGLE_FILE: Partial<Record<NrpArtifactKind, true>> = {
  rules: true, access: true, workflows: true, integration: true,
};

export class NrpEditRefusal extends Error {
  readonly raw: unknown;
  readonly createIds: string[];

  constructor(message: string, raw: unknown, createIds: readonly string[] = []) {
    super(message);
    this.name = 'NrpEditRefusal';
    this.raw = raw;
    this.createIds = [...createIds];
  }
}

/** Files the model may see: triage targets, files with a text mark, and files triage creates. */
export function nrpFileScope(
  artifacts: NrpModuleArtifacts,
  kind: NrpArtifactKind,
  triage: NrpTriage,
  textMarks: readonly NrpTextMark[] = [],
  pendingCreates: readonly string[] = [],
): NrpFileScope {
  if (SINGLE_FILE[kind]) {
    const id = kind;
    return { present: [id], creates: [], files: [{ id, artifact: artifactSlice(artifacts, kind) }] };
  }
  if (kind === 'ontology') return ontologyScope(artifacts, triage, textMarks, pendingCreates);
  return journeyScope(artifacts, triage, textMarks, pendingCreates);
}

/**
 * l4_p4_309: a journeys edit that did not get the announced shape. True when this call creates nothing and the
 * triage named no new journey, and either no journey file is in scope or the previous try was refused for the shape of a new file.
 */
export function nrpJourneyFormUnannounced(
  kind: NrpArtifactKind,
  files: readonly { id: string }[],
  creates: readonly string[],
  editErrors: readonly string[],
  newIds: readonly { id: string; kind: string; owner: string }[] | undefined,
  existingJourneyIds: readonly string[],
): boolean {
  if (kind !== 'journeys' || creates.length) return false;
  if (nrpNewObjectBlock(kind, newIds as NrpTriage['newIds'], existingJourneyIds)) return false;
  const noTarget = files.every(file => file.id === 'index');
  const shapeRefusal = editErrors.some(line => line.includes('A new journey file needs '));
  return noTarget || shapeRefusal;
}

/** Sibling shown with a file this edit creates, and with a journeys edit that did not get the announced shape. */
export function nrpEditShapeReference(
  artifacts: NrpModuleArtifacts,
  kind: NrpArtifactKind,
  scope: NrpFileScope,
  editErrors: readonly string[],
  newIds: NrpTriage['newIds'],
): NrpEditFile | null {
  const existing = kind === 'journeys' ? artifacts.journeys.map(journey => journey.journeyId) : [];
  const unannounced = nrpJourneyFormUnannounced(kind, scope.files, scope.creates, editErrors, newIds, existing);
  if (!scope.creates.length && !unannounced) return null;
  return nrpShapeReference(artifacts, kind);
}

/** One existing file of this kind, used as the shape of a file the edit creates. */
export function nrpShapeReference(artifacts: NrpModuleArtifacts, kind: NrpArtifactKind): NrpEditFile | null {
  if (kind === 'journeys') {
    const journey = artifacts.journeys[0];
    return journey ? { id: journey.journeyId, artifact: journey } : null;
  }
  if (kind === 'ontology') {
    const entity = artifacts.entities[0];
    return entity ? { id: entity.entityId, artifact: entity } : null;
  }
  return null;
}

/** File id of a text mark. The path is the one `applyNrpMechanical` recorded on the same module. */
export function nrpMarkFileId(artifacts: NrpModuleArtifacts, path: string): string | null {
  const entity = /^\$\.entities\[(\d+)\]/u.exec(path);
  if (entity) return artifacts.entities[Number(entity[1])]?.entityId ?? null;
  const journey = /^\$\.journeys\[(\d+)\]/u.exec(path);
  if (journey) return artifacts.journeys[Number(journey[1])]?.journeyId ?? null;
  if (path.startsWith('$.rules')) return 'rules';
  if (path.startsWith('$.access')) return 'access';
  if (path.startsWith('$.workflows')) return 'workflows';
  if (path.startsWith('$.integration')) return 'integration';
  if (path.startsWith('$.ontologyIndex') || path.startsWith('$.journeyIndex')) return 'index';
  return null;
}

/** Marks whose term is still in the file after this edit. An empty file list leaves every mark. */
export function nrpUnresolvedTextMarks(
  kind: NrpArtifactKind,
  scope: NrpFileScope,
  marks: readonly NrpTextMark[],
  edited: readonly NrpEditFile[],
  artifacts: NrpModuleArtifacts,
): Array<{ file: string; path: string; term: string; text: string }> {
  const byId = new Map(scope.files.map(file => [file.id, file.artifact]));
  for (const file of edited) byId.set(file.id, file.artifact);
  const rows: Array<{ file: string; path: string; term: string; text: string }> = [];
  const seen = new Set<string>();
  for (const mark of marks) {
    if (mark.kind !== kind) continue;
    const file = nrpMarkFileId(artifacts, mark.path);
    if (!file) continue;
    const artifact = byId.get(file);
    if (artifact === undefined) continue;
    for (const hit of nrpFreeTextHits(artifact, [mark.item], mark.scope)) {
      const key = `${file}\n${hit.path}\n${hit.term}`;
      if (seen.has(key)) continue;
      seen.add(key);
      rows.push({ file, path: hit.path, term: hit.term, text: hit.text });
    }
  }
  return rows;
}

export interface NrpEditOperation {
  file: string;
  op: NrpEditOp;
  pointer: string;
  /** The current JSON value at the pointer. Read for `set` and `remove`; null when it does not apply. */
  expected: unknown;
  /** The JSON value to write; for `create`, the whole file as an object. Read for `set`, `add` and `create`; null when it does not apply. */
  value: unknown;
  reason: string;
}

/** One more model call after a refused operation list. A second refusal stops the edit. */
export function nextNrpEditAfterRefusal(
  order: NrpEditCursor,
  message: string,
  createIds: readonly string[] = [],
): NrpEditCursor | null {
  if ((order.attempts || 0) >= 1) return null;
  const pendingCreates = [...(order.pendingCreates || [])];
  for (const id of createIds) if (!pendingCreates.includes(id)) pendingCreates.push(id);
  return { ...order, attempts: 1, editErrors: [message], pendingCreates };
}

/**
 * A new index id needs a new file, and a new file needs an index id.
 * The caller retries the edit once with `createIds` before the gate runs.
 */
export function nrpIndexFileGaps(
  kind: NrpArtifactKind,
  scope: NrpFileScope,
  edited: readonly NrpEditFile[],
): { messages: string[]; createIds: string[] } {
  if (kind !== 'journeys' && kind !== 'ontology') return { messages: [], createIds: [] };
  const after = new Map(scope.files.map(file => [file.id, file.artifact]));
  const beforeIds = indexIdSet(kind, after.get('index'));
  const beforeFiles = new Set([...after.keys()].filter(id => id !== 'index'));
  for (const file of edited) after.set(file.id, file.artifact);
  const afterIds = indexIdSet(kind, after.get('index'));
  const afterFiles = new Set([...after.keys()].filter(id => id !== 'index'));
  const messages: string[] = [];
  const createIds: string[] = [];
  for (const id of afterIds) {
    if (beforeIds.has(id) || afterFiles.has(id)) continue;
    messages.push(`Index lists ${id} but the file was not created.`);
    createIds.push(id);
  }
  for (const id of afterFiles) {
    if (beforeFiles.has(id) || afterIds.has(id)) continue;
    messages.push(`File ${id} was created but the index does not list it.`);
  }
  return { messages, createIds };
}

export interface NrpJourneySignature {
  journeyId: string;
  actorRef: string;
  signature: string;
}

/** Ordered operation set (`kind:entity`, `act:Entity#transition` for a transition), joined with `+`; the same count as the journeys20 gate. Empty when the journey has no operation. */
export function nrpJourneySignature(file: { id: string; artifact: unknown }): NrpJourneySignature | null {
  if (!isRecord(file.artifact)) return null;
  const business = file.artifact.business;
  if (!isRecord(business) || typeof business.actorRef !== 'string' || !business.actorRef) return null;
  if (!Array.isArray(business.steps)) return null;
  const parts = [...new Set(business.steps.map(step => (isRecord(step) ? ns5JourneyStepOperation(step) : '')).filter(Boolean))].sort();
  if (!parts.length) return null;
  const journeyId = typeof file.artifact.journeyId === 'string' && file.artifact.journeyId
    ? file.artifact.journeyId
    : file.id;
  return { journeyId, actorRef: business.actorRef, signature: parts.join('+') };
}

/** Signatures already used, grouped by actor. `actors` limits the list to the journey being repaired. */
export function nrpOccupiedSignatureBlock(
  files: readonly { id: string; artifact: unknown }[],
  actors: readonly string[] = [],
): string {
  const wanted = actors.length ? new Set(actors) : null;
  const groups = new Map<string, Map<string, string[]>>();
  for (const file of files) {
    if (file.id === 'index') continue;
    const signature = nrpJourneySignature(file);
    if (!signature) continue;
    if (wanted && !wanted.has(signature.actorRef)) continue;
    const bySignature = groups.get(signature.actorRef) || new Map<string, string[]>();
    const ids = bySignature.get(signature.signature) || [];
    if (!ids.includes(signature.journeyId)) ids.push(signature.journeyId);
    bySignature.set(signature.signature, ids);
    groups.set(signature.actorRef, bySignature);
  }
  const lines: string[] = [];
  for (const actor of [...groups.keys()].sort()) {
    const bySignature = groups.get(actor);
    if (!bySignature) continue;
    for (const signature of [...bySignature.keys()].sort()) {
      lines.push(`${actor}: ${signature} em ${bySignature.get(signature)?.join(', ')}`);
    }
  }
  return `Occupied signatures:\n${lines.join('\n') || '(none)'}\n${NRP_NEW_SIGNATURE_RULE}`;
}

/**
 * A created journey that repeats an occupied signature of the same actor.
 * The caller retries the edit once with this text before the gate runs.
 */
export function nrpCreatedTwinMessage(scope: NrpFileScope, edited: readonly NrpEditFile[]): string | null {
  const created = new Set(edited.filter(file => scope.creates.includes(file.id)).map(file => file.id));
  if (!created.size) return null;
  const merged = new Map(scope.files.map(file => [file.id, file.artifact]));
  for (const file of edited) merged.set(file.id, file.artifact);
  const signatures = [...merged.entries()]
    .filter(([id]) => id !== 'index')
    .map(([id, artifact]) => nrpJourneySignature({ id, artifact }))
    .filter((item): item is NrpJourneySignature => !!item);
  const clashes = signatures.filter(item =>
    created.has(item.journeyId)
    && signatures.some(other => other.journeyId !== item.journeyId && other.actorRef === item.actorRef && other.signature === item.signature),
  );
  if (!clashes.length) return null;
  const occupied = [...merged.entries()]
    .filter(([id]) => id !== 'index' && !created.has(id))
    .map(([id, artifact]) => ({ id, artifact }));
  const actors = [...new Set(clashes.map(item => item.actorRef))];
  const why = clashes.map(item => `Journey ${item.journeyId} repeats the occupied signature ${item.signature} of ${item.actorRef}.`).join('\n');
  const existing = [...new Set(clashes.flatMap(item => signatures
    .filter(other => !created.has(other.journeyId) && other.actorRef === item.actorRef && other.signature === item.signature)
    .map(other => other.journeyId)))];
  const extend = `Extend ${existing.join(', ')} with what the request adds and do not create ${[...created].join(', ')}.`;
  return `${why}\n${extend}\n${nrpOccupiedSignatureBlock(occupied, actors)}`;
}

/**
 * l4_p4_296: the form check of the edited files (`nrpShapeIssues`) refuses the answer with the path of each field a gate would throw on.
 * By default it drops the lines the file already had before the edit: the files of the edit step are the module as it is on disk, and a
 * defect that was already there is not the answer's (the gate comparison with the base lets such an edit pass today). `wholeFile` keeps
 * every line; the gate repair sets it, because its files already carry the defect the repair has to remove.
 * `triage` says who declares each new id: see `splitForeignCreates`. A dropped `create` is one of the `reasons`, in `language`.
 */
export function normalizeNrpEdit(
  kind: NrpArtifactKind,
  value: unknown,
  scope: NrpFileScope,
  options: { wholeFile?: boolean; triage?: Pick<NrpTriage, 'newIds' | 'artifacts'>; language?: string | null; shared?: SharedTypes } = {},
): { files: NrpEditFile[]; reasons: string[] } {
  try {
    const { operations, foreign } = splitForeignCreates(kind, readOperations(value), options.triage);
    const working = new Map<string, { artifact: unknown; created: boolean }>();
    for (const file of scope.files) working.set(file.id, { artifact: cloneJson(file.artifact), created: false });
    const creates = operations.filter(operation => operation.op === 'create');
    for (const operation of operations) {
      if (operation.op !== 'create') applyOperation(kind, scope, working, operation);
    }
    for (const operation of creates) applyOperation(kind, scope, working, operation, options.triage);
    const files: NrpEditFile[] = [];
    const shape: string[] = [];
    for (const [id, item] of working) {
      if (kind === 'integration' && isRecord(item.artifact)) upgradeIntegrationArrivals(item.artifact);
      const before = scope.files.find(file => file.id === id);
      if (kind === 'ontology') dropFalseRequired(item.artifact, before?.artifact);
      if (!item.created && before && sameJson(before.artifact, item.artifact)) continue;
      if (kind === 'ontology' && options.shared) item.artifact = adoptSharedTypes(item.artifact, options.shared);
      if (kind === 'integration' && isRecord(item.artifact)) {
        assertIntegrationSystemKeys(item.artifact, before?.artifact);
        refreshIntegrationSchemaVersion(item.artifact);
      }
      assertFile(kind, id, item.artifact);
      const known = !options.wholeFile && before && !item.created ? new Set(nrpShapeIssues(kind, id, before.artifact)) : null;
      shape.push(...nrpShapeIssues(kind, id, item.artifact).filter(line => !known?.has(line)));
      files.push({ id, artifact: item.artifact });
    }
    if (shape.length) throw new NrpEditRefusal(shape.join('\n'), value);
    const reasons = [...new Set([
      ...operations.map(operation => operation.reason.trim()).filter(Boolean),
      ...foreign.map(item => foreignCreateNote(kind, item, options.language)),
    ])];
    return { files, reasons };
  } catch (error) {
    if (error instanceof NrpEditRefusal) throw error;
    throw new NrpEditRefusal(error instanceof Error ? error.message : String(error), value);
  }
}

/**
 * l4_p4_301: the contract of a field is `required?: true` (`MdmDefField`); `required: false` is the default and is written as no key, so an
 * edit that says it is normalized, not refused. Only a field whose base did not already say `required: false` is touched, the same scope as
 * the form check: a field the edit did not write stays as it is.
 */
function dropFalseRequired(artifact: unknown, base: unknown): void {
  const fieldsOf = (entity: unknown): unknown => (isRecord(entity) && isRecord(entity.record) ? entity.record.fields : undefined);
  const walk = (fields: unknown, before: unknown): void => {
    if (!isRecord(fields)) return;
    for (const [id, field] of Object.entries(fields)) {
      if (!isRecord(field)) continue;
      const earlier = isRecord(before) && isRecord(before[id]) ? before[id] : undefined;
      if (field.required === false && earlier?.required !== false) delete field.required;
      walk(field.fields, earlier?.fields);
    }
  };
  walk(fieldsOf(artifact), fieldsOf(base));
}

interface NrpForeignCreate {
  id: string;
  owner: NrpArtifactKind;
}

/**
 * l4_p4_434: a `create` of an id the triage lists as new for another kind leaves the list when this change edits that kind:
 * the call of the owner makes the file, in its own form. The other operations go on. With the owner outside `artifacts`
 * nobody else makes it, so the `create` stays and `createFile` judges it as any other.
 */
function splitForeignCreates(
  kind: NrpArtifactKind,
  operations: readonly NrpEditOperation[],
  triage?: Pick<NrpTriage, 'newIds' | 'artifacts'>,
): { operations: NrpEditOperation[]; foreign: NrpForeignCreate[] } {
  const foreign: NrpForeignCreate[] = [];
  const kept = operations.filter(operation => {
    if (operation.op !== 'create') return true;
    const owner = foreignOwner(kind, operation.file, triage?.newIds);
    if (!owner || !triage?.artifacts.includes(owner)) return true;
    foreign.push({ id: operation.file, owner });
    return false;
  });
  return { operations: kept, foreign };
}

/** The kind the triage says declares this new id, when it is not this one. */
function foreignOwner(kind: NrpArtifactKind, id: string, newIds: readonly NrpNewId[] = []): NrpArtifactKind | null {
  const listed = newIds.filter(item => item.id === id);
  if (listed.some(item => item.owner === kind)) return null;
  return listed[0]?.owner ?? null;
}

function foreignCreateNote(kind: NrpArtifactKind, item: NrpForeignCreate, language: string | null | undefined): string {
  return promptLanguage(language) === 'pt'
    ? `o create de ${item.id} saiu da edição de ${kind}: quem declara esse id é ${item.owner}`
    : `the create of ${item.id} was left out of the ${kind} edit: ${item.owner} declares that id`;
}

function readOperations(value: unknown): NrpEditOperation[] {
  const root = record(value, 'Edit payload');
  if (!Array.isArray(root.operations)) throw new Error('Edit payload must list operations.');
  if (root.operations.length > NRP_EDIT_OP_LIMIT) {
    throw new Error(`Edit payload has more than ${NRP_EDIT_OP_LIMIT} operations.`);
  }
  return root.operations.map(item => {
    const row = record(item, 'Edit operation');
    const file = requireText(row.file, 'Edit operation file');
    const op = row.op;
    if (typeof op !== 'string' || !NRP_EDIT_OPS.includes(op as NrpEditOp)) throw new Error('Edit operation op is not set, add, remove, or create.');
    const pointer = requireText(row.pointer, 'Edit operation pointer', true);
    const expected = readJsonValue(row, 'expected');
    const value = readJsonValue(row, 'value');
    const reason = requireText(row.reason, 'Edit operation reason', true);
    if (reason.length > NRP_EDIT_REASON_LIMIT) throw new Error(`Edit operation reason is longer than ${NRP_EDIT_REASON_LIMIT} characters.`);
    return { file, op: op as NrpEditOp, pointer, expected, value, reason };
  });
}

function applyOperation(
  kind: NrpArtifactKind,
  scope: NrpFileScope,
  working: Map<string, { artifact: unknown; created: boolean }>,
  operation: NrpEditOperation,
  triage?: Pick<NrpTriage, 'newIds'>,
): void {
  if (operation.op === 'create') {
    createFile(kind, scope, working, operation, triage);
    return;
  }
  if (!scope.present.includes(operation.file) || !working.has(operation.file)) {
    throw new Error(`Edit file ${operation.file} is not a target. Allowed: ${nrpAllowedFiles(scope)}.`);
  }
  const current = working.get(operation.file);
  if (!current) throw new Error(`Edit file ${operation.file} is not a target. Allowed: ${nrpAllowedFiles(scope)}.`);
  const tokens = pointerTokens(operation.pointer);
  assertMutable(tokens);
  if (operation.op === 'add') {
    current.artifact = addAt(current.artifact, tokens, operation.value);
    return;
  }
  if (operation.op === 'remove') {
    current.artifact = removeAt(current.artifact, tokens, operation.expected);
    return;
  }
  current.artifact = setAt(current.artifact, tokens, operation.expected, operation.value);
}

function createFile(
  kind: NrpArtifactKind,
  scope: NrpFileScope,
  working: Map<string, { artifact: unknown; created: boolean }>,
  operation: NrpEditOperation,
  triage?: Pick<NrpTriage, 'newIds'>,
): void {
  if (kind !== 'journeys' && kind !== 'ontology') throw new Error('create only adds a journey file or an ontology entity.');
  const indexed = indexIdSet(kind, working.get('index')?.artifact);
  if (!scope.creates.includes(operation.file) && !indexed.has(operation.file)) {
    const owner = foreignOwner(kind, operation.file, triage?.newIds);
    const whose = owner ? ` The triage says ${owner} declares ${operation.file}, and this change does not edit ${owner}.` : '';
    throw new Error(`Edit file ${operation.file} is not a target. Allowed: ${nrpAllowedFiles(scope)}.${whose}`);
  }
  if (operation.pointer !== '') throw new Error('create uses an empty pointer.');
  if (working.has(operation.file)) throw new Error(`Edit file ${operation.file} already exists.`);
  const artifact = operation.value;
  assertFile(kind, operation.file, artifact);
  if (kind === 'journeys') assertNewJourney(artifact);
  const completed = kind === 'ontology' ? completeNewEntity(operation.file, artifact, working.get('index')?.artifact) : artifact;
  working.set(operation.file, { artifact: completed, created: true });
}

/**
 * l4_p4_200: an entity the request creates is completed by the same normalizer the NS5 ontology step uses (`relationships`, `capabilities`,
 * `rules`, the form of `record`). The normalizer takes `displayField` (and, on an `external`, `connectionId`) from the written entity, so a new
 * entity that does not carry them is refused here, with the name of what is missing, and the repair round of this step can fix it.
 * Only a created entity comes through here: an entity that already exists is never touched.
 */
function completeNewEntity(entityId: string, artifact: unknown, index: unknown): unknown {
  const entity = record(artifact, 'Edited file');
  const missing: string[] = [];
  if (typeof entity.displayField !== 'string' || !entity.displayField.trim()) missing.push('displayField');
  if (entity.kind === 'external' && (typeof entity.connectionId !== 'string' || !entity.connectionId.trim())) missing.push('connectionId');
  if (missing.length) throw new Error(`NRP_CREATE_ENTITY_FIELD: the new entity ${entityId} needs ${missing.join(' and ')}.`);
  const kind = entity.kind as Ns5OntologyV3Kind;
  const base = index && typeof index === 'object' && !Array.isArray(index) ? index as Ns5OntologyIndexV3 : null;
  if (!base || !Array.isArray(base.entities) || !Array.isArray(base.relationships)) return artifact;
  const row = base.entities.some(item => item.entityId === entityId) ? base.entities : [...base.entities, { entityId, kind } as Ns5OntologyIndexV3['entities'][number]];
  const plan = deriveOntologyPlan({ ...base, entities: row }, [entity as unknown as Ns5OntologyEntityV3], null);
  const built = normalizeNs5OntologyEntityV3(entity, entityId, { moduleName: String(entity.moduleName || ''), mdm, tdm, ddm, plan });
  if (!built) throw new Error(`NRP_CREATE_ENTITY_FIELD: the new entity ${entityId} could not be put in the form of an ontology entity.`);
  return built;
}

function assertNewJourney(value: unknown): void {
  const business = record(record(value, 'Edited file').business, 'Journey business');
  for (const key of ['actorRef', 'title', 'goal', 'entry', 'steps', 'outcome']) {
    if (business[key] === undefined) {
      throw new Error(`A new journey file needs business.${key}, the same shape as the sibling.`);
    }
  }
  if (!Array.isArray(business.steps)) throw new Error('A new journey file needs business.steps, the same shape as the sibling.');
}

function indexIdSet(kind: NrpArtifactKind, index: unknown): Set<string> {
  const ids = new Set<string>();
  if (!index || typeof index !== 'object' || Array.isArray(index)) return ids;
  const key = kind === 'journeys' ? 'journeys' : 'entities';
  const idKey = kind === 'journeys' ? 'journeyId' : 'entityId';
  const rows = (index as Record<string, unknown>)[key];
  if (!Array.isArray(rows)) return ids;
  for (const row of rows) {
    if (typeof row === 'string') ids.add(row);
    else if (row && typeof row === 'object' && typeof (row as Record<string, unknown>)[idKey] === 'string') {
      ids.add((row as Record<string, unknown>)[idKey] as string);
    }
  }
  return ids;
}

const FROZEN_TOKENS = new Set(['schemaVersion', 'moduleName', 'entityId', 'journeyId']);

// Only the file's own identity is frozen: the token at the root of the pointer. The same name deeper down
// is a field of the data (an entity field called moduleName, entityId in entityEffects) and stays editable.
function assertMutable(tokens: readonly string[]): void {
  if (tokens.length > 0 && FROZEN_TOKENS.has(tokens[0])) {
    throw new Error('set and remove cannot change schemaVersion, moduleName, or the file id.');
  }
}

/**
 * The model cannot write schemaVersion. After an integration edit, the version is the same
 * function the integration step uses. A recorded v2 file is not a version that function emits,
 * so an edit that adds no entityEffects leaves it; v5 is written whenever an arrival carries entityEffects.
 */
/** Other arrivals follow the one that already names entityEffects, before the edit is compared or versioned. */
function upgradeIntegrationArrivals(artifact: Record<string, unknown>): void {
  const inbound = Array.isArray(artifact.inbound) ? artifact.inbound as Ns5IntegrationItem[] : [];
  const connections = Array.isArray(artifact.connections) ? artifact.connections as Ns5IntegrationConnection[] : [];
  const next = ns5UpgradeArrivalForm(inbound, connections);
  if (next.inbound !== inbound) artifact.inbound = next.inbound;
  if (next.connections !== connections) artifact.connections = next.connections;
}

type Ns5IntegrationSystemSetting = Ns5IntegrationExternalSystem['settings'][number];
type Ns5IntegrationSystemOperation = Ns5IntegrationExternalSystem['operations'][number];
// A `Record` over the keys of the type: adding a key to the type without listing it here does not compile.
const SYSTEM_KEYS: Record<keyof Ns5IntegrationExternalSystem, true> = { id: true, title: true, description: true, settings: true, operations: true };
const SYSTEM_SETTING_KEYS: Record<keyof Ns5IntegrationSystemSetting, true> = { id: true, title: true, description: true, secret: true, generated: true };
const SYSTEM_OPERATION_KEYS: Record<keyof Ns5IntegrationSystemOperation, true> = { operationId: true, direction: true, description: true };

/**
 * l4_p4_201: a key the type of an external system does not have (the model wrote `entities` under a system) is refused with its name, so the
 * repair round can take it out. A key the system already carried before the edit is left alone: only what the edit brings is checked.
 */
function assertIntegrationSystemKeys(artifact: Record<string, unknown>, before: unknown): void {
  const systems = Array.isArray(artifact.externalSystems) ? artifact.externalSystems : [];
  const old = isRecord(before) && Array.isArray(before.externalSystems) ? before.externalSystems : [];
  const unknown: string[] = [];
  const scan = (row: unknown, oldRow: unknown, allowed: Record<string, true>, where: string): void => {
    if (!isRecord(row)) return;
    for (const key of Object.keys(row)) {
      if (!allowed[key] && !(isRecord(oldRow) && key in oldRow)) unknown.push(`${where}.${key}`);
    }
  };
  const byId = (rows: unknown, idKey: string, id: unknown): unknown => Array.isArray(rows) ? rows.find(row => isRecord(row) && row[idKey] === id) : undefined;
  for (const system of systems) {
    if (!isRecord(system)) continue;
    const oldSystem = byId(old, 'id', system.id);
    const at = `externalSystems[${String(system.id)}]`;
    scan(system, oldSystem, SYSTEM_KEYS, at);
    const oldRows = isRecord(oldSystem) ? oldSystem : {};
    for (const row of Array.isArray(system.settings) ? system.settings : []) {
      scan(row, byId(oldRows.settings, 'id', isRecord(row) ? row.id : undefined), SYSTEM_SETTING_KEYS, `${at}.settings[${String(isRecord(row) ? row.id : '')}]`);
    }
    for (const row of Array.isArray(system.operations) ? system.operations : []) {
      scan(row, byId(oldRows.operations, 'operationId', isRecord(row) ? row.operationId : undefined), SYSTEM_OPERATION_KEYS, `${at}.operations[${String(isRecord(row) ? row.operationId : '')}]`);
    }
  }
  if (unknown.length) {
    throw new Error(`NRP_INTEGRATION_UNKNOWN_KEY: ${unknown.join(', ')} ${unknown.length === 1 ? 'is' : 'are'} not a key of an external system. `
      + 'An external system has id, title, description, settings and operations; what it exposes as data is an entity of the ontology (kind external), not a key of the system.');
  }
}

function refreshIntegrationSchemaVersion(artifact: Record<string, unknown>): void {
  const externalSystems = Array.isArray(artifact.externalSystems)
    ? artifact.externalSystems as Ns5IntegrationExternalSystem[]
    : [];
  const inbound = Array.isArray(artifact.inbound)
    ? artifact.inbound as { entityEffects?: readonly unknown[] }[]
    : [];
  const connections = Array.isArray(artifact.connections)
    ? artifact.connections as { direction?: string; entityEffects?: readonly unknown[] }[]
    : [];
  const next = ns5IntegrationSchemaVersion(externalSystems, { inbound, connections });
  if (artifact.schemaVersion === next) return;
  const current = artifact.schemaVersion;
  const managed = current === NS5_INTEGRATION_SCHEMA_VERSION
    || current === NS5_INTEGRATION_SCHEMA_VERSION_V4
    || current === NS5_INTEGRATION_SCHEMA_VERSION_V5;
  if (next === NS5_INTEGRATION_SCHEMA_VERSION_V5 || managed) artifact.schemaVersion = next;
}

function pointerTokens(pointer: string): string[] {
  if (pointer === '') throw new Error('Pointer must name a location inside the file.');
  if (!pointer.startsWith('/')) throw new Error(`Pointer ${pointer} is not an RFC 6901 pointer.`);
  return pointer.slice(1).split('/').map(unescapeToken);
}

function unescapeToken(token: string): string {
  return token.replace(/~1/g, '/').replace(/~0/g, '~');
}

function addAt(root: unknown, tokens: readonly string[], value: unknown): unknown {
  if (!tokens.length) throw new Error('add needs a pointer.');
  const parentTokens = tokens.slice(0, -1);
  const leaf = tokens[tokens.length - 1];
  const parent = parentTokens.length ? requireAt(root, parentTokens) : root;
  if (leaf === '-' || /^(0|[1-9]\d*)$/.test(leaf)) {
    if (!Array.isArray(parent)) throw new Error(`Pointer ${formatPointer(parentTokens)} is not a list.`);
    const index = leaf === '-' ? parent.length : Number(leaf);
    if (index > parent.length) throw new Error(`List index ${index} is outside 0..${parent.length}.`);
    const next = cloneJson(root);
    const list = requireAt(next, parentTokens);
    if (!Array.isArray(list)) throw new Error(`Pointer ${formatPointer(parentTokens)} is not a list.`);
    list.splice(index, 0, value);
    return next;
  }
  if (Array.isArray(parent)) throw new Error(`List index ${leaf} is outside 0..${parent.length}.`);
  if (!parent || typeof parent !== 'object') throw new Error(`Pointer ${formatPointer(parentTokens)} does not exist.`);
  if (Object.prototype.hasOwnProperty.call(parent, leaf)) throw new Error(`Key ${leaf} is not free.`);
  const next = cloneJson(root);
  const target = parentTokens.length ? requireAt(next, parentTokens) : next;
  if (!target || typeof target !== 'object' || Array.isArray(target)) {
    throw new Error(`Pointer ${formatPointer(parentTokens)} does not exist.`);
  }
  (target as Record<string, unknown>)[leaf] = value;
  return next;
}

function setAt(root: unknown, tokens: readonly string[], expected: unknown, value: unknown): unknown {
  const current = requireAt(root, tokens);
  if (!sameJson(current, expected)) throw new Error(`expected does not match the current value at ${formatPointer(tokens)}.`);
  if (!tokens.length) return value;
  const next = cloneJson(root);
  const parent = requireAt(next, tokens.slice(0, -1));
  const leaf = tokens[tokens.length - 1];
  writeLeaf(parent, leaf, value);
  return next;
}

function removeAt(root: unknown, tokens: readonly string[], expected: unknown): unknown {
  if (!tokens.length) throw new Error('remove needs a pointer.');
  const current = requireAt(root, tokens);
  if (!sameJson(current, expected)) throw new Error(`expected does not match the current value at ${formatPointer(tokens)}.`);
  const next = cloneJson(root);
  const parent = requireAt(next, tokens.slice(0, -1));
  const leaf = tokens[tokens.length - 1];
  if (Array.isArray(parent)) {
    if (!/^(0|[1-9]\d*)$/.test(leaf)) throw new Error(`Pointer ${formatPointer(tokens)} does not exist.`);
    parent.splice(Number(leaf), 1);
    return next;
  }
  if (!parent || typeof parent !== 'object') throw new Error(`Pointer ${formatPointer(tokens)} does not exist.`);
  delete (parent as Record<string, unknown>)[leaf];
  return next;
}

function requireAt(root: unknown, tokens: readonly string[]): unknown {
  let current = root;
  const walked: string[] = [];
  for (const token of tokens) {
    walked.push(token);
    if (Array.isArray(current)) {
      if (!/^(0|[1-9]\d*)$/.test(token) || Number(token) >= current.length) {
        throw new Error(`Pointer ${formatPointer(walked)} does not exist.`);
      }
      current = current[Number(token)];
      continue;
    }
    if (!current || typeof current !== 'object' || !Object.prototype.hasOwnProperty.call(current, token)) {
      throw new Error(`Pointer ${formatPointer(walked)} does not exist.`);
    }
    current = (current as Record<string, unknown>)[token];
  }
  return current;
}

function writeLeaf(parent: unknown, leaf: string, value: unknown): void {
  if (Array.isArray(parent)) {
    if (!/^(0|[1-9]\d*)$/.test(leaf) || Number(leaf) >= parent.length) {
      throw new Error(`Pointer does not exist.`);
    }
    parent[Number(leaf)] = value;
    return;
  }
  if (!parent || typeof parent !== 'object') throw new Error('Pointer does not exist.');
  (parent as Record<string, unknown>)[leaf] = value;
}

function formatPointer(tokens: readonly string[]): string {
  if (!tokens.length) return '/';
  return `/${tokens.map(token => token.replace(/~/g, '~0').replace(/\//g, '~1')).join('/')}`;
}

/** `expected` and `value` arrive as JSON values, null when the field does not apply. A missing field (the old `valueJson` form) is refused. */
function readJsonValue(row: Record<string, unknown>, label: 'expected' | 'value'): unknown {
  const field = row[label];
  if (field === undefined) throw new Error(`Edit operation ${label} is required (null when it does not apply).`);
  if (JSON.stringify(field).length > NRP_EDIT_JSON_LIMIT) throw new Error(`Edit operation ${label} is longer than ${NRP_EDIT_JSON_LIMIT} characters.`);
  return cloneJson(field);
}

function requireText(value: unknown, label: string, allowEmpty = false): string {
  if (typeof value !== 'string') throw new Error(`${label} must be text.`);
  if (!allowEmpty && !value.trim()) throw new Error(`${label} must be text.`);
  return value;
}

/**
 * Structural equality of two JSON values: an object matches with the same keys and values in any order (a model writes the
 * keys of `expected` in the order it likes), a list only in the same order. A key whose value is undefined counts as absent.
 */
function sameJson(left: unknown, right: unknown): boolean {
  if (left === right) return true;
  if (Array.isArray(left) || Array.isArray(right)) {
    return Array.isArray(left) && Array.isArray(right) && left.length === right.length
      && left.every((item, index) => sameJson(item, right[index]));
  }
  if (!left || !right || typeof left !== 'object' || typeof right !== 'object') return false;
  const leftKeys = Object.keys(left).filter(key => (left as Record<string, unknown>)[key] !== undefined);
  const rightKeys = Object.keys(right).filter(key => (right as Record<string, unknown>)[key] !== undefined);
  return leftKeys.length === rightKeys.length
    && leftKeys.every(key => Object.prototype.hasOwnProperty.call(right, key)
      && sameJson((left as Record<string, unknown>)[key], (right as Record<string, unknown>)[key]));
}

function cloneJson<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function artifactSlice(artifacts: NrpModuleArtifacts, kind: NrpArtifactKind): unknown {
  if (kind === 'rules') return artifacts.rules;
  if (kind === 'access') return artifacts.access;
  if (kind === 'workflows') return artifacts.workflows;
  return artifacts.integration;
}

function nrpAllowedFiles(scope: NrpFileScope): string {
  const ids = [...scope.present];
  for (const id of scope.creates) if (!ids.includes(id)) ids.push(id);
  return ids.join(', ') || '(none)';
}

function nrpFileReason(
  file: NrpEditFile,
  kind: NrpArtifactKind,
  marks: readonly NrpTextMark[],
  creates: readonly string[],
): string {
  const serialized = JSON.stringify(file.artifact);
  const terms = [...new Set(marks.filter(mark => mark.kind === kind && serialized.includes(mark.text)).map(mark => mark.item))];
  if (terms.length) return `marked: adjust the text so it does not cite ${terms.join(', ')}`;
  if (creates.includes(file.id)) return 'created by triage';
  return 'named by triage';
}

function markedFileIds(artifacts: NrpModuleArtifacts, kind: NrpArtifactKind, textMarks: readonly NrpTextMark[]): Set<string> {
  const ids = new Set<string>();
  for (const mark of textMarks) {
    if (mark.kind !== kind) continue;
    const id = nrpMarkFileId(artifacts, mark.path);
    if (id) ids.add(id);
  }
  return ids;
}

/**
 * Which `NRP_NEW_ID_KINDS` name a whole file, and the artifact kind whose file it is. Only a journey does.
 * rule, task, connection and event live in a single-file artifact (rules, workflows, integration); transition, state and field
 * live inside an ontology entity that already exists; the vocabulary has no entity kind, so the ontology gets no new file from it.
 */
const NEW_ID_FILE_KIND: Partial<Record<NrpNewIdKind, NrpArtifactKind>> = { journey: 'journeys' };

/** New ids of this edit's kind that name a file: the kind maps to a file and the triage says this kind declares it. */
function newFileIds(kind: NrpArtifactKind, newIds: readonly NrpNewId[]): string[] {
  return newIds.filter(item => NEW_ID_FILE_KIND[item.kind] === kind && item.owner === kind).map(item => item.id);
}

function fileCreates(
  artifacts: NrpModuleArtifacts,
  kind: NrpArtifactKind,
  known: ReadonlySet<string>,
  targets: readonly string[],
  pendingCreates: readonly string[],
  newIds: readonly NrpNewId[] = [],
): string[] {
  const creates: string[] = [];
  const push = (id: string) => {
    if (id && !creates.includes(id)) creates.push(id);
  };
  // A new id of this kind that has no file yet is created on the first call, before the model has to guess it from the index.
  for (const id of newFileIds(kind, newIds)) {
    if (!known.has(id) && !existsOutside(artifacts, kind, id)) push(id);
  }
  // An id the triage lists as new follows only the rule above, which says who declares it and what it is: cited in the targets
  // too, a new journey is not an entity and a new field is not a file (l4_p4_434).
  const listed = new Set(newIds.map(item => item.id));
  for (const id of targets) {
    if (!listed.has(id) && !known.has(id) && !existsOutside(artifacts, kind, id)) push(id);
  }
  for (const id of idsMissingFiles(artifacts, kind)) push(id);
  for (const id of pendingCreates) push(id);
  return creates;
}

function idsMissingFiles(artifacts: NrpModuleArtifacts, kind: NrpArtifactKind): string[] {
  if (kind === 'journeys') {
    const have = new Set(artifacts.journeys.map(journey => journey.journeyId));
    return (artifacts.journeyIndex.journeys || []).map(entry => entry.journeyId).filter(id => id && !have.has(id));
  }
  const have = new Set(artifacts.entities.map(entity => entity.entityId));
  return [...indexIdSet('ontology', artifacts.ontologyIndex)].filter(id => !have.has(id));
}

function existsOutside(artifacts: NrpModuleArtifacts, kind: NrpArtifactKind, id: string): boolean {
  if (kind !== 'rules') {
    const rules = artifacts.rules as { rules?: unknown };
    if (Array.isArray(rules.rules) && rules.rules.some(item => isRecord(item) && item.ruleId === id)) return true;
    if (isRecord(rules.rules) && Object.prototype.hasOwnProperty.call(rules.rules, id)) return true;
  }
  if (kind !== 'journeys') {
    for (const journey of artifacts.journeys) {
      if (journey.journeyId === id) return true;
      if ((journey.business?.steps || []).some(step => step.stepId === id)) return true;
    }
  }
  if (kind !== 'ontology' && ontologyIds(artifacts).has(id)) return true;
  if (kind !== 'access') {
    if ((artifacts.access.actors || []).some(actor => actor.actorId === id)) return true;
    if ((artifacts.access.grants || []).some(grant => grant.grantId === id)) return true;
  }
  if (kind !== 'workflows') {
    for (const process of artifacts.workflows.processes || []) {
      if (process.processId === id) return true;
      if ((process.tasks || []).some(task => task.taskId === id)) return true;
    }
  }
  if (kind !== 'integration') {
    // An arrival, an event, a connection, a plugin or an external system the triage cites is already declared in integration.
    const integration = artifacts.integration;
    for (const item of [...(integration.inbound || []), ...(integration.outbound || [])]) {
      if (item.id === id || item.event === id) return true;
    }
    if ((integration.connections || []).some(connection => connection.connectionId === id)) return true;
    if ((integration.plugins || []).some(plugin => plugin.pluginId === id)) return true;
    if ((integration.externalSystems || []).some(system => system.id === id)) return true;
  }
  return false;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

const NRP_SHARED_ROLE_SUBTYPES = new Set(['Person', 'Company']);

/** The same project-types section the ontology step sends, when one file is a person or company role. */
function nrpSharedTypesSection(files: readonly NrpEditFile[], docCodes: readonly string[]): string {
  for (const file of files) {
    if (!isRecord(file.artifact) || file.artifact.kind !== 'role') continue;
    const subtype = file.artifact.subtype;
    if (typeof subtype !== 'string' || !NRP_SHARED_ROLE_SUBTYPES.has(subtype)) continue;
    const list = docCodes.length ? docCodes.join(', ') : '(none yet)';
    return ['## Types shared by the project', `document: ${list}`].join('\n');
  }
  return '';
}

/** Project types for an ontology edit. A read that fails leaves the edit as it was. */
async function projectTypesForEdit(kind: NrpArtifactKind | null): Promise<SharedTypes | undefined> {
  if (kind !== 'ontology') return undefined;
  try {
    return readSharedTypes(await readL5Project());
  } catch (error) {
    console.error('[agentNewReleasePrompt] edit30 could not read the project types', error);
    return undefined;
  }
}

function ontologyScope(
  artifacts: NrpModuleArtifacts,
  triage: NrpTriage,
  textMarks: readonly NrpTextMark[],
  pendingCreates: readonly string[],
): NrpFileScope {
  const known = ontologyIds(artifacts);
  const marked = markedFileIds(artifacts, 'ontology', textMarks);
  const selected = artifacts.entities.filter(entity =>
    triage.targets.includes(entity.entityId) || ownsAny(entity, triage.targets) || marked.has(entity.entityId),
  );
  const creates = fileCreates(artifacts, 'ontology', known, triage.targets, pendingCreates, triage.newIds ?? []);
  const removesFile = triage.mechanical.some(mark =>
    mark.op === 'remove' && artifacts.entities.some(entity => entity.entityId === mark.targetId),
  );
  const files: NrpEditFile[] = selected.map(entity => ({ id: entity.entityId, artifact: entity }));
  if (creates.length || removesFile || !files.length || triage.targets.some(id => !known.has(id))) {
    files.push({ id: 'index', artifact: artifacts.ontologyIndex });
  }
  const present = files.map(file => file.id);
  return { present, creates, files };
}

function journeyScope(
  artifacts: NrpModuleArtifacts,
  triage: NrpTriage,
  textMarks: readonly NrpTextMark[],
  pendingCreates: readonly string[],
): NrpFileScope {
  const known = new Set<string>();
  for (const journey of artifacts.journeys) {
    known.add(journey.journeyId);
    for (const step of journey.business?.steps || []) known.add(step.stepId);
  }
  for (const entry of artifacts.journeyIndex.journeys || []) known.add(entry.journeyId);
  const marked = markedFileIds(artifacts, 'journeys', textMarks);
  const selected = artifacts.journeys.filter(journey =>
    triage.targets.includes(journey.journeyId)
    || (journey.business?.steps || []).some(step => triage.targets.includes(step.stepId))
    || marked.has(journey.journeyId),
  );
  const creates = fileCreates(artifacts, 'journeys', known, triage.targets, pendingCreates, triage.newIds ?? []);
  const removesFile = triage.mechanical.some(mark =>
    mark.op === 'remove' && artifacts.journeys.some(journey => journey.journeyId === mark.targetId),
  );
  const files: NrpEditFile[] = selected.map(journey => ({ id: journey.journeyId, artifact: journey }));
  if (creates.length || removesFile || !files.length || triage.targets.some(id => !known.has(id)) || pendingCreates.length) {
    files.push({ id: 'index', artifact: artifacts.journeyIndex });
  }
  return { present: files.map(file => file.id), creates, files };
}

function ontologyIds(artifacts: NrpModuleArtifacts): Set<string> {
  const ids = new Set<string>();
  for (const entity of artifacts.entities) {
    ids.add(entity.entityId);
    collectIds(entity, ids);
  }
  collectIds(artifacts.ontologyIndex, ids);
  return ids;
}

function ownsAny(entity: NrpModuleArtifacts['entities'][number], targets: readonly string[]): boolean {
  if (!targets.length) return false;
  const ids = new Set<string>();
  collectIds(entity, ids);
  return targets.some(id => ids.has(id));
}

function collectIds(value: unknown, ids: Set<string>): void {
  if (Array.isArray(value)) {
    for (const item of value) collectIds(item, ids);
    return;
  }
  if (!value || typeof value !== 'object') return;
  const row = value as Record<string, unknown>;
  for (const key of ['entityId', 'fieldId', 'transitionId', 'relationshipId', 'journeyId', 'stepId']) {
    if (typeof row[key] === 'string') ids.add(row[key]);
  }
  const record = row.record;
  if (record && typeof record === 'object' && !Array.isArray(record)) {
    const fields = (record as Record<string, unknown>).fields;
    if (fields && typeof fields === 'object' && !Array.isArray(fields)) {
      for (const [id, field] of Object.entries(fields as Record<string, unknown>)) {
        if (id !== 'details') ids.add(id);
        else if (field && typeof field === 'object' && !Array.isArray(field)) {
          const nested = (field as Record<string, unknown>).fields;
          if (nested && typeof nested === 'object' && !Array.isArray(nested)) {
            for (const child of Object.keys(nested as Record<string, unknown>)) ids.add(`details.${child}`);
          }
        }
      }
    }
  }
  for (const child of Object.values(row)) collectIds(child, ids);
}

export function encodeNrpEditPrompt(moduleName: string, request: string, order: NrpEditCursor): string {
  return JSON.stringify({ moduleName, request, nrpEdit: order });
}

export function parseNrpEditPrompt(value: string, project: number): { moduleName: string; request: string; order: NrpEditCursor } {
  const invocation = parseNrpInvocation(stripEdit(value), project);
  let raw: unknown;
  try { raw = JSON.parse(value); }
  catch (error) {
    console.error('[agentNewReleasePrompt] edit prompt is not JSON', error);
    throw new Error('Edit step prompt must be JSON.');
  }
  const root = record(raw, 'Edit step prompt');
  const order = readOrder(root.nrpEdit);
  return { moduleName: invocation.moduleName, request: invocation.request, order };
}

export function createEdit30Step(moduleName: string, request: string, order: NrpEditCursor): mls.msg.AIAgentStep {
  const title = order.mode === 'apply' ? 'Apply mechanical edits' : `Edit ${order.kind}`;
  return {
    type: 'agent',
    stepId: 0,
    interaction: null,
    nextSteps: [],
    status: 'waiting_human_input',
    agentName: NRP_AGENT_NAME,
    stepTitle: title,
    prompt: encodeNrpEditPrompt(moduleName, request, order),
    rags: [],
    planning: { planId: 'edit30', dependsOn: ['triage20-done'], executionMode: 'sequential', executionHost: 'client' },
  };
}

export function planNrpEditOrders(artifacts: NrpModuleArtifacts, triage: NrpTriage): NrpEditOrder[] {
  const orders: NrpEditOrder[] = [];
  if (triage.mechanical.length) orders.push({ mode: 'apply', kind: null, triage });
  for (const kind of nrpModelKinds(artifacts, triage.mechanical, triage.artifacts, triage.mechanicalOnly)) {
    orders.push({ mode: 'model', kind, triage });
  }
  return orders;
}

export async function beforeNrpEditStep(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
): Promise<mls.msg.AgentIntent[]> {
  const base = {
    messageId: context.message.orderAt, threadId: context.message.threadId,
    taskId: context.task?.PK || '', parentStepId: parentStep.stepId,
  };
  try {
    const project = mls.actualProject || 0;
    const parsed = parseNrpEditPrompt(String(step.prompt || ''), project);
    setModuleRoot(parsed.moduleName, `${parsed.moduleName}/${NRP_CANDIDATE_REL}`);
    const edited = applyNrpMechanical(await loadNrpArtifacts(parsed.moduleName), parsed.order.triage.mechanical);
    if (parsed.order.mode === 'apply') {
      const applied: NrpAppliedEdit[] = [...parsed.order.applied, { mode: 'apply', kind: null, artifact: edited.artifacts }];
      return [
        {
          type: 'add-step', ...base, step: {
            type: 'result', stepId: 0, status: 'completed', interaction: null, nextSteps: [],
            stepTitle: 'Mechanical edits applied',
            result: JSON.stringify({
              mode: 'apply',
              mechanical: parsed.order.triage.mechanical,
              textMarks: edited.textMarks,
              artifacts: edited.artifacts,
              nextStep: 'gate40',
            }),
            planning: { planId: 'edit30-done', dependsOn: [], executionMode: 'manual_later', executionHost: 'client' },
          } as mls.msg.AIResultStep,
        },
        { type: 'add-step', ...base, step: nextAfterEdit(parsed.moduleName, parsed.request, parsed.order.triage, applied, parsed.order.rest) },
        {
          type: 'update-status', ...base, stepId: step.stepId, hookSequential, status: 'completed',
          cleaner: 'input_output',
          traceMsg: `edit30 applied ${parsed.order.triage.mechanical.length} mechanical marks.`,
        },
      ];
    }
    const kind = parsed.order.kind;
    if (!kind) throw new Error('A model edit needs an artifact kind.');
    const scope = nrpFileScope(edited.artifacts, kind, parsed.order.triage, edited.textMarks, parsed.order.pendingCreates || []);
    const tool = buildNrpEditTool();
    const reference = nrpEditShapeReference(edited.artifacts, kind, scope, parsed.order.editErrors || [], parsed.order.triage.newIds);
    const occupied = kind === 'journeys'
      ? edited.artifacts.journeys.map(journey => ({ id: journey.journeyId, artifact: journey }))
      : null;
    const mapsSection = kind === 'integration' ? await integrationMapsSection(parsed.moduleName, parsed.request, edited.artifacts) : '';
    const shared = await projectTypesForEdit(kind);
    return [{
      type: 'prompt_ready',
      args: String(step.prompt || ''),
      messageId: context.message.orderAt,
      threadId: context.message.threadId,
      taskId: context.task?.PK || '',
      hookSequential,
      parentStepId: parentStep.stepId,
      systemPrompt: NRP_EDIT_SYSTEM_PROMPT,
      humanPrompt: buildNrpEditHumanPrompt(
        parsed.request, parsed.order.triage, kind, scope.files, edited.textMarks, scope.creates, parsed.order.editErrors || [], reference, occupied, mapsSection,
        edited.artifacts.module.userLanguage, shared ? shared['document'] : null,
      ),
      tools: [tool],
      toolChoice: { type: 'function', function: { name: tool.function.name } },
    }];
  } catch (error) {
    console.error('[agentNewReleasePrompt] edit30 prompt failed', error);
    return [fail(context, parentStep, step, hookSequential, error)];
  }
}

/**
 * l4_p4_284: the two lists of the `maps` of an arrival from a sibling, for the integration edit. The lists are an aid to the
 * prompt: a read that fails is logged and the prompt goes out without them; the gate of gate40 stays the judge of the paths.
 */
async function integrationMapsSection(moduleName: string, request: string, artifacts: NrpModuleArtifacts): Promise<string> {
  try {
    return nrpIntegrationMapsSection(artifacts, request, await readNrpIntegrationMaps(moduleName, request, [artifacts]));
  } catch (error) {
    console.error('[agentNewReleasePrompt] edit30 could not read the siblings for the maps lists', error);
    return '';
  }
}

export async function afterNrpEditStep(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
): Promise<mls.msg.AgentIntent[]> {
  if (!step.interaction?.payload?.[0]) return [];
  const base = {
    messageId: context.message.orderAt, threadId: context.message.threadId,
    taskId: context.task?.PK || '', parentStepId: parentStep.stepId,
  };
  try {
    const project = mls.actualProject || 0;
    const parsed = parseNrpEditPrompt(String(step.prompt || ''), project);
    if (parsed.order.mode !== 'model' || !parsed.order.kind) throw new Error('A model edit needs an artifact kind.');
    const payload = unwrapNrpResult(unwrapNs4FlexibleWorkerPayload(step.interaction.payload[0]), 'edit');
    setModuleRoot(parsed.moduleName, `${parsed.moduleName}/${NRP_CANDIDATE_REL}`);
    const loaded = applyNrpMechanical(await loadNrpArtifacts(parsed.moduleName), parsed.order.triage.mechanical);
    const scope = nrpFileScope(loaded.artifacts, parsed.order.kind, parsed.order.triage, loaded.textMarks, parsed.order.pendingCreates || []);
    const artifact = normalizeNrpEdit(parsed.order.kind, payload, scope, {
      triage: parsed.order.triage, language: loaded.artifacts.module.userLanguage,
      shared: await projectTypesForEdit(parsed.order.kind),
    });
    const gaps = nrpIndexFileGaps(parsed.order.kind, scope, artifact.files);
    if (gaps.messages.length) {
      throw new NrpEditRefusal(gaps.messages.join('\n'), payload, gaps.createIds);
    }
    if (parsed.order.kind === 'journeys') {
      const twin = nrpCreatedTwinMessage(scope, artifact.files);
      if (twin) throw new NrpEditRefusal(twin, payload);
    }
    const pendingTextMarks = nrpUnresolvedTextMarks(parsed.order.kind, scope, loaded.textMarks, artifact.files, loaded.artifacts);
    const applied: NrpAppliedEdit[] = [
      ...parsed.order.applied,
      { mode: 'model', kind: parsed.order.kind, artifact: { files: artifact.files }, reasons: artifact.reasons },
    ];
    await recordNrpAnswer({ project, moduleName: parsed.moduleName, context, step, kind: 'edit', attempt: (parsed.order.attempts || 0) + 1 });
    return [
      {
        type: 'add-step', ...base, step: {
          type: 'result', stepId: 0, status: 'completed', interaction: null, nextSteps: [],
          stepTitle: `Edited ${parsed.order.kind}`,
          result: JSON.stringify({
            mode: 'model',
            kind: parsed.order.kind,
            artifact,
            pendingTextMarks,
            ...(pendingTextMarks.length ? { note: 'citações que ficaram' } : {}),
            nextStep: 'gate40',
          }),
          planning: { planId: 'edit30-done', dependsOn: [], executionMode: 'manual_later', executionHost: 'client' },
        } as mls.msg.AIResultStep,
      },
      { type: 'add-step', ...base, step: nextAfterEdit(parsed.moduleName, parsed.request, parsed.order.triage, applied, parsed.order.rest) },
      {
        type: 'update-status', ...base, stepId: step.stepId, hookSequential, status: 'completed',
        cleaner: 'input_output',
        traceMsg: `edit30 model returned ${parsed.order.kind}.`,
      },
    ];
  } catch (error) {
    return nrpEditRefusalIntents({ base, context, parentStep, step, hookSequential }, error);
  }
}

export interface NrpEditRefusalDeps {
  cite: (step: mls.msg.AIAgentStep, error: unknown) => Promise<unknown>;
  log: Pick<Console, 'warn' | 'error'>;
}

/**
 * A rejected model answer. When one repair attempt is still available the refusal is only a diagnostic warning:
 * the repair is the expected path. When no repair is left the task fails and the refusal is an error.
 */
export async function nrpEditRefusalIntents(
  at: {
    base: { messageId: string; threadId: string; taskId: string; parentStepId: number };
    context: mls.msg.ExecutionContext;
    parentStep: mls.msg.AIAgentStep;
    step: mls.msg.AIAgentStep;
    hookSequential: number;
  },
  error: unknown,
  deps: NrpEditRefusalDeps = { cite: citeEditRefusal, log: console },
): Promise<mls.msg.AgentIntent[]> {
  const { base, context, parentStep, step, hookSequential } = at;
  const cited = await deps.cite(step, error);
  const retry = retryEdit(step, cited);
  if (retry) {
    deps.log.warn('[agentNewReleasePrompt] edit30 repair attempt after a rejected answer:', cited instanceof Error ? cited.message : String(cited));
    return [
      { type: 'add-step', ...base, step: retry },
      {
        type: 'update-status', ...base, stepId: step.stepId, hookSequential, status: 'completed',
        cleaner: 'input_output',
        traceMsg: cited instanceof Error ? cited.message : String(cited),
      },
    ];
  }
  deps.log.error('[agentNewReleasePrompt] edit30 result rejected', error);
  return [fail(context, parentStep, step, hookSequential, cited)];
}

function retryEdit(step: mls.msg.AIAgentStep, error: unknown): mls.msg.AIAgentStep | null {
  if (!(error instanceof NrpEditRefusal)) return null;
  try {
    const project = mls.actualProject || 0;
    const parsed = parseNrpEditPrompt(String(step.prompt || ''), project);
    const next = nextNrpEditAfterRefusal(parsed.order, error.message, error.createIds);
    if (!next) return null;
    return createEdit30Step(parsed.moduleName, parsed.request, next);
  } catch (retryError) {
    console.error('[agentNewReleasePrompt] edit30 could not plan a retry', retryError);
    return null;
  }
}

async function citeEditRefusal(step: mls.msg.AIAgentStep, error: unknown): Promise<unknown> {
  if (!(error instanceof NrpEditRefusal)) return error;
  try {
    const project = mls.actualProject || 0;
    const parsed = parseNrpEditPrompt(String(step.prompt || ''), project);
    const info = pipelineJsonFileForProject(project, parsed.moduleName, 'newReleasePrompt-refused');
    const citation = await recordNrpTriageRefusal(info, error.message, error.raw);
    return new NrpEditRefusal(`${error.message} See ${citation}.`, error.raw, error.createIds);
  } catch (writeError) {
    console.error('[agentNewReleasePrompt] edit30 could not record the refused response', writeError);
    const writeMessage = writeError instanceof Error ? writeError.message : String(writeError);
    return new NrpEditRefusal(`${error.message} The refused response was not recorded: ${writeMessage}.`, error.raw, error.createIds);
  }
}

function stripEdit(value: string): string {
  let raw: unknown;
  try { raw = JSON.parse(value); }
  catch {
    return value;
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return value;
  const { nrpEdit: _ignored, ...invocation } = raw as Record<string, unknown>;
  return JSON.stringify(invocation);
}

function readOrder(value: unknown): NrpEditCursor {
  const root = record(value, 'Edit order');
  const mode = root.mode;
  if (mode !== 'apply' && mode !== 'model') throw new Error('Edit mode must be apply or model.');
  const kind = root.kind;
  if (kind !== null && (typeof kind !== 'string' || !NRP_ARTIFACT_KINDS.includes(kind as NrpArtifactKind))) {
    throw new Error('Edit kind must be an artifact kind or null.');
  }
  const triage = normalizeNrpTriage(root.triage);
  if (mode === 'model' && !kind) throw new Error('A model edit needs an artifact kind.');
  if (mode === 'apply' && kind) throw new Error('A mechanical edit has no artifact kind.');
  return {
    mode,
    kind: kind as NrpArtifactKind | null,
    triage,
    rest: follows(root.rest),
    applied: appliedEdits(root.applied),
    attempts: readAttempts(root.attempts),
    editErrors: readErrors(root.editErrors),
    pendingCreates: readErrors(root.pendingCreates),
  };
}

function readAttempts(value: unknown): number {
  if (value === undefined) return 0;
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0) throw new Error('Edit attempts must be a whole number.');
  return value;
}

function readErrors(value: unknown): string[] {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.some(item => typeof item !== 'string')) throw new Error('Edit errors must be a list of text.');
  return value;
}

function follows(value: unknown): NrpEditFollow[] {
  if (value === undefined) return [];
  if (!Array.isArray(value)) throw new Error('Edit rest must be an array.');
  return value.map(item => {
    const root = record(item, 'Edit rest');
    const mode = root.mode;
    if (mode !== 'apply' && mode !== 'model') throw new Error('Edit rest mode must be apply or model.');
    const kind = root.kind;
    if (kind !== null && (typeof kind !== 'string' || !NRP_ARTIFACT_KINDS.includes(kind as NrpArtifactKind))) {
      throw new Error('Edit rest kind must be an artifact kind or null.');
    }
    return { mode, kind: kind as NrpArtifactKind | null };
  });
}

function appliedEdits(value: unknown): NrpAppliedEdit[] {
  if (value === undefined) return [];
  if (!Array.isArray(value)) throw new Error('Edit applied must be an array.');
  return value.map(item => {
    const root = record(item, 'Applied edit');
    const mode = root.mode;
    if (mode !== 'apply' && mode !== 'model') throw new Error('Applied edit mode must be apply or model.');
    const kind = root.kind;
    if (kind !== null && (typeof kind !== 'string' || !NRP_ARTIFACT_KINDS.includes(kind as NrpArtifactKind))) {
      throw new Error('Applied edit kind must be an artifact kind or null.');
    }
    return { mode, kind: kind as NrpArtifactKind | null, artifact: root.artifact };
  });
}

function nextAfterEdit(
  moduleName: string,
  request: string,
  triage: NrpTriage,
  applied: NrpAppliedEdit[],
  rest: NrpEditFollow[],
): mls.msg.AIAgentStep {
  const [head, ...tail] = rest;
  if (head) {
    return createEdit30Step(moduleName, request, { mode: head.mode, kind: head.kind, triage, rest: tail, applied });
  }
  const modelCalls = 1 + applied.filter(edit => edit.mode === 'model').length;
  return {
    type: 'agent',
    stepId: 0,
    interaction: null,
    nextSteps: [],
    status: 'waiting_human_input',
    agentName: NRP_AGENT_NAME,
    stepTitle: 'Verify the edit',
    prompt: JSON.stringify({
      moduleName,
      request,
      nrpGate: { moduleName, request, triage, applied, repaired: [], modelCalls },
    }),
    rags: [],
    planning: { planId: 'gate40', dependsOn: ['edit30-done'], executionMode: 'sequential', executionHost: 'client' },
  };
}

export function assertFile(kind: NrpArtifactKind, id: string, value: unknown): void {
  const root = record(value, 'Edited file');
  if (kind === 'rules' && id === 'rules' && rulesShape(root.rules)) return;
  if (kind === 'access' && id === 'access' && Array.isArray(root.grants)) return;
  if (kind === 'workflows' && id === 'workflows' && Array.isArray(root.processes)) return;
  if (kind === 'integration' && id === 'integration' && Array.isArray(root.inbound) && Array.isArray(root.outbound)) return;
  if (kind === 'ontology' && id === 'index' && (Array.isArray(root.entities) || typeof root.schemaVersion === 'string')) return;
  if (kind === 'journeys' && id === 'index' && Array.isArray(root.journeys)) return;
  if ((kind === 'ontology' || kind === 'journeys') && id !== 'index') {
    const named = kind === 'ontology' ? root.entityId : root.journeyId;
    if (named === id) return;
  }
  throw new Error(`Edited ${kind} file ${id} has the wrong shape.`);
}

/** v1 is a list of {ruleId, description}. v2 is a map of ruleId to one sentence. */
function rulesShape(rules: unknown): boolean {
  if (Array.isArray(rules)) {
    return rules.every(item => {
      if (!item || typeof item !== 'object' || Array.isArray(item)) return false;
      const row = item as Record<string, unknown>;
      return typeof row.ruleId === 'string' && typeof row.description === 'string';
    });
  }
  if (!rules || typeof rules !== 'object') return false;
  return Object.values(rules as Record<string, unknown>).every(item => typeof item === 'string');
}

function fail(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
  error: unknown,
): mls.msg.AgentIntentUpdateStatus {
  return {
    type: 'update-status',
    messageId: context.message.orderAt, threadId: context.message.threadId,
    taskId: context.task?.PK || '', parentStepId: parentStep.stepId, stepId: step.stepId,
    hookSequential, status: 'failed', cleaner: 'input_output',
    traceMsg: error instanceof Error ? error.message : String(error),
  };
}

function record(value: unknown, label: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(`${label} must be an object.`);
  return value as Record<string, unknown>;
}
