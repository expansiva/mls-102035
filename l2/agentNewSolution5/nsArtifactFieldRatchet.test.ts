/// <mls fileReference="_102035_/l2/agentNewSolution5/nsArtifactFieldRatchet.test.ts" enhancement="_blank"/>

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/**
 * One-way ratchet: NS5 human-facing source contracts must not gain a structured key
 * without a non-LLM reader. A new key fails until it is added here with `{ reader, since }`.
 */
interface KeyEntry { reader: string; since: string }

const TYPES = fileURLToPath(new URL('../solution/types.ts', import.meta.url));

const CONTRACTS: Record<string, { file: string; name: string }> = {
  Ns5ModuleActor: { file: TYPES, name: 'Ns5ModuleActor' },
  Ns5ModuleArtifact: { file: TYPES, name: 'Ns5ModuleArtifact' },
  Ns5JourneyStep: { file: TYPES, name: 'Ns5JourneyStep' },
  Ns5JourneyArtifact: { file: TYPES, name: 'Ns5JourneyArtifact' },
  Ns5SystemDecision: { file: TYPES, name: 'Ns5SystemDecision' },
  Ns5JourneyIndexEntry: { file: TYPES, name: 'Ns5JourneyIndexEntry' },
  Ns5JourneyIndexArtifact: { file: TYPES, name: 'Ns5JourneyIndexArtifact' },
  Ns5OntologyEntityArtifact: { file: TYPES, name: 'Ns5OntologyEntityArtifact' },
  Ns5OntologyField: { file: TYPES, name: 'Ns5OntologyField' },
  Ns5OntologyDetail: { file: TYPES, name: 'Ns5OntologyDetail' },
  Ns5OntologyEnumValue: { file: TYPES, name: 'Ns5OntologyEnumValue' },
  Ns5OntologyFieldConstraints: { file: TYPES, name: 'Ns5OntologyFieldConstraints' },
  Ns5OntologyRelationship: { file: TYPES, name: 'Ns5OntologyRelationship' },
  Ns5OntologyIndexArtifact: { file: TYPES, name: 'Ns5OntologyIndexArtifact' },
  Ns5OntologyEntityV3Base: { file: TYPES, name: 'Ns5OntologyEntityV3Base' },
  Ns5OntologyRoleV3: { file: TYPES, name: 'Ns5OntologyRoleV3' },
  Ns5OntologyTableV3: { file: TYPES, name: 'Ns5OntologyTableV3' },
  Ns5OntologyFieldV3: { file: TYPES, name: 'Ns5OntologyFieldV3' },
  Ns5OntologyRelationshipV3: { file: TYPES, name: 'Ns5OntologyRelationshipV3' },
  Ns5OntologyIndexEntityV3: { file: TYPES, name: 'Ns5OntologyIndexEntityV3' },
  Ns5OntologyIndexRelationshipV3: { file: TYPES, name: 'Ns5OntologyIndexRelationshipV3' },
  Ns5OntologyIndexV3: { file: TYPES, name: 'Ns5OntologyIndexV3' },
  Ns5Rule: { file: TYPES, name: 'Ns5Rule' },
  Ns5RulesArtifact: { file: TYPES, name: 'Ns5RulesArtifact' },
  Ns5RulesArtifactV2: { file: TYPES, name: 'Ns5RulesArtifactV2' },
  Ns5WorkflowTrigger: { file: TYPES, name: 'Ns5WorkflowTrigger' },
  Ns5WorkflowTask: { file: TYPES, name: 'Ns5WorkflowTask' },
  Ns5WorkflowProcess: { file: TYPES, name: 'Ns5WorkflowProcess' },
  Ns5JourneyDecision: { file: TYPES, name: 'Ns5JourneyDecision' },
  Ns5WorkflowsArtifact: { file: TYPES, name: 'Ns5WorkflowsArtifact' },
  Ns5AccessGrant: { file: TYPES, name: 'Ns5AccessGrant' },
  Ns5AccessDataScope: { file: TYPES, name: 'Ns5AccessDataScope' },
  Ns5AccessDisclosure: { file: TYPES, name: 'Ns5AccessDisclosure' },
  Ns5AccessArtifact: { file: TYPES, name: 'Ns5AccessArtifact' },
  Ns5IntegrationItem: { file: TYPES, name: 'Ns5IntegrationItem' },
  Ns5IntegrationPlugin: { file: TYPES, name: 'Ns5IntegrationPlugin' },
  Ns5IntegrationConnection: { file: TYPES, name: 'Ns5IntegrationConnection' },
  Ns5IntegrationExternalSystem: { file: TYPES, name: 'Ns5IntegrationExternalSystem' },
  Ns5IntegrationRequestArtifact: { file: TYPES, name: 'Ns5IntegrationRequestArtifact' },
  Ns5IntegrationArtifact: { file: TYPES, name: 'Ns5IntegrationArtifact' },
};

