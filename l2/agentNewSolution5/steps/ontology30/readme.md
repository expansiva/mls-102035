# ontology30 — the things of the business and what may happen to them

Plan + fan-out, like NS4 E4: one overview call (`submitNs5OntologyPlan`), one call per entity
(`submitNs5Entity`), then a deterministic finalize. The child step prompt is `entity:<Name>`; a repair
round keeps the request on the parent step, and the child reads only its own entity from there. In a repair,
`## Current draft` is the saved table exactly as `submitNs5Entity` returns it (l4_p4_445): lists instead of
the maps of the file, only the keys of that entity's tool schema, calculated values back in `derived[]`; what
the code derives (`id`, `version`, the platform's keys, `via`) is not there. An answer that did not join is
shown as it came.
After the detail, a sequential step with no model waits, then opens a code judge per table
(`judge:<Name>`) inside itself and the check beside it. The finalize still
decides the return: fix 1, judge 2 of the repaired tables, fix 2, then Ontology · check.
A repair asked by judge35 or the reread does not open that judge; the one of the reread is titled
`Ontology · fix (review)`.
Writes `l4/<mod>/ontology/<Entity>.defs.ts` and `ontology/index.defs.ts`. Clarification is reserved
and has no screen; `/fast` auto-approves.

## Settings (l4_p4_443)

Order of the step: table list → `Ontology · settings` → detail. The settings is one sequential call
(`promptSettings.md`, alias `reasoning`). It receives the request, the research, the actors (no `system`
one), the business journeys and the records of the list except `external`, `ddm`, `inbound` and time
series: title, description, organization or module, who points at it and what the journeys do with it.
It never receives the `writer`. It answers who keeps each record and each step with its operation, the
operations left `without` and why, or `leftOut` with the reason, and the title and goal of each keeper's
journey.

The code checks only the form (`ontologySettings.ts`): every record once; each table with a see step (never left out), create,
change, and delete or retire, or the operation in `without` with its reason; who retires also restores,
by the same rule. It writes `journeys/settings<Actor>.defs.ts` with `group: "settings"`, `tables` marked
`CRUD` and the steps (`see` → `inspect`; `create`, `delete` → `act` of the same effect; `change`,
`retire`, `restore` → `act` `update`), then the `writer` (`crud` for a record the settings creates and no
business journey creates), and only then schedules the detail, which reads these journeys like any other.
Nothing to configure writes no journey. A call or an answer that still fails after the retries leaves the
module without settings, with a warning on the step: the code never makes a record up.

## v3 (ns5_42) — what the step generates today

The step generates the **v3** ontology: a module ontology written ON TOP of the platform ontology
(`/_102034_/l4/ontology/mdm.defs.ts`). An entity is either a `role` — a papel over an MDM subtype,
copied from the platform record and only tightened, plus the branch `details.<moduleName>` — or an
`entity`, a table of the module whose columns exist only where there is an index and whose
everything else lives in one `details` document. `submitNs5RelationshipBindings` is gone: the
realization is derived from the `mode` of the plan.

Since ns5_46 every entity also carries a **family**, declared by the plan: `mdm` (the master record, and
always a role), `tdm` (the movement of this module) or `ddm` (what is recalculated and has no writer).
The family is the catalog the fan-out starts from — `mdm.defs.ts`, `tdm.defs.ts` or `ddm.defs.ts` in
`mls-102034/l4/ontology/` — and the catalog its capability ids are checked against. Before it, a table
started from nothing and each call of the fan-out invented what a table may do.

An `external` entity names a `connectionId`: a connection of the platform catalog, or a system a sibling module declares (the plan prompt lists both), or, if neither serves, the name (lowerCamel, new) of a system this module declares in integration. The ontology gate checks the form. Integration checks the origin.

The generation lives in `contractsV3.ts` + `gateV3.ts` + `schemas/ontology-{plan,entity}-v3.schema.json`.
`contracts.ts` and `gate.ts` next door are the **v2** normalize and gate: the eleven other
modules are recorded in v2 and `replayRealRuns.test.ts` replays them byte for byte through those exact
functions. Who writes each entity is not in those files: `solution/entityWriter.ts` (no `fs`, no gate). They stay v2 until ns5_44 regenerates them (ns5_43 T7). The v3 form is proved against the
four hand-written `agendaClinica` files in `fixtures/agendaClinica-v3/` by `agentNs5OntologyV3.test.ts`.

The tool schemas ask for **arrays** of `{ id, … }` where the artifact keeps a string-keyed map
(`record.fields`, `capabilities`, `relationships`): a strict tool schema must declare
`additionalProperties: false` on every object, so an open key set is not expressible. `normalize`
turns the arrays into the maps and still reads a map, so a hand-written file goes through unchanged.

The starting point of a role also gives the value of a platform `default` and, after the branches, the fields inside each value type the module writes (l4_p4_456).

## Repair request on the child

The platform stores `entity:<Name>` on the child. The request (code check, `judge35` via `decide`, or reread) stays on the parent prompt, keyed by entity. The child reads that prompt and keeps only its own entry.

## Input

- The original request (`sourcePrompt`)
- Actors from `module.defs.ts`
- Journeys (`business` entire: `entity`, `affects`, `decide`)
- Plan prompt: internal actors whose journeys name a personal scope (own / team / assigned)
  as data ("Actors whose scope is personal"); not a rule — the model decides the Person role
- Platform level-1 catalog as placeholders, plus the platform catalog (services and role rules) from `platform.defs.ts`

## Output

`Ns5OntologyEntityArtifact` per entity: kind, party, mdmSubtype, displayField, namespace fields,
`unique` / `uniqueKeys`, typed `details`, lifecycle states, allowed transitions (`ruleRefs`
optional), storage, `writer: 'journey' | 'crud' | 'inbound'` (omitted = journey). Index: entity order plus relationships with field realization and a
one-sentence `description`. Organization-wide aggregates go in typed `module.details` (plan
`moduleDetails`). No `kind: projection`, `derivation`, `role`, `sourceRefs`, `useRules` or
`lifecyclePredicates`.

## Form (v2)

| fact | where | not |
|---|---|---|
| type, required, `unique`, `uniqueKeys`, intrinsic domain (`constraints`) | ontology | business policy |
| calculated value | `details.{name}.{type, description}` | a projection entity |
| relationship edge label | `relationships[].description` | `title` |
| closed-domain label | `enum[{ value, title }]` | `NS4_PHRASES` (chrome only) |
| organization policy ("max 12 installments") | `rules.{ruleId, description}` | `constraints` |
| value that varies per record | a field the rule cites | a constant in `constraints` |

## Invariants

- MDM: `target: mdm`, `scope: organization`, `mdmType = '<mod>.<Entity>'`, `mdmSubtype` in level 1,
  `fields[]` without `idField` (`NS5_ONTOLOGY_MDM_ID_IN_FIELDS`), no lifecycle.
- Non-mdm stored identity: `idField` in `fields[]`, uuid, required.
- `displayField` is a field of the entity, or of level-1 identification/base when mdm.
- `appendOnly` has no lifecycle.
- An entity with written fields (`fields` besides `idField`; mdm namespace) is the
  `entity` of an `act`, listed in an act's `affects`, **or** `writer: 'crud'` / `'inbound'`,
  **or** derived `parent` (many-side of a `manyToOne`/`oneToMany` whose other side has a
  writer; among several parents, a journey writer wins over `crud`) / `attach` (mdm referenced by a required FK of a create `act`)
  (`NS5_ONTOLOGY_ENTITY_WITHOUT_WRITER`). This gate does not pass `outside` (processes and integration come later). Derived writers land on `normalizations[]`
  as `writerDerived`. Normalize drops `crud`/`inbound` when an `act` already writes it;
  crud plus lifecycle is also dropped. `valueObject` is out; normalize also drops its
  `writer`/`mutability` (`dropValueObjectTableAttrs` — no table).
- `unique` on `storage.idField` and `uniqueKeys` that contain the idField are dropped
  (`dropUniqueIdField` / `dropUniqueKeyIdField`). `NS5_ONTOLOGY_UNIQUE_ID_FIELD` is
  gone. `NS5_ONTOLOGY_UNIQUE_KEYS_ID_FIELD` stays as the skip-normalize net.
- Journeys that include an `act` with `effect: 'transition'` or a `decide` on an entity require
  `lifecycleStates` / `transitions` (`NS5_ONTOLOGY_LIFECYCLE_REQUIRED`). `create` / `update` do
  not count. Normalize drops `appendOnly` on that entity before the gate (mutability is frozen
  on the plan). The gate still rejects `appendOnly` if normalize is skipped. A `decide` also
  needs two transitions from the same origin (`NS5_ONTOLOGY_LIFECYCLE_BRANCHING_REQUIRED`). Same
  predicate as finalize80 I2 (`collectNs5LifecycleSignal`); I2 checks a cited `transitionRef`
  (`effect: 'transition'`, `by` and reachable `from`).
- A journey `transitionRef` (`effect: 'transition'`) on this entity must be a declared `transitionId`
  (`NS5_ONTOLOGY_TRANSITION_REF_MISSING`). Normalize adds the journey actor to `by` when
  the transition exists without it (`addTransitionBy`). `effect: 'create'` on mdm is valid.
- Transitions: `from`/`to` are declared states; `by` is actor ids, `system` or `time`. An
  actor/command state not reachable from a source SCC fails (a cycle back to the birth
  state is reachable; an isolated state in an entity with transitions stays
  `NS5_ONTOLOGY_STATE_UNREACHABLE`). `time` states must not be arrived at by a transition.
- Relationships follow n15 plus a real FK: resolvable fields, non-owning mdm endpoint exactly
  `[idField]`, both ends required. Owner stores a `uuid` FK or a `json` collection, never
  `id → id`. MDM with `fields: []` cannot be owner
  (`NS5_ONTOLOGY_RELATIONSHIP_MDM_OWNER_WITHOUT_NAMESPACE`).
- A supporting/event entity whose content fields are ⊆ {url, fileName, mimeType, text} and that
  links `oneToOne`/`oneToMany` to an mdm entity is a warning
  (`NS5_ONTOLOGY_PLATFORM_SERVICE_CANDIDATE`, attachments/comments already exist) plus a
  `systemDecision` (`keepEntity` | `usePlatformService`). Name matching is not a gate.
- Every journey `entity`/`affects` exists on the **full** ontology (plan and bindings), except
  names `liftNs5AggregateOnlyEntities` moved to `module.details`. Isolated entity validation
  does not run that check — the fan-out only has one entity. An entity no journey cites is a
  warning, not an error.
- Gate repair is bounded (2) per LLM call. Entity fan-out repairs missing/invalid entities in the
  finalizer (2 rounds). A run then continues to `rules40`.
- p4_20: after writing, every `ontology/<Entity>.defs.ts`, `ontology/index.defs.ts` and, after a lift, `module.defs.ts` go through the Studio compiler (`helpers/ns5Compile.ts`, never a disk tsc). Diagnostics go to this step's repair as `gateFeedback`, same budget as the gate; past it the step is `failed` with the error. `steps.ontology30.compile` records `clean`/`errors`/`unavailable` and the file count; `unavailable` (no `mls.l2.typescript`) is a state, never clean. An entity file's diagnostic goes to that entity's targeted repair; an error outside the entity files fails the step.

## Known traps

- Calculated totals are `details` on the owning entity, or `module.details` when they
  belong to the module (`NS5_ONTOLOGY_AGGREGATE_ONLY_ENTITY`). Not a projection entity.
  After fan-out, `liftNs5AggregateOnlyEntities` moves a non-mdm aggregate-only entity
  (`core`/`supporting`/`valueObject`/`event`, details not empty, writer kind none, no
  field besides `idField`, no lifecycle) into `module.details` and drops it (the model
  keeps creating a panel; prompt plus gate did not stop it). A period field is not a
  panel — it belongs in `module.details` description. Extra identity-only panels still
  record leftover fields as `liftedFields`. Lifted ids are stored as
  `liftedAggregateEntities[]` on the ontology30 `pipeline.json` step so finalize80 I1
  can accept journey refs to them. A relationship to another entity is not lifted —
  the gate remains the net. Two entities claiming the same details key fail
  `NS5_ONTOLOGY_AGGREGATE_DETAIL_COLLISION`. When a panel is lifted, it replaces the
  same keys on `plan.moduleDetails`; plan keys the panel does not name stay.
  `normalizations[]` and `liftedFields` are stored on `pipeline.json` `ontology30`.
- MDM `fields[]` is the module namespace and may be empty. Identity is `storage.idField`.
- Do not add prompt examples of a domain. Placeholders (`<Person>`, `<Entity>`) are context.
- `mdmSubtype` is only on `kind: mdm`. `mutability: appendOnly` is never on mdm. The model fills
  both on every entity; normalize drops them before the gate. The gate still fails a real mdm
  entity that lacks `mdmSubtype`.
- Normalize also drops `appendOnly` when `collectNs5LifecycleSignal` is on (`effect: 'transition'`
  or a `decide`). Prompt plus gate feedback did not stop the model from keeping the label. The gate
  still fails if someone skips normalize.
- p4_21: `gate.ts`, `contracts.ts`, `gateV3.ts`, `contractsV3.ts` moved to `solution/gates/ontology30/` (pure normalize/validate, used outside the agent; `mls-base/skills/agentCodeIsPrivate.md`). The LLM tool (buildNs5Ontology{Plan,Entity,Bindings}Tool, buildNs5Ontology{Plan,Entity}V3Tool) stayed in the agent: it moved, body unchanged, to `agentNs5Ontology.ts`. Dated reexport left at the old path of `gate.ts`, `gateV3.ts`, `contractsV3.ts` for consumers of another owner (newRelease, agentReviewSolution); delete it when they switch.

- l4_p4_125: what an administrator gives to connect the module to a system outside the app (where it is, the key, a secret agreed with it) is neither a journey nor an entity of the module; the platform keeps it (`integration70` declares it in `externalSystems.settings`). Intent in `prompt.md`, no gate.

- l4_p4_126: what an administrator gives to connect the module to a system outside the app is neither a journey, an entity, a field, a rule, a permission nor a process of the module; the platform keeps it (`integration70` declares it in `externalSystems.settings`). One sentence in `prompt.md`, no gate.

## A list of choices with no values (l4_p4_445)

The entity gate sends two forms back to the model, at every level of the record: a `record` with no `to` (a calculated one is left alone) (`NS5_ONTOLOGY_RECORD_WITHOUT_TO`), and a `string` or `text` whose `pattern` only enumerates fixed words, as `^(a|b|c)$` (`NS5_ONTOLOGY_TEXT_IS_LIST`). The message is one: a `record` names in `to` what it points at, and a closed list is an `enum` with its `values`. A format pattern passes. The derived form of the tool has no `to`, so a derived `record` can only come back as another type.

## What the code normalizes on an entity (l4_p4_420)

Each one is recorded in the entity `normalizations`.

- A field description that cites a dotted capability id of the catalog of the entity's family adds the capability, with the description as its sentence.
- A `record` field marked `filledBy: "module"` loses the mark when a journey that creates the entity has, before that `act`, a `locate` or an `inspect` of the target (l4_p4_445).
- l4_p4_445: a record with `lifecycleStates`, no `status`, and exactly one `enum` column whose values are those states: before the assembly check the finalizer renames it to `status` (its own titles, `indexed`, `filledBy: "module"`), in `uniqueKeys`, `displayField` and the transition `payload` too, and in a repair in `access` (`allowedFields`, `deniedFields`) and `integration` (`maps[].field`, `carries`), files and drafts (`statusColumnFromEnum`). With none or more than one, nothing changes.
- On a record with `lifecycleStates`, `status` is `filledBy: "module"`.
- l4_p4_435: an assembly error under `entities.<Entity>.` goes back to that entity while a repair round is left. With none left, a missing `status` column (the only error) is written by the code from `lifecycleStates` (`statusColumnFromLifecycle`).
- A `record` field marked `filledBy: "module"` whose target is a platform subtype the plan declares neither as an entity nor as the subtype of a role becomes a `string` (l4_p4_421).
- A capability, rule or relationship id written with dots or underscores is joined as lowerCamel (`locate.livres` → `locateLivres`), and a module prefix that differs only in case, `_` or `-` takes the module's spelling; if the result already exists, the gate charges the id (l4_p4_422).
- A `displayField` the entity did not create is, in this order: the same field id elsewhere in the record, the first required and unique text, the first required text, the sequence number. The finalizer writes it on the plan too. With none, the gate charges it.
- Form only, recorded as `formFixed`: the cardinality of the plan; the fk column the plan declares; a link that is not of the plan is removed; an object column goes into `details`; a column is indexed; an empty capability takes the catalog sentence, or leaves when it is of the module; `filledBy` on a group, `timeField` outside a series, the unique key of a derived table and the writer of a `ddm` are removed; an external record keeps no capabilities and no retention; a platform domain goes back to the platform's.