const KEYS: Record<string, Record<string, KeyEntry>> = {
  Ns5ModuleActor: {
    actorId: { reader: 'solution/gates/journeys20/gate.ts, solution/gates/access60/gate.ts, finalize80 I3', since: '2026-09-10' },
    kind: { reader: 'solution/gates/journeys20/gate.ts, solution/gates/integration70/contracts.ts, finalize80 I10', since: '2026-09-10' },
    origin: { reader: 'solution/gates/journeys20/gate.ts (inferred-actor drop)', since: '2026-09-10' },
    title: { reader: 'planner / UI', since: '2026-09-10' },
    description: { reader: 'planner / UI', since: '2026-09-10' },
  },
  Ns5ModuleArtifact: {
    schemaVersion: { reader: 'solution/gates/module10/gate.ts', since: '2026-09-10' },
    moduleName: { reader: 'every later step and the registry', since: '2026-09-10' },
    title: { reader: 'planner / UI', since: '2026-09-10' },
    userLanguage: { reader: 'solution/gates/module10/gate.ts, NS4_PHRASES', since: '2026-09-10' },
    productLanguages: { reader: 'solution/gates/module10/gate.ts', since: '2026-09-10' },
    defaultLanguage: { reader: 'solution/gates/module10/gate.ts', since: '2026-09-10' },
    sourcePrompt: { reader: 'resume and /rebuild all', since: '2026-09-10' },
    details: { reader: 'steps/ontology30/agentNs5Ontology.ts persist (typed module aggregates), later screens/backend', since: '2026-09-11' },
    assumptions: { reader: 'planner / UI: the client confirms or denies each one', since: '2026-12-22' },
    research: { reader: 'planner / UI: the record of the operation15 research; no NS5 prompt takes it from here', since: '2026-12-23' },
    laterRequests: { reader: 'solution/laterRequests.ts: the review input and the Improve context', since: '2026-12-22' },
  },
  Ns5JourneyStep: {
    stepId: { reader: 'solution/gates/workflows50/gate.ts (handoff coverage), finalize80 I6', since: '2026-09-10' },
    kind: { reader: 'solution/gates/journeys20/gate.ts, finalize80 I2', since: '2026-09-10' },
    entity: { reader: 'solution/gates/ontology30/gate.ts, finalize80 I1', since: '2026-09-10' },
    affects: { reader: 'solution/gates/ontology30/contracts.ts collectNs5CitedEntities, finalize80 I1', since: '2026-09-10' },
    effect: { reader: 'finalize80 I2, master backend (create/update/transition usecase), master frontend (new form / edit / transition button)', since: '2026-09-12' },
    transitionRef: { reader: 'finalize80 I2, master backend (apply transition), master frontend (transition button)', since: '2026-09-12' },
    title: { reader: 'planner / UI', since: '2026-09-10' },
    description: { reader: 'planner / UI', since: '2026-09-10' },
    handoffTo: { reader: 'solution/gates/journeys20/gate.ts, solution/gates/workflows50/contracts.ts, finalize80 I6', since: '2026-09-10' },
    icon: { reader: 'solution/poolPlan.ts (L4_TEXT_ATTRIBUTES), newRelease screen', since: '2026-10-27' },
    decisionRef: { reader: 'solution/gates/journeys20/gate.ts (branch of a decide step)', since: '2026-10-27' },
    deactivate: { reader: 'the code that writes the in-use field and PlanRegister.inUse from it (register form; not written yet)', since: '2026-12-25' },
  },
  Ns5JourneyArtifact: {
    schemaVersion: { reader: 'solution/candidate/moduleRevision.ts (mapSchemas)', since: '2026-09-10' },
    journeyId: { reader: 'journeys/index, workflows50.journeyRef', since: '2026-09-10' },
    business: { reader: 'solution/gates/journeys20/gate.ts, finalize80', since: '2026-09-10' },
    group: { reader: 'solution/gates/journeys20/gate.ts (checkJourneyGroup), newRelease/widgets/journeys/journeys.ts (kept on save)', since: '2026-12-23' },
    tables: { reader: 'solution/gates/journeys20/gate.ts (checkJourneyGroup), newRelease/widgets/journeys/journeys.ts (kept on save)', since: '2026-12-23' },
  },
  Ns5SystemDecision: {
    decisionId: { reader: 'solution/gates/journeys20/gate.ts after inferred-actor drop, solution/candidate/tobeDiff.ts (identity key)', since: '2026-09-10' },
    chosen: { reader: 'solution/gates/journeys20/gate.ts', since: '2026-09-10' },
    alternatives: { reader: 'solution/gates/journeys20/gate.ts', since: '2026-09-10' },
    decidedBy: { reader: 'solution/gates/journeys20/gate.ts', since: '2026-09-10' },
  },
  Ns5JourneyIndexEntry: {
    journeyId: { reader: 'ontology30 and access60 read this list', since: '2026-09-10' },
    actorRef: { reader: 'solution/gates/access60/gate.ts, finalize80 I3', since: '2026-09-10' },
    title: { reader: 'planner / UI', since: '2026-09-10' },
  },
  Ns5JourneyIndexArtifact: {
    schemaVersion: { reader: 'solution/candidate/moduleRevision.ts (mapSchemas)', since: '2026-09-10' },
    moduleName: { reader: 'folder', since: '2026-09-10' },
    journeys: { reader: 'ontology30, access60, finalize80', since: '2026-09-10' },
    systemDecisions: { reader: 'steps/journeys20/agentNs5Journeys.ts persist', since: '2026-09-10' },
  },
  Ns5OntologyEntityArtifact: {
    schemaVersion: { reader: 'solution/types.ts (isNs5OntologyV3Entity)', since: '2026-09-10' },
    moduleName: { reader: 'solution/gates/ontology30/gate.ts', since: '2026-09-10' },
    entityId: { reader: 'solution/gates/ontology30/gate.ts', since: '2026-09-10' },
    title: { reader: 'solution/gates/ontology30/gate.ts', since: '2026-09-10' },
    description: { reader: 'solution/gates/ontology30/gate.ts', since: '2026-09-10' },
    kind: { reader: 'solution/gates/ontology30/gate.ts', since: '2026-09-10' },
    party: { reader: 'solution/gates/ontology30/gate.ts, finalize80 I5', since: '2026-09-10' },
    mdmSubtype: { reader: 'solution/gates/ontology30/gate.ts', since: '2026-09-10' },
    displayField: { reader: 'solution/gates/ontology30/gate.ts', since: '2026-09-10' },
    fields: { reader: 'solution/gates/ontology30/gate.ts; panel lift only when no field besides idField (ns5_34)', since: '2026-09-10' },
    fieldsBase: { reader: 'newRelease ontology screen (f2_04b); ontology30 gate + access60 after ns5_35', since: '2026-09-14' },
    uniqueKeys: { reader: 'solution/gates/ontology30/gate.ts, finalize80 I9, DDL/upsert lote', since: '2026-09-11' },
    details: { reader: 'typed JSON column, screens, finalize80 I4 details.<name>; panel = writer none and only idField (ns5_34)', since: '2026-09-10' },
    lifecycleStates: { reader: 'solution/gates/ontology30/gate.ts', since: '2026-09-10' },
    transitions: { reader: 'solution/gates/ontology30/gate.ts, finalize80', since: '2026-09-10' },
    storage: { reader: 'solution/gates/ontology30/gate.ts', since: '2026-09-10' },
    mutability: { reader: 'solution/gates/ontology30/gate.ts', since: '2026-09-10' },
    writer: { reader: 'ns5ResolveEntityWriter (journey/affects/crud/inbound/parent/attach), ontology30 WITHOUT_WRITER, access60, finalize80 I10', since: '2026-09-12' },
  },
  Ns5OntologyField: {
    fieldId: { reader: 'solution/gates/ontology30/gate.ts', since: '2026-09-10' },
    title: { reader: 'solution/gates/ontology30/gate.ts', since: '2026-09-10' },
    type: { reader: 'solution/gates/ontology30/gate.ts', since: '2026-09-10' },
    required: { reader: 'solution/gates/ontology30/gate.ts', since: '2026-09-10' },
    unique: { reader: 'solution/gates/ontology30/gate.ts, DDL unique index', since: '2026-09-11' },
    enum: { reader: 'solution/gates/ontology30/gate.ts, screen select/badge, i18n', since: '2026-09-10' },
    constraints: { reader: 'solution/gates/ontology30/gate.ts, DDL/validation', since: '2026-09-11' },
    description: { reader: 'solution/gates/ontology30/gate.ts', since: '2026-09-10' },
  },
  Ns5OntologyDetail: {
    type: { reader: 'typed JSON column, screens, ontology30 gate', since: '2026-09-11' },
    description: { reader: 'typed JSON column, screens, rules citing details.<name>', since: '2026-09-11' },
  },
  Ns5OntologyEnumValue: {
    value: { reader: 'solution/gates/ontology30/gate.ts, lifecycleStates ⊆ enum.value', since: '2026-09-11' },
    title: { reader: 'screen select/badge, i18n', since: '2026-09-11' },
  },
  Ns5OntologyFieldConstraints: {
    min: { reader: 'solution/gates/ontology30/gate.ts, DDL/validation', since: '2026-09-11' },
    max: { reader: 'solution/gates/ontology30/gate.ts, DDL/validation', since: '2026-09-11' },
    maxLength: { reader: 'solution/gates/ontology30/gate.ts, DDL/validation', since: '2026-09-11' },
    precision: { reader: 'solution/gates/ontology30/gate.ts, DDL/validation', since: '2026-09-11' },
  },
  Ns5OntologyRelationship: {
    relationshipId: { reader: 'solution/gates/ontology30/gate.ts', since: '2026-09-10' },
    fromEntity: { reader: 'solution/gates/ontology30/gate.ts', since: '2026-09-10' },
    toEntity: { reader: 'solution/gates/ontology30/gate.ts', since: '2026-09-10' },
    type: { reader: 'solution/gates/ontology30/gate.ts', since: '2026-09-10' },
    description: { reader: 'ontology screen edge label, master frontend', since: '2026-09-11' },
    required: { reader: 'solution/gates/ontology30/gate.ts', since: '2026-09-10' },
    persistence: { reader: 'solution/gates/ontology30/gate.ts', since: '2026-09-10' },
    realization: { reader: 'solution/gates/ontology30/gate.ts', since: '2026-09-10' },
  },
  Ns5OntologyIndexArtifact: {
    schemaVersion: { reader: 'solution/ontologyView.ts, agentReviewSolution/steps/validate40/validate40.ts', since: '2026-09-10' },
    moduleName: { reader: 'folder / registry', since: '2026-09-10' },
    businessDomain: { reader: 'solution/gates/ontology30/gate.ts', since: '2026-09-10' },
    entities: { reader: 'finalize80 coverage', since: '2026-09-10' },
    relationships: { reader: 'solution/gates/ontology30/gate.ts, access60 anchorPath', since: '2026-09-10' },
    systemDecisions: { reader: 'solution/gates/ontology30/gate.ts applyNs5PlatformServiceCandidateDecisions', since: '2026-09-11' },
  },
  Ns5OntologyEntityV3Base: {
    schemaVersion: { reader: 'solution/gates/ontology30/gateV3.ts, solution/ontologyPaths.ts, solution/fs.ts readOntologyEntityAny', since: '2026-09-16' },
    moduleName: { reader: 'solution/gates/ontology30/gateV3.ts, 102034 l2/mdm/resolveMdmEntity.ts', since: '2026-09-16' },
    entityId: { reader: 'solution/gates/ontology30/gateV3.ts, file name, relationship endpoints', since: '2026-09-16' },
    title: { reader: 'planner / ontology screen (f2_04c)', since: '2026-09-16' },
    description: { reader: 'planner / ontology screen (f2_04c)', since: '2026-09-16' },
    displayField: { reader: 'solution/gates/ontology30/gateV3.ts, ontology screen, basic frontend', since: '2026-09-16' },
    record: { reader: 'solution/gates/ontology30/gateV3.ts (column index, uniqueKeys), solution/ontologyPaths.ts, 102034 l2/mdm/resolveMdmEntity.ts, DDL', since: '2026-09-16' },
    uniqueKeys: { reader: 'solution/gates/ontology30/gateV3.ts, finalize80 I9, DDL/upsert', since: '2026-09-16' },
    lifecycleStates: { reader: 'solution/gates/ontology30/gateV3.ts assembly, finalize80', since: '2026-09-16' },
    initialState: { reader: 'solution/lifecycleInitial.ts (ns5InitialState), finalize80', since: '2026-11-21' },
    transitions: { reader: 'solution/gates/ontology30/gateV3.ts assembly, finalize80 I2, backend', since: '2026-09-16' },
    relationships: { reader: 'solution/gates/ontology30/gateV3.ts (cardinality vs index), 102034 l2/mdm/resolveMdmEntity.ts, ontology screen', since: '2026-09-16' },
    capabilities: { reader: 'solution/gates/ontology30/gateV3.ts, pipeline citedCapabilities, 102034 l2/mdm/resolveMdmEntity.ts', since: '2026-09-16' },
    rules: { reader: 'solution/gates/ontology30/gateV3.ts, pipeline citedRules (rules40 must produce them)', since: '2026-09-16' },
    writer: { reader: 'access60, finalize80 I10, master backend', since: '2026-09-16' },
  },
  Ns5OntologyRoleV3: {
    kind: { reader: 'solution/gates/ontology30/gateV3.ts, 102034 l2/mdm/resolveMdmEntity.ts', since: '2026-09-16' },
    subtype: { reader: 'solution/gates/ontology30/gateV3.ts, 102034 l2/mdm/resolveMdmEntity.ts, registry', since: '2026-09-16' },
    roleTag: { reader: 'attachRole (identification.tags), registry', since: '2026-09-16' },
    source: { reader: 'ontology screen (platform file link), solution/lib.ts platformOntologyPath', since: '2026-09-16' },
  },
  Ns5OntologyTableV3: {
    kind: { reader: 'solution/gates/ontology30/gateV3.ts, 102034 l2/mdm/resolveMdmEntity.ts', since: '2026-09-16' },
    class: { reader: 'solution/gates/ontology30/gateV3.ts, registry', since: '2026-09-16' },
    storage: { reader: 'basic backend DDL, registry', since: '2026-09-16' },
    initialData: { reader: 'agentDefsL1 support70 (seed initial)', since: '2026-10-21' },
  },
  Ns5OntologyFieldV3: {
    to: { reader: 'solution/gates/ontology30/gateV3.ts (record target), backend foreign key', since: '2026-09-16' },
    values: { reader: 'solution/gates/ontology30/gateV3.ts (tightening), frontend select/badge', since: '2026-09-16' },
    fields: { reader: 'solution/ontologyPaths.ts, 102034 l2/mdm/resolveMdmEntity.ts, DDL of the document', since: '2026-09-16' },
    owner: { reader: '102034 l2/mdm/resolveMdmEntity.ts (platform / organization / module), ontology screen', since: '2026-09-16' },
    open: { reader: '102034 l2/mdm/resolveMdmEntity.ts, ontology screen', since: '2026-09-16' },
    secret: { reader: 'the screen mask (102020) and the connection inputSecrets (102021) come with the How', since: '2026-11-27' },
    display: { reader: 'the screen (102020) when it shows the value (onRequest or never); comes with the How', since: '2026-12-01' },
    filledBy: { reader: '102035 solution/ontologyView.ts writtenFieldIdsV3 (a column the system fills is not written by the module), newRelease/widgets/ontology/ontologyPanelModel.ts (read only); 102020/102021 come with the How', since: '2026-12-03' },
    precision: { reader: 'solution/gates/ontology30/contractsV3.ts (normalizeField, mergeWithPlatform), solution/plan/registers.ts, newRelease/widgets/ontology/ontologyPanelModel.ts, agentPlannerL4/helpers/plDiff.ts fieldSlice', since: '2026-12-29' },
  },
  Ns5OntologyRelationshipV3: {
    relationshipId: { reader: 'solution/gates/ontology30/gateV3.ts, index cross-check', since: '2026-09-16' },
    to: { reader: 'solution/gates/ontology30/gateV3.ts, ontology screen', since: '2026-09-16' },
    via: { reader: '102034 l2/mdm/resolveMdmEntity.ts, backend join', since: '2026-09-16' },
    mode: { reader: 'solution/gates/ontology30/gateV3.ts, backend join', since: '2026-09-16' },
    direction: { reader: '102034 l2/mdm/resolveMdmEntity.ts (which end)', since: '2026-09-16' },
    role: { reader: 'mdm_relationship.role', since: '2026-09-16' },
    roles: { reader: 'solution/gates/ontology30/gateV3.ts (catalog roles), mdm_relationship.role', since: '2026-09-16' },
    cardinality: { reader: 'solution/gates/ontology30/gateV3.ts, frontend', since: '2026-09-16' },
    required: { reader: 'access60 own-anchor walk, frontend', since: '2026-09-16' },
    derived: { reader: 'backend: walked, never stored', since: '2026-09-16' },
    path: { reader: 'backend walk of a throughTable link', since: '2026-09-16' },
    title: { reader: 'planner / ontology screen', since: '2026-09-16' },
    description: { reader: 'planner / ontology screen', since: '2026-09-16' },
    target: { reader: 'backend: narrows the far end', since: '2026-09-16' },
  },
  Ns5OntologyIndexEntityV3: {
    entityId: { reader: 'solution/gates/ontology30/gateV3.ts assembly, finalize80 coverage', since: '2026-09-16' },
    kind: { reader: 'registry, ontology screen', since: '2026-09-16' },
    subtype: { reader: 'registry roles[], 102034 l2/mdm/resolveMdmEntity.ts', since: '2026-09-16' },
    class: { reader: 'registry entities[]', since: '2026-09-16' },
  },
  Ns5OntologyIndexRelationshipV3: {
    relationshipId: { reader: 'solution/gates/ontology30/gateV3.ts, access60 anchorPath', since: '2026-09-16' },
    from: { reader: 'solution/gates/ontology30/gateV3.ts, access60', since: '2026-09-16' },
    to: { reader: 'solution/gates/ontology30/gateV3.ts, access60', since: '2026-09-16' },
    type: { reader: 'solution/gates/ontology30/gateV3.ts (cardinality), access60', since: '2026-09-16' },
    required: { reader: 'access60 own-anchor walk follows required edges', since: '2026-09-16' },
    mode: { reader: 'solution/gates/ontology30/gateV3.ts, backend join', since: '2026-09-16' },
    field: { reader: 'backend foreign key', since: '2026-09-16' },
    catalogType: { reader: 'solution/gates/ontology30/gateV3.ts, mdm link()', since: '2026-09-16' },
    through: { reader: 'backend walk', since: '2026-09-16' },
    roles: { reader: 'solution/gates/ontology30/gateV3.ts, mdm_relationship.role', since: '2026-09-16' },
    path: { reader: 'backend walk', since: '2026-09-16' },
    derived: { reader: 'backend: walked, never stored', since: '2026-09-16' },
    description: { reader: 'ontology screen edge label', since: '2026-09-16' },
  },
  Ns5OntologyIndexV3: {
    schemaVersion: { reader: 'solution/gates/ontology30/gateV3.ts, newRelease/widgets/ontology/ontologyV3Model.ts', since: '2026-09-16' },
    moduleName: { reader: 'folder / registry', since: '2026-09-16' },
    businessDomain: { reader: 'planner / UI', since: '2026-09-16' },
    platformOntology: { reader: 'newRelease ontologyPlatformFile(), solution/lib.ts platformOntologyPath', since: '2026-09-16' },
    moduleNamespace: { reader: '102034 l2/mdm/resolveMdmEntity.ts (namespace key), engine MDM_FOREIGN_NAMESPACE', since: '2026-09-16' },
    entities: { reader: 'solution/gates/ontology30/gateV3.ts assembly, finalize80 coverage, registry', since: '2026-09-16' },
    relationships: { reader: 'solution/gates/ontology30/gateV3.ts, access60 anchorPath, backend', since: '2026-09-16' },
  },
  Ns5Rule: {
    ruleId: { reader: 'solution/rulesView.ts, solution/gates/rules40/gate.ts, finalize80 I4, transitions.ruleRefs', since: '2026-09-10' },
    description: { reader: 'solution/rulesView.ts, solution/gates/rules40/gate.ts', since: '2026-09-10' },
  },
  Ns5RulesArtifact: {
    schemaVersion: { reader: 'solution/rulesView.ts (form discriminator)', since: '2026-09-10' },
    moduleName: { reader: 'solution/gates/rules40/gate.ts', since: '2026-09-10' },
    rules: { reader: 'solution/rulesView.ts, solution/gates/rules40/gate.ts, finalize80 I4', since: '2026-09-10' },
  },
  Ns5RulesArtifactV2: {
    schemaVersion: { reader: 'solution/rulesView.ts (form discriminator), 102034 l2/mdm/resolveMdmEntity.ts', since: '2026-09-16' },
    moduleName: { reader: 'folder / planner', since: '2026-09-16' },
    rules: { reader: 'solution/rulesView.ts, solution/gates/rules40/gate.ts, finalize80 I4, 102034 l2/mdm/resolveMdmEntity.ts (clarification screen)', since: '2026-09-16' },
  },
  Ns5WorkflowTrigger: {
    kind: { reader: 'solution/gates/workflows50/gate.ts, tela da Fase 2, harness, backend job', since: '2026-09-12' },
    schedule: { reader: 'solution/gates/workflows50/gate.ts, tela da Fase 2, backend job', since: '2026-09-12' },
    event: { reader: 'solution/gates/workflows50/gate.ts, finalize80 I1 I6, backend', since: '2026-09-12' },
    actorRef: { reader: 'solution/gates/workflows50/gate.ts, tela da Fase 2', since: '2026-09-12' },
  },
  Ns5WorkflowTask: {
    taskId: { reader: 'solution/gates/workflows50/gate.ts', since: '2026-09-10' },
    kind: { reader: 'solution/gates/workflows50/gate.ts, harness (task by kind)', since: '2026-09-10' },
    actorRef: { reader: 'solution/gates/workflows50/gate.ts', since: '2026-09-10' },
    journeyRef: { reader: 'solution/gates/workflows50/gate.ts, finalize80 I6, tela da Fase 2', since: '2026-09-10' },
    entityRef: { reader: 'solution/gates/workflows50/gate.ts, finalize80 I1 I2, backend job, executor LLM', since: '2026-09-12' },
    effect: { reader: 'solution/gates/workflows50/gate.ts, finalize80 I2, backend job', since: '2026-09-12' },
    transitionRef: { reader: 'solution/gates/workflows50/gate.ts, finalize80 I1 I2', since: '2026-09-12' },
    entityEffects: { reader: 'solution/gates/workflows50/gate.ts, solution/arrivalEffects.ts, agentPlannerL4/helpers/plDiff.ts, L1 taskEffects (How)', since: '2026-11-22' },
    next: { reader: 'solution/gates/workflows50/gate.ts', since: '2026-09-10' },
    description: { reader: 'solution/gates/workflows50/gate.ts, executor LLM', since: '2026-09-10' },
    icon: { reader: 'solution/poolPlan.ts (L4_TEXT_ATTRIBUTES), newRelease screen', since: '2026-10-27' },
    wake: { reader: 'solution/gates/workflows50/gate.ts, agentPlannerL4/helpers/plDiff.ts, newRelease/widgets/workflows/workflowsModel.ts, L1 workflow engine (How)', since: '2026-10-19' },
  },
  Ns5WorkflowProcess: {
    processId: { reader: 'solution/gates/workflows50/gate.ts', since: '2026-09-10' },
    title: { reader: 'solution/gates/workflows50/gate.ts', since: '2026-09-10' },
    description: { reader: 'solution/gates/workflows50/gate.ts', since: '2026-09-10' },
    trigger: { reader: 'solution/gates/workflows50/gate.ts, tela da Fase 2, harness, backend job', since: '2026-09-12' },
    tasks: { reader: 'solution/gates/workflows50/gate.ts, finalize80 I6', since: '2026-09-10' },
    functions: { reader: 'solution/gates/workflows50/gate.ts, agentPlannerL4/helpers/plDiff.ts, newRelease/widgets/workflows/workflowsModel.ts, L1 workflow service', since: '2026-10-15' },
    room: { reader: 'solution/gates/workflows50/gate.ts, agentPlannerL4/helpers/plDiff.ts, newRelease/widgets/workflows/workflowsModel.ts, L1 workflow engine (How)', since: '2026-10-19' },
  },
  Ns5JourneyDecision: {
    journeyId: { reader: 'solution/gates/workflows50/gate.ts, tela da Fase 2', since: '2026-09-12' },
    inProcess: { reader: 'solution/gates/workflows50/gate.ts, tela da Fase 2', since: '2026-09-12' },
    processId: { reader: 'solution/gates/workflows50/gate.ts, tela da Fase 2', since: '2026-09-12' },
  },
  Ns5WorkflowsArtifact: {
    schemaVersion: { reader: 'newRelease/widgets/workflows/workflowsModel.ts', since: '2026-09-10' },
    moduleName: { reader: 'solution/gates/workflows50/gate.ts', since: '2026-09-10' },
    processes: { reader: 'solution/gates/workflows50/gate.ts, finalize80 I6', since: '2026-09-10' },
    journeyDecisions: { reader: 'solution/gates/workflows50/gate.ts, tela da Fase 2', since: '2026-09-12' },
    systemDecisions: { reader: 'solution/gates/workflows50/contracts.ts normalize (dropDuplicateTask), tela da Fase 2', since: '2026-09-12' },
  },
  Ns5AccessGrant: {
    grantId: { reader: 'solution/gates/access60/gate.ts', since: '2026-09-10' },
    actorRef: { reader: 'solution/gates/access60/gate.ts', since: '2026-09-11' },
    title: { reader: 'tela da matriz', since: '2026-09-12' },
    description: { reader: 'tela da matriz', since: '2026-09-12' },
    entityRefs: { reader: 'solution/gates/access60/gate.ts, finalize80 I1', since: '2026-09-10' },
    dataScope: { reader: 'solution/gates/access60/gate.ts, basic backend', since: '2026-09-10' },
    disclosure: { reader: 'solution/gates/access60/gate.ts, basic backend', since: '2026-09-10' },
  },
  Ns5AccessDataScope: {
    mode: { reader: 'solution/gates/access60/gate.ts, basic backend, finalize80 I5', since: '2026-09-10' },
    anchorEntity: { reader: 'solution/gates/access60/gate.ts, basic backend, finalize80 I1 I5', since: '2026-09-10' },
    description: { reader: 'solution/gates/access60/gate.ts', since: '2026-09-10' },
  },
  Ns5AccessDisclosure: {
    mode: { reader: 'solution/gates/access60/gate.ts, basic backend', since: '2026-09-10' },
    allowedFields: { reader: 'basic backend', since: '2026-09-10' },
    deniedFields: { reader: 'basic backend', since: '2026-09-10' },
    description: { reader: 'solution/gates/access60/gate.ts', since: '2026-09-10' },
  },
  Ns5AccessArtifact: {
    schemaVersion: { reader: 'solution/candidate/moduleRevision.ts (mapSchemas)', since: '2026-09-10' },
    moduleName: { reader: 'solution/gates/access60/gate.ts', since: '2026-09-10' },
    actors: { reader: 'steps/access60/agentNs5Access.ts persist from pipeline, finalize80 I3', since: '2026-09-11' },
    grants: { reader: 'solution/gates/access60/gate.ts, basic backend', since: '2026-09-10' },
  },
  Ns5IntegrationItem: {
    id: { reader: 'solution/gates/integration70/gate.ts', since: '2026-09-10' },
    kind: { reader: 'solution/gates/integration70/gate.ts', since: '2026-09-10' },
    from: { reader: 'solution/gates/integration70/gate.ts, finalize80 I11 I12', since: '2026-09-10' },
    to: { reader: 'solution/gates/integration70/gate.ts, finalize80 I12', since: '2026-09-10' },
    event: { reader: 'solution/gates/integration70/gate.ts, finalize80 I11, workflows50 trigger.event', since: '2026-09-12' },
    writes: { reader: 'legacy arrival form only: solution/arrivalEffects.ts, solution/gates/integration70/gate.ts, finalize80 I10', since: '2026-09-12' },
    effect: { reader: 'legacy arrival form only: solution/arrivalEffects.ts, solution/gates/integration70/gate.ts, master backend', since: '2026-09-12' },
    transitionRef: { reader: 'solution/gates/integration70/gate.ts (dropped unless effect transition), master backend handler', since: '2026-09-12' },
    on: { reader: 'solution/gates/integration70/gate.ts, finalize80 I12, registry events', since: '2026-09-12' },
    carries: { reader: 'solution/integrationFit.ts publishedRecordOf, solution/gates/integration70/gate.ts', since: '2026-12-22' },
    description: { reader: 'solution/gates/integration70/gate.ts, master backend (payload mapping rule)', since: '2026-09-10' },
    entityRefs: { reader: 'solution/gates/integration70/gate.ts', since: '2026-09-10' },
    entityEffects: { reader: 'solution/gates/integration70/gate.ts, solution/arrivalEffects.ts, solution/entityWriter.ts, finalize80 I1 I10 I12, master backend', since: '2026-11-20' },
    maps: { reader: 'solution/integrationFit.ts (checkIntegrationFit; l4_p4_284 s2 calls it from finalize80 and gate40)', since: '2026-12-05' },
  },
  Ns5IntegrationPlugin: {
    pluginId: { reader: 'solution/gates/integration70/gate.ts', since: '2026-09-10' },
    description: { reader: 'solution/gates/integration70/gate.ts', since: '2026-09-10' },
    usedBy: { reader: 'solution/gates/integration70/gate.ts, finalize80 I12', since: '2026-09-12' },
  },
  Ns5IntegrationConnection: {
    connectionId: { reader: 'solution/gates/integration70/gate.ts', since: '2026-11-17' },
    operationId: { reader: 'solution/gates/integration70/gate.ts', since: '2026-11-17' },
    direction: { reader: 'solution/gates/integration70/contracts.ts normalize, solution/gates/integration70/gate.ts, finalize80 I12', since: '2026-11-17' },
    usedBy: { reader: 'solution/gates/integration70/gate.ts, finalize80 I12 (call only)', since: '2026-11-17' },
    entityRefs: { reader: 'call still; serve arrival only on the legacy form: solution/gates/integration70/gate.ts, solution/arrivalEffects.ts, finalize80 I12', since: '2026-11-17' },
    effect: { reader: 'call still; serve arrival only on the legacy form: solution/gates/integration70/gate.ts, solution/arrivalEffects.ts, finalize80 I10', since: '2026-11-17' },
    entityEffects: { reader: 'solution/gates/integration70/gate.ts, solution/arrivalEffects.ts, solution/entityWriter.ts, finalize80 I1 I10 I12, master backend', since: '2026-11-20' },
    description: { reader: 'steps/integration70/agentNs5Integration.ts persist', since: '2026-11-17' },
  },
  Ns5IntegrationRequestArtifact: {
    schemaVersion: { reader: 'finalize80 persist tobe/integration', since: '2026-09-12' },
    requestedBy: { reader: 'finalize80 I11, sibling /rebuild all', since: '2026-09-12' },
    eventId: { reader: 'finalize80 I11, sibling integration70', since: '2026-09-12' },
    on: { reader: 'finalize80 I11 suggestion', since: '2026-09-12' },
    entityRefs: { reader: 'finalize80 I11', since: '2026-09-12' },
    description: { reader: 'finalize80 I11, sibling prompt', since: '2026-09-12' },
    status: { reader: 'finalize80 I11, Fase 3/4 consumer', since: '2026-09-12' },
    to: { reader: 'finalize80 I11 organization inbox', since: '2026-09-12' },
  },
  Ns5IntegrationArtifact: {
    schemaVersion: { reader: 'newRelease/widgets/integration/integrationModel.ts, agentNewReleasePrompt/steps/edit30/edit30.ts', since: '2026-09-10' },
    moduleName: { reader: 'solution/gates/integration70/gate.ts', since: '2026-09-10' },
    inbound: { reader: 'solution/gates/integration70/gate.ts, sidecar / basic backend, finalize80 I11', since: '2026-09-10' },
    outbound: { reader: 'solution/gates/integration70/gate.ts, sidecar / basic backend, registry events, finalize80 I12', since: '2026-09-10' },
    plugins: { reader: 'solution/gates/integration70/gate.ts, sidecar / basic backend, finalize80 I12', since: '2026-09-10' },
    connections: { reader: 'solution/gates/integration70/gate.ts (l4_p4_107 s2b), finalize80 I12 (s2d), L1 persistence and connection ports', since: '2026-11-17' },
    externalSystems: { reader: 'solution/gates/integration70/gate.ts (validateExternalSystems), solution/helpers/connectionCatalog.ts, the step reading a sibling\'s systems (l4_p4_117)', since: '2026-11-19' },
  },
  Ns5IntegrationExternalSystem: {
    id: { reader: 'solution/gates/integration70/gate.ts (id shape, uniqueness, no platform or sibling repeat), solution/helpers/connectionCatalog.ts', since: '2026-11-19' },
    title: { reader: 'solution/gates/integration70/gate.ts (not empty), planner / UI', since: '2026-11-19' },
    description: { reader: 'solution/gates/integration70/gate.ts (not empty), planner / UI', since: '2026-11-19' },
    settings: { reader: 'solution/gates/integration70/gate.ts (validateExternalSystems)', since: '2026-11-19' },
    operations: { reader: 'solution/gates/integration70/gate.ts (validateExternalSystems), solution/helpers/connectionCatalog.ts', since: '2026-11-19' },
  },
};

function interfaceBody(source: string, name: string): string {
  const match = source.match(new RegExp(`export interface ${name}\\b[^{]*\\{`));
  if (!match || match.index === undefined) throw new Error(`interface ${name} not found`);
  const start = match.index + match[0].length - 1;
  let depth = 0;
  for (let index = start; index < source.length; index += 1) {
    const char = source[index];
    if (char === '{') depth += 1;
    else if (char === '}') {
      depth -= 1;
      if (depth === 0) return source.slice(start + 1, index);
    }
  }
  throw new Error(`interface ${name} is unclosed`);
}

function keysOf(body: string): string[] {
  const stripped = body.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  const keys: string[] = [];
  let depth = 0;
  for (const line of stripped.split('\n')) {
    const opens = (line.match(/\{/g) || []).length;
    const closes = (line.match(/\}/g) || []).length;
    if (depth === 0) {
      const property = line.match(/^\s+(?:readonly\s+)?([A-Za-z][A-Za-z0-9]*)\??\s*:/);
      if (property) keys.push(property[1]);
    }
    depth += opens - closes;
  }
  return keys;
}

test('NS5 source contracts do not gain a key without a non-LLM reader', () => {
  for (const [artifact, spec] of Object.entries(CONTRACTS)) {
    const source = readFileSync(spec.file, 'utf8');
    const found = keysOf(interfaceBody(source, spec.name));
    const table = KEYS[artifact];
    assert.ok(table, `${artifact} is missing from the ratchet table`);
    const extra = found.filter(key => !(key in table) && !(artifact === 'Ns5JourneyArtifact' && key === 'businessHash'));
    if (extra.length) {
      assert.fail(
        `${artifact} gained structured key(s) without a ratchet entry: ${extra.join(', ')}. `
        + `Add { reader: '<file that reads it without an LLM>', since: 'YYYY-MM-DD' }.`,
      );
    }
    for (const key of found) {
      if (!(key in table)) continue;
      assert.ok(table[key].reader, `${artifact}.${key} needs a reader`);
      assert.ok(table[key].since, `${artifact}.${key} needs a since date`);
    }
  }
});

test('details and transitions are registered with finalize80 / basic backend readers', () => {
  assert.match(KEYS.Ns5OntologyEntityArtifact.details.reader, /finalize80/);
  assert.match(KEYS.Ns5OntologyEntityArtifact.transitions.reader, /finalize80/);
});

test('ns5_19 uniqueness, typed details, relationship description, enum labels and constraints have readers', () => {
  assert.match(KEYS.Ns5OntologyField.unique.reader, /ontology30\/gate/);
  assert.match(KEYS.Ns5OntologyField.constraints.reader, /DDL/);
  assert.match(KEYS.Ns5OntologyEntityArtifact.uniqueKeys.reader, /finalize80 I9/);
  assert.match(KEYS.Ns5OntologyRelationship.description.reader, /ontology screen/);
  assert.match(KEYS.Ns5OntologyField.enum.reader, /select\/badge/);
  assert.match(KEYS.Ns5ModuleArtifact.details.reader, /typed/);
});

test('rules40 title and appliesTo were removed; I4 reads cited ruleRefs', () => {
  assert.equal('title' in KEYS.Ns5Rule, false);
  assert.equal('appliesTo' in KEYS.Ns5Rule, false);
  assert.match(KEYS.Ns5Rule.ruleId.reader, /finalize80 I4/);
  assert.match(KEYS.Ns5RulesArtifact.rules.reader, /finalize80/);
  // ns5_45: the map form carries the same catalog and has the same readers.
  assert.match(KEYS.Ns5RulesArtifactV2.rules.reader, /finalize80 I4/);
  assert.match(KEYS.Ns5RulesArtifactV2.rules.reader, /rulesView/);
  assert.equal('title' in KEYS.Ns5RulesArtifactV2, false);
});

test('module.details is registered with the ontology30 persist as reader', () => {
  assert.match(KEYS.Ns5ModuleArtifact.details.reader, /ontology30/);
  assert.match(KEYS.Ns5ModuleArtifact.details.since, /2026-09-11/);
});

test('workflows50 tasks are registered with the workflows gate as reader', () => {
  assert.match(KEYS.Ns5WorkflowTask.actorRef.reader, /workflows50\/gate/);
  assert.match(KEYS.Ns5WorkflowsArtifact.processes.reader, /finalize80/);
  assert.equal('stepRef' in KEYS.Ns5WorkflowTask, false);
  assert.match(KEYS.Ns5WorkflowTrigger.kind.reader, /tela da Fase 2/);
  assert.match(KEYS.Ns5WorkflowTask.entityRef.reader, /backend job/);
  assert.match(KEYS.Ns5JourneyDecision.inProcess.reader, /tela da Fase 2/);
});

test('access60 disclosure fields are registered with the basic backend as reader', () => {
  assert.equal(KEYS.Ns5AccessDisclosure.allowedFields.reader, 'basic backend');
  assert.equal(KEYS.Ns5AccessDisclosure.deniedFields.reader, 'basic backend');
  assert.match(KEYS.Ns5AccessDataScope.anchorEntity.reader, /basic backend/);
});

test('integration70 inbound/outbound/plugins are registered with the sidecar as reader', () => {
  assert.match(KEYS.Ns5IntegrationArtifact.inbound.reader, /sidecar/);
  assert.match(KEYS.Ns5IntegrationArtifact.outbound.reader, /sidecar/);
  assert.match(KEYS.Ns5IntegrationArtifact.plugins.reader, /sidecar/);
  assert.match(KEYS.Ns5IntegrationItem.from.reader, /integration70\/gate/);
  assert.match(KEYS.Ns5IntegrationPlugin.pluginId.reader, /integration70\/gate/);
});

test('module.actors and module.scope were removed; access.actors is the reader', () => {
  assert.equal('actors' in KEYS.Ns5ModuleArtifact, false);
  assert.equal('scope' in KEYS.Ns5ModuleArtifact, false);
  assert.equal('Ns5AccessProfile' in KEYS, false);
  assert.match(KEYS.Ns5AccessArtifact.actors.reader, /finalize80 I3/);
  assert.match(KEYS.Ns5AccessGrant.actorRef.reader, /access60\/gate/);
});

test('access.authorities and grant.authorityRef were removed; grant title is the matrix screen', () => {
  assert.equal('Ns5AccessAuthority' in KEYS, false);
  assert.equal('authorities' in KEYS.Ns5AccessArtifact, false);
  assert.equal('authorityRef' in KEYS.Ns5AccessGrant, false);
  assert.equal(KEYS.Ns5AccessGrant.title.reader, 'tela da matriz');
  assert.equal(KEYS.Ns5AccessGrant.description.reader, 'tela da matriz');
});

test('ns5_42 v3 ontology keys have non-LLM readers', () => {
  assert.match(KEYS.Ns5OntologyEntityV3Base.record.reader, /gateV3/);
  assert.match(KEYS.Ns5OntologyEntityV3Base.relationships.reader, /gateV3/);
  assert.match(KEYS.Ns5OntologyEntityV3Base.capabilities.reader, /citedCapabilities/);
  assert.match(KEYS.Ns5OntologyEntityV3Base.rules.reader, /citedRules/);
  assert.match(KEYS.Ns5OntologyRoleV3.source.reader, /platformOntologyPath/);
  assert.match(KEYS.Ns5OntologyRoleV3.roleTag.reader, /attachRole/);
  assert.match(KEYS.Ns5OntologyIndexV3.moduleNamespace.reader, /MDM_FOREIGN_NAMESPACE/);
});

test('module10 and journeys20 contracts are registered with non-LLM readers', () => {
  assert.match(KEYS.Ns5ModuleActor.origin.reader, /journeys20/);
  assert.match(KEYS.Ns5JourneyStep.kind.reader, /finalize80/);
  assert.equal('businessHash' in KEYS.Ns5JourneyArtifact, false);
  assert.match(KEYS.Ns5JourneyIndexArtifact.journeys.reader, /finalize80/);
  assert.match(KEYS.Ns5OntologyIndexArtifact.relationships.reader, /access60/);
});

test('ns5_28 act effect and transitionRef have I2 / backend / frontend readers', () => {
  assert.match(KEYS.Ns5JourneyStep.effect.reader, /finalize80 I2/);
  assert.match(KEYS.Ns5JourneyStep.effect.reader, /backend/);
  assert.match(KEYS.Ns5JourneyStep.effect.reader, /frontend/);
  assert.match(KEYS.Ns5JourneyStep.transitionRef.reader, /finalize80 I2/);
  assert.match(KEYS.Ns5JourneyStep.transitionRef.reader, /backend/);
  assert.match(KEYS.Ns5JourneyStep.transitionRef.reader, /frontend/);
  assert.match(KEYS.Ns5JourneyStep.effect.since, /2026-09-12/);
});
