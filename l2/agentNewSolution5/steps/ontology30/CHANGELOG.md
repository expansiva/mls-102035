# ontology30

## 2026-12-29 (l4_p4_481 s2)

- `prompt.md` and `promptEntity.md`: a phone, a WhatsApp handle or an e-mail is data of the person or the company (`details.base.contacts`), not a link. `promptEntity.md` also asks for `contacts.type` with every contact code, titled in the user language.

## 2026-12-29 (l4_p4_481 s1)

- The entity request of a person or company role lists `contact` under `## Types shared by the project`.

## 2026-12-29 (l4_p4_480 s2)

- The entity request of a person or company role includes `## Types shared by the project`. After normalisation, `docType` enum codes take that spelling.
- `promptEntity.md`, rule 2: `docType` becomes an enum of the codes in that section; a missing type is added in capitals.

## 2026-12-29 (l4_p4_478 s5)

- `promptEntity.md`, rule 2: the one exception (a platform `string` may become an `enum` with this module's own values) is written in parentheses.

## 2026-12-29 (l4_p4_478 s3)

- `promptEntity.md`, rule 2: a platform `string` may become an `enum` with this module's own values. No other type change.

## 2026-12-24 (l4_p4_456)

- The platform starting point of a role says which value a default is and lists the fields inside each value type (`of`) the module writes. Prompt text only.


## 2026-12-23 (l4_p4_445, key order)

- In `ontology-entity-v3.schema.json`, `type` is the first key of every branch of `field` and `derivedField`. The reserve model, in strict mode, follows the schema order and was stuck in the first branch when every branch started with `id` (lists came out as `record` with no target or hidden in `pattern`). Proof on the recorded call: 3 of 3 on the reserve model, 1 of 1 on the primary (the criterion was 2 of 2; the second call did not run because of the budget).

## 2026-12-23 (l4_p4_445 s2, the gate)

- The entity gate sends back a `record` field with no `to` (`NS5_ONTOLOGY_RECORD_WITHOUT_TO`) and a `string` or `text` whose `pattern` only enumerates fixed words (`NS5_ONTOLOGY_TEXT_IS_LIST`), at every level of the record, derived fields included. A format pattern passes. The tool schema did not change. A calculated (`derived`) record is left alone: the tool has no `to` there and nobody picks its value.

## 2026-12-23 (l4_p4_445 s3 to s6)

- A lifecycle record with no `status` and exactly one `enum` column holding its states: that column becomes `status` before the assembly check, instead of a second column written beside it. Citations follow, in `access` and `integration` too when they exist, files and `pipeline/` drafts.
- The repair of a table asked by the reread is titled `Ontology · fix (review)`, with the count.
- A link the creating journey only inspects before the act is filled by the person, as one it locates. `promptEntity.md`: the sentence of who fills a field counts the record she picks or is working on as hers.
  The paid proof of that sentence gave 2 of 3, and `clearChosenLinks` covers the rest.
- A repair shows the current table in the shape of the tool, not of the file (`ns5EntityToolDraft`).

## 2026-12-23 (l4_p4_443 s3, after the paid check)

- `promptSettings.md`: the first question is now base record or work, and work never enters the settings. The first text let seven work records in, two of them with delete.
- `see` is mandatory on every kept table: it is refused in `without`.

## 2026-12-23 (l4_p4_443 s3)

- New stage `Ontology · settings`, between the table list and the detail: one call (`promptSettings.md`, `ontology-settings.schema.json`, tool `submitNs5Settings`) says who keeps each record and with which steps (`see`, `create`, `change`, `retire`, `restore`, `delete`), which are missing and why (`without`), or why the record is left out. The `writer` is not sent; external, `ddm`, inbound and time-series records stay out.
- The code checks only the form and writes one journey `settings<Actor>` per keeper, with `group: "settings"` and `tables` (`maintenance: "CRUD"`), in `journeys/` and its index, before the detail is scheduled. A later run of the stage replaces them.
- A record the settings creates and no business journey creates becomes `writer: "crud"` on the plan (`normalizations` `writerFromSettings`).
- Plan ids `ontology30-settings`, `-settings-repair-<n>`, `-settings-transport-<n>`. A call that still fails or a form still wrong after the repairs: no settings journey, the warning on the step, the run goes on.
- The table list is made from the business journeys only, so a resume does not read the settings back into it.

## 2026-12-23 (l4_p4_442 s7a, review)

- The judge fan has its own plan id (`ontology30-judge-<n>-tables`). It had the gate's id, so the check would unlock when the gate finished, with a judge child still running.

## 2026-12-23 (l4_p4_443 s6)

- `prompt.md` items `role` and `entity` are again the ns5_47 text of `3bfa4dc5`: a person or a company is always a role; a product, a service, a place or an asset is a role only when another module needs the same record. `skills/ontologyTable.md` §4 says the same. No other line of the prompt changes.

## 2026-12-23 (l4_p4_442 s7a2)

- The table judge is a sequential step (`Ontology · judge`, then `Ontology · judge 2`) that waits for the detail or for fix 1. When it unlocks, it opens the counting fan inside itself and `Ontology · check` beside it. A parallel step would arm its children at creation and ignore that wait.

## 2026-12-23 (l4_p4_442 s7a)

- After the detail, a parallel code judge (`judge:<Entity>`) runs `validateNs5OntologyEntityV3`, writes a draft, and completes with no model. The draft is removed when that table is written again. Finalize still decides the return and puts the draft lines into the one repair request of that table.
- Own titles: `Ontology · detail {{completed}}/{{total}}`, `Ontology · judge {{completed}}/{{total}}`, `Ontology · fix 1`, `Ontology · judge 2`, `Ontology · fix 2`, `Ontology · check`. Fix 2 is not followed by a judge. Rounds 10 and 20 keep the previous titles and do not schedule a judge.
- No prompt, skill or model text changed.

## 2026-12-23 (l4_p4_442 s4)

- `prompt.md`, `promptEntity.md` and `skills/ontologyTable.md` are again the texts of `f928922b`. The heading constant of `skills/mdm.md` follows that file.

## 2026-12-23 (l4_p4_442 s2)

- A fan-out child (`prompt` = `entity:<Name>`) reads the repair request from the parent step. Before, that text stayed on the parent and the entity call was built without it. An entity with no entry in `entityFeedback` still receives none of another entity's request.

## 2026-12-23 (l4_p4_435 s1)

- An error of the ontology assembly whose `path` is under `entities.<Entity>.` goes back to that entity, with its gate lines, when every error is of an entity and a repair round is left (same path and budget as a compile error). Measured: a `status` column that came without its values stopped the run with no repair.
- No round left and the only error is `NS5_ONTOLOGY_LIFECYCLE_STATUS_COLUMN`: the code writes `status` as an indexed `enum`, one value per state of `lifecycleStates` (`statusColumnFromLifecycle`). A name the model already gave a state is kept; any other title is the state code, and the closing status of the step says those names are missing. Gate, prompts and number of rounds are unchanged.

## 2026-12-23 (l4_p4_427)

- `promptEntity`: an amount, price, quantity or discount that makes no sense below zero has `min: 0`; whole units are `integer`.
- A link over a required key column is `required: true` (`formFixed`), whatever `requiredWhen` says. The side without the key, told by `via`, carries no `required`.

## 2026-12-23 (l4_p4_422 s1)

- s1b (bench): a capability or rule whose module prefix differs only in case, `_` or `-` (`comandarestaurante.locateFree`, the table name) takes the module's spelling.
- What is only form no longer reaches the model again (`normalizePlanForm`, `normalizeEntityForm`, `chooseDisplayField`, before the gate): a module capability, rule or relationship id outside the spelling is joined as lowerCamel (`idToLowerCamel`; when the result already exists it stays for the gate); a `displayField` the entity did not create is picked by the code and written on the plan too (`displayFieldChosen`); the other form checks of the gate are written by the code and recorded as `formFixed`, `detail` starting with the gate code.

## 2026-12-23 (l4_p4_421 s1b)

- The entity normalizer writes a `record` the module fills as a `string` when its target is a platform subtype the plan declares neither as an entity nor as the subtype of a role (`recordWithoutRoleToString`). The message of `NS5_ONTOLOGY_RECORD_TARGET_UNKNOWN` lists the entities of the plan.
- `promptEntity`: who did something points at the person's `role` when the plan has one, and is the name in a `string` when it has none.

## 2026-12-23 (l4_p4_421 s1)

- `prompt` (plan): a person or a company is always a `role`; a product or a service is one when it exists outside the module; a place or an asset only when the request treats it as a register the organization shares; with neither the request nor a sibling showing another module needs the record, it is an `entity` (ns5_47).

## 2026-12-22 (l4_p4_420 s2)

- `promptEntity`: a reference the person picks or is working on is `"person"`; a value a capability gives needs it in `capabilities`; being in use is one `boolean`, and a calculated value with a list of values says which applies in every case.

## 2026-12-22 (l4_p4_420 s1)

- The entity normalizer (NS5 and the entity a New Release creates) now, with one normalization record each: adds a catalog capability (dotted id of the entity's family) that a field description cites and the entity does not declare (`capabilityFromDescription`); takes `filledBy: "module"` off a `record` field whose target the creating journey locates before the `act` (`chosenLinkFilledByPerson`); marks `status` as `filledBy: "module"` on a record with `lifecycleStates` (`statusFilledByModule`).

## 2026-12-21 (l4_p4_401)

- The entity tool schema is the flat list: `fields` at the root, each `id` a dotted path, no nested `fields` and no `fieldGroup2`/`fieldGroup3`. The file an entity writes stays the nested `record`.
- `promptEntity` asks for that list. `skills/ontologyTable.md` keeps the plan text and the entity text in `<!-- only: plan -->` / `<!-- only: entity -->` blocks; the plan prompt is the text it had before.
- A join failure is a repair with the ids, on the entity call, on the repair round and on the round `judge35` schedules. The previous draft is shown flat.

## 2026-12-18 (l4_p4_372)

- Tool schema: `field` is `anyOf` of `fieldPlain`, `fieldEnum` and `fieldGroup`; the group (`type: object` with `fields`) has no `filledBy`, and a leaf no longer takes `fields`. `promptEntity`: one sentence, a field that groups others does not say who fills it; each field inside does.
- Tool schema: every property has a short, general `description` (payload, `filledBy`, the group, the field attributes and the lifecycle), taken from the type and the readers; a test walks the whole schema, `$defs` included, and fails on a property with no description. The s2 sentence about groups leaves `promptEntity.md`: the meaning lives in the `filledBy` and `fieldGroup` descriptions (l4_p4_372 s5).
- `gateV3 checkTableRecord`: new error `NS5_ONTOLOGY_GROUP_FILLED_BY` when a field with `fields` carries `filledBy`, at every nesting level. The normalizer is unchanged (it keeps what came).

## 2026-12-18 (l4_p4_370 s1-s3)

- `filledBy` says who writes a stored value: `platform` (the platform), `module` (the module's own flow) or, legacy, `system` (read only, never produced). Absent = a person fills it.
- Tool schema: `filledBy` enum is `["module", "person"]`; `fromPlatform` stores `platform` for every field the platform marks. Readers: any mark means a person does not fill it; only `module` counts as written by the module.

## 2026-12-08 (l4_p4_341 s1)

- `promptEntity`: removed the sentence that a record a person maintains "usually has eight or more" capabilities. The capabilities rule keeps "aim for everything the journeys and the request really need", so capabilities are declared for use, not for a count. No gate, type or tool schema changes.

## 2026-12-03 (l4_p4_268 s1)

- The `id` and `version` of a role follow the platform record (`derived` or `filledBy`) instead of a hand-forced `derived: true`; the `id` and `version` of a table are unchanged.
- A role copies `filledBy` from the platform field (`fromPlatform`), so the module cannot take it off; `NS5_ONTOLOGY_PLATFORM_FIELD_LOOSENED` reads `isEngineOwned` on both sides (same message); `promptEntity` names `derived`/`filledBy`/`indexed`, and the starting point shows `filledBy` next to `derived`.

## 2026-12-03 (l4_p4_265 s3)

- A failure records `codes` in `steps.ontology30` next to `error` when a check caused it: the plan gate, the entity gates that still reject at the end of the repair (e.g. `NS5_ONTOLOGY_DECIDE_NEEDS_BRANCH` in round 10, the message "entities remain invalid after repair" is unchanged) and the assembly gate. A missing draft, the compile and other failures record no `codes`.

## 2026-12-03 (l4_p4_265 s2b)

- `checkDecideBranching` (`gateV3.ts`) is exported for judge35; its parameters are narrowed to what it reads (`entityId`, `lifecycleStates`, `transitions`, `context.journeys`), no change in the check.

## 2026-12-03 (l4_p4_265 s2a)

- `finalizeOntology`: on the last round of its own budget, an entity whose only error is `NS5_ONTOLOGY_DECIDE_NEEDS_BRANCH` is concluded as it is, and `steps.ontology30.openIssues` (`{ code, entityId, message }`) records it for judge35; any other error, or a round judge35 schedules, fails as before.

## 2026-12-03 (l4_p4_265 s0)

- `prompt`: the id sentence is the one of `promptEntity`; the `value` of an enum item in `ontology-entity-v3.schema.json` gains `minLength: 1`, so `normalizeValues` cannot empty the list with blank items.

## 2026-12-03 (l4_p4_264 s1)

- `ns5EntityToolSchemaFor` takes `filledBy` off both field variants; a `derived[]` enum keeps its `values` in the record; `Ns5OntologyFieldsV3` types an enum with at least one value.

## 2026-12-03 (l4_p4_262 s2a)

- Gate: `NS5_ONTOLOGY_TIMESERIES_UNIQUE_KEY`, `NS5_ONTOLOGY_DISPLAY_DERIVED`, `NS5_ONTOLOGY_DISPLAY_ON_ID`, `NS5_ONTOLOGY_DISPLAY_NOT_STORED`, `NS5_ONTOLOGY_SECRET_FIELD`, `NS5_ONTOLOGY_DISPLAY_AND_SECRET` and `NS5_ONTOLOGY_NAMESPACE_IMITATES_SERVICE` (with its word list) removed, with the tests that exercised them; `NS5_ONTOLOGY_RETENTION_ON_DERIVED` stays (it is the only check that refuses `retentionDays` on a `ddm` table stored as `timeSeries`). `promptEntity.md`: the id sentence is back to "Ids and closed-domain codes are best in English ... or the platform's own codes, whatever the user language".

## 2026-12-03 (l4_p4_263 s2)

- `promptEntity.md`: the l4_p4_253 sentence (moment of an event, rule that names the operation) is replaced by the plain definition of `derived` (calculated on read, never stored) and of `filledBy` (who fills the field). `checkSecretFields`: the `derived` branch now says "is calculated when the row is read, not stored"; `id` and `version` keep "is written by the engine". Text only, no new check.

## 2026-12-03 (l4_p4_263 s1)

- `submitNs5Entity`: every column of a `tdm` table says `filledBy: "system" | "person"` (required, no neutral); a role, an external record and a `ddm` table do not get the key (`ns5EntityToolSchemaFor`). `normalizeField` stores only `filledBy: "system"` and drops `"person"`. No prompt sentence changed.

## 2026-12-03 (l4_p4_261 s3c)

- `prompt`, `promptEntity`: `retentionDays`, `timeField`, `display`/`secret` and the `external` kind reduced to their definition (no use rule, no example). No gate changed.

## 2026-12-03 (l4_p4_261 s3)

- `prompt`, `promptEntity`: "every id stays in English" became the suggestion "Ids are best in English (lowerCamel; UpperCamel for entities), whatever the user language"; no gate requires it. `prompt`: removed the sentence that a panel, dashboard, summary or report of totals is one `ddm` entity. Gate message `NS5_ONTOLOGY_LIFECYCLE_STATE` no longer says "English" (the lowerCamel check is unchanged).

## 2026-12-03 (l4_p4_261 s2)

- `promptEntity`, `prompt`: removed the single-domain examples (when a message was written, token of a bot, key of an API, the instalment/student/table derived-field examples and their quoted descriptions, table/room/parking space); the rules stay. `gateV3`: the `NS5_ONTOLOGY_DECIDE_NEEDS_BRANCH` message no longer carries the approve/reject example.

## 2026-11-27 (l4_p4_187 s2, second sentence)

- `promptEntity`: the secret paragraph adds that the mask belongs to the screen and is not a rule: no rule or derived field saying the key is never shown again (decision 64; measured on the bench, the model had written `accessKeyNeverShown` and `hasAccessKey`).

## 2026-11-27 (l4_p4_187 s2)

- `promptEntity`: a paragraph in the table section says when a field is `secret: true` (the module keeps a password, an access key or a token as data of a record) and when it is not (a count that only contains the word, a value anybody may see, a secret shared with an outside system, which stays a setting). Reader of the key: the gate `checkSecretFields` and, later, the screen and the connection declaration.

## 2026-11-20 (l4_p4_131 s2)

- `ns5ResolveEntityWriter` prefers the best N:1 parent (`journey`/`affects` over `crud`) and, when `outside` is passed, a process/inbound/serve writer over a parent. Ontology30 still calls it without `outside`.

## 2026-11-20 (l4_p4_129 s1)

- Who writes an entity (`ns5ResolveEntityWriter`, its types, and the v3 view adapter) lives in `solution/entityWriter.ts`. `contracts.ts` still records derived writers. An `external` parent still resolves `parent`.

## 2026-11-20 (l4_p4_127 s2)

- An `external` `connectionId` may also be the name (lowerCamel, new) of a system this module declares in integration. The ontology gate checks the form (`lowerCamel`, not empty). Integration checks the origin.

## 2026-11-20 (l4_p4_127 s1)

- An `external` `connectionId` is a connection of the platform catalog or a system a sibling module declares. The plan prompt lists the sibling `call` operations under Connection catalog. The gate reads those systems (`NS5_ONTOLOGY_CONNECTION_UNKNOWN`, `NS5_ONTOLOGY_EXTERNAL_CONNECTION`).

## 2026-11-19 (l4_p4_126)

- `prompt and promptEntity`: the same sentence in every step that writes a journey, an entity, a field, a rule, a permission or a process: what an administrator gives to connect the module to a system outside the app is none of them; the platform keeps it and has the screen. Intent only, no gate. `integration70` declares it in `externalSystems.settings`; `module10` and `judge35` write none of those and do not carry it.


## 2026-11-19 (l4_p4_125)

- `prompt.md`: what an administrator gives to connect the module to a system outside the app (where it is, the key that gives access, a secret agreed with it) is not an entity, a field or a role of the module; the platform keeps it and has the screen. Intent only, no gate.

## 2026-10-22 (l4_p4_56 B2)

- `NS5_ONTOLOGY_PLATFORM_FIELD_UNKNOWN` also below the first level of a platform branch: a sub-field of an inline platform object or of `of: <ValueType>` must exist in the platform (existence only; tightening below the first level is not checked). Measured on the 25 recorded roles: two refusals, the Onboarding `privacyConsent.acceptedAt`/`method` (PrivacyConsent has `consentedAt`/`channel`).

## 2026-10-22 (l4_p4_60)

- l4_p4_60: `NS5_ONTOLOGY_FK_FIELD_UNRESOLVED`. The plan gate refuses an fk `field` on a role that is not a platform path (identification column, or the full `details.*` path walking `of:` value types; `general` and the module namespace are open); the entity gate refuses an fk `field` on a table that the table does not declare. Measured on the 52 fk rows of the 14 recorded modules: one refusal, the Onboarding `OrganizationMember.consentVersion` (hint `details.person.privacyConsent.consentVersion`). The plan prompt says how a role names its fk field.

## 2026-10-16 (l4_p4_47)

- l4_p4_47: the plan prompt no longer tells `displayField` to be a table column; a bare id is frozen and the entity pass decides column or `details`.

## 2026-10-02 (p4_21)

- p4_21: `gate.ts`, `contracts.ts`, `gateV3.ts`, `contractsV3.ts` moved to `solution/gates/ontology30/` (pure normalize/validate, used outside the agent; `mls-base/skills/agentCodeIsPrivate.md`). The LLM tool (buildNs5Ontology{Plan,Entity,Bindings}Tool, buildNs5Ontology{Plan,Entity}V3Tool) stayed in the agent: it moved, body unchanged, to `agentNs5Ontology.ts`. Dated reexport left at the old path of `gate.ts`, `gateV3.ts`, `contractsV3.ts` for consumers of another owner (newRelease, agentReviewSolution); delete it when they switch.

## 2026-09-29 (p4_20)

- The Studio compiler is the last gate: every `ontology/<Entity>.defs.ts`, `ontology/index.defs.ts` and, after a lift, `module.defs.ts` are compiled after writing; errors go to the repair (same budget), never approved; `steps.ontology30.compile` records the result for finalize80. An entity file's diagnostic goes to that entity's targeted repair; an error outside the entity files fails the step.

## 2026-09-20 (ns5_65)

- `promptEntity.md`: a lifecycle is for what somebody moves AND the system reacts to (a rule, a
  process, another entity's derived value) or that has a duration people ask about; a switch with
  no such consequence is a field, not a state. Replaces "A lifecycle is only for what somebody
  moves." Nested entity repair from judge35 reuses `parallelEntityStep` and does not emit a second
  `ontology30-done`.

## 2026-09-18 (ns5_52b)

- The entity draft is `ontology30-entity-<EntityId>-draft.json`. Under the old name an entity called
  `Plan` overwrote `ontology30-plan-draft.json` on a case-insensitive file system (APFS) and the step
  failed with "ontology30 plan draft is missing". Recorded modules keep their old files; a rerun
  writes the new name.

## 2026-09-17 (ns5_49)

- Reads `workflows.defs.ts` in all three passes (plan, entity, finalize). `collectNs5CitedProcessStages`
  (`contracts.ts`) returns `{ entityId, effect, transitionId, processId, taskId }` for every
  `mechanical`/`llm` stage.
- `normalizeNs5OntologyEntityV3` decides who owns a transition: a journey `act` adds its actor
  (`transitionByAdded`, the v2 `addCitedTransitionActors` ported); a transition cited ONLY by a stage
  has `by` emptied (`transitionOwnedByProcess`); a transition nobody cites is left alone.
- The plan gate's `NS5_ONTOLOGY_JOURNEY_ENTITY` now also fires for an entity only a process stage
  names, and the message says which stage.
- `liftNs5AggregateOnlyEntitiesV3` counts a process stage as a writer: an entity only a stage writes
  is no longer read as a panel and lifted into `module.details`.
- Entity prompt: `## Process stages that touch this entity`, and `## Cited transitions...` tags a
  process-owned one `by: (process)`. `promptEntity.md` says the same in prose.

## 2026-09-18 (ns5_47, close — `ddm` sentence)

- `prompt.md` `ddm` bullet: the brake ("declare one only when…") became an affirmative — a panel, a
  dashboard, a summary or a report of totals **the request names** IS one `ddm` entity, one field per
  number. No new rule, no gate, no schema. Decision of Wagner, 18/09; measured cause: the same plan
  code produced a `ddm` panel in 2 of 4 live runs of `mensalidadesAcademia` — the brake was read half
  the time.

## 2026-09-17, night (ns5_47, rescope — `from` removed)

- **`from` is gone from `derived[]`** (`Ns5OntologyFieldV3`, the entity schema, `normalizeDerivedItems`,
  `foldDerived`): it had no reader that works without an LLM — the only ones were the gate that existed
  to validate it and a line on the screen — and every failure of the two live runs was the gate asking
  one entity for the address of another entity's field, which the entity prompt never sees. The
  condition, and what it reads, now live in `description`, in prose, in the user language. Decision of
  Wagner, 17/09 night.
- **`NS5_ONTOLOGY_DERIVED_FROM_UNRESOLVED` is gone** from `validateNs5OntologyAssemblyV3`, with
  `derivedFieldsWithFrom`, `resolvesDerivedFrom`, `explainDerivedFrom` and `suggestDerivedFrom`.
  `ns5ResolvableFieldIdsV3` stays: the per-entity gate reads it. The message of
  `NS5_ONTOLOGY_TRANSITION_ACTOR_UNKNOWN` for `time` is untouched.
- **The screen** lists a derived field by `derived === true` alone and shows the condition; the
  `ontology.v3.derivedFrom` key ("Reads") is gone from both bundles.

## 2026-09-17 (ns5_47, round 2 — the prova viva measured the address, not the grammar)

- **`promptEntity.md`**: the two examples of `from` after a link were invalid for the gate (they dropped
  the `details.` prefix and named a leaf — `valor` — that no entity declares), and the model copied the
  shape. They now show the path exactly as `record.fields` spells it, name the role's module branch, and
  say plainly that the entity on the other side of a link is NOT shown in this prompt: cross a link only
  for a path you can name for certain, never for an invented field name.
- **`NS5_ONTOLOGY_DERIVED_FROM_UNRESOLVED`**: `explainDerivedFrom` walks the same hops as
  `resolvesDerivedFrom` (explanation only — the resolver is unchanged) and names the entity where the
  walk stopped plus ITS paths. Before, a failure after a link listed only the origin entity's paths,
  which is precisely what was not missing. `suggestDerivedFrom` lists up to 12 paths (was 6) with `…`.

## 2026-09-17 (ns5_47)

- **v3.1**: `NS5_ONTOLOGY_SCHEMA_VERSION_V31 = '2026-09-17-ns5-ontology-v3.1'`. Every reader asks
  `isNs5OntologyV3Version` and accepts v3 as well; only the generator emits v3.1, so the artifacts
  already recorded stay readable and the hand-written `agendaClinica-v3` fixture is untouched.
- **`derived[]`**: the entity declares what nobody writes — `{ id, type, title, description, ruleRefs }`,
  computed on read. `normalizeDerived` folds each item into `details` (table) or into the module
  namespace (role) as a field with `derived: true`; a `ddm` entity ignores it and records
  `derivedOnDdmIgnored`, because every field of a summary is derived already.
- **`time` is gone** from `reachedBy` (enum `actor|command`) and from `by`. `by` is a list of actor ids,
  empty when a process owns the move: a single `system`, scalar or in a list, collapses to `[]` and is
  recorded as `systemByCollapsed`. A `time` in `by` is kept as written so
  `NS5_ONTOLOGY_TRANSITION_ACTOR_UNKNOWN` can say, in one message, that the condition belongs in
  `derived[]`.
- **A rule a derived field cites** joins `rules`, so `collectNs5CitedRulesV3` hands it to `rules40`
  (`derivedRuleRefsLifted`).
- **Papel x tabela**: `prompt.md` says a `role` is a register the organization shares between modules;
  the object this module operates and whose state it moves — a table, a room, a parking space — is an
  `entity` of family `tdm`, with its availability as a derived field.
- `finalize80` states `level1SchemaVersion = mdm.schemaVersion` on every registry write, instead of
  keeping whatever constant the run that created the registry used.
- The screen shows the derived fields with their condition and their sources
  (`ontologyV3DerivedFields`, `newRelease/widgets/ontology.ts`).

## 2026-09-17 (ns5_46)

- A table now starts from a CATALOG, like a role already did. `mls-102034/l4/ontology/tdm.defs.ts`
  (transactional) and `ddm.defs.ts` (derived) carry the record, the lines a table of that family is
  written by, and the capabilities it may offer — each with the status of the platform measured, and the
  file and line where it was measured. `startingPointFor` no longer returns `undefined` for a table
  (`agentNs5Ontology.ts:316` said so in one line); `formatNs5FamilyStartingPoint` projects the catalog in
  the same compact form the platform record already had, and drops `evidence`, which is for whoever
  reviews the catalog and not for the prompt.
- The plan declares `family` (`mdm` | `tdm` | `ddm`) and `storageKind` (`platform` | `relational` |
  `timeSeries`) — a decision of the whole, not of one entity. Both are required enums with a neutral
  value, never an optional flag (ns5_28). Where a draft has none, `ns5FamilyOfV3` derives the family from
  the kind, so the thirteen recorded modules and the hand-written v3 form do not change verdict.
- The gate checks the capabilities against the catalog of the ENTITY'S FAMILY, closing the hole where
  `<module>.anything` on a table was never checked and a platform id was only ever looked up in
  `mdm.capabilities`. An unknown id now carries the nearest id of that catalog, by the words both carry:
  `next.sequenceNumber` answers `Did you mean 'sequence.next'?`, which is the repair the `ordenServicio`
  run never got.
- New checks: `NS5_ONTOLOGY_FAMILY_INCOHERENT` (a role that is not `mdm`, a table that is),
  `NS5_ONTOLOGY_DDM_HAS_WRITER`, `NS5_ONTOLOGY_DDM_HAS_STATE`, `NS5_ONTOLOGY_DDM_UNIQUE_KEY`. On a `ddm`
  table `normalizeTableRecord` marks every field `derived` instead of asking for it and refusing it.
- Proof: `mls-102034/l1/mdm/defs/dataFamilyOntology.test.ts` (the catalogs, and what puts them inside the
  `tsc` program) and six probes in `agentNs5OntologyV3.test.ts`.

## 2026-09-16 (ns5_42)

- The step GENERATES v3. `contractsV3.ts` (plan, entity, index, platform projections, aggregate lift),
  `gateV3.ts` (plan / entity / assembly), `schemas/ontology-plan-v3.schema.json`,
  `schemas/ontology-entity-v3.schema.json`. `prompt.md` and `promptEntity.md` rewritten;
  `promptRelationships.md` deleted with the bindings pass.
- `skills/ontologyTable.md` is injected next to `skills/mdm.md` in both passes, and both were brought
  onto the v3 grammar (`origin`/`layer` are gone; `indexed`, `derived`, `owner` are what exists).
- New checks: `NS5_ONTOLOGY_COLUMN_WITHOUT_INDEX`, `NS5_ONTOLOGY_COLUMN_IS_OBJECT`,
  `NS5_ONTOLOGY_UNIQUE_KEY_NOT_COLUMN`, `NS5_ONTOLOGY_RECORD_TARGET_UNKNOWN`,
  `NS5_ONTOLOGY_PLATFORM_FIELD_UNKNOWN`, `NS5_ONTOLOGY_PLATFORM_FIELD_LOOSENED`,
  `NS5_ONTOLOGY_NAMESPACE_CONFLICT`, `NS5_ONTOLOGY_NAMESPACE_IMITATES_SERVICE`,
  `NS5_ONTOLOGY_NAMESPACE_WITHOUT_TRACE` (warning), `NS5_ONTOLOGY_NAMESPACE_EMPTY_TEXT` (warning),
  `NS5_ONTOLOGY_CATALOG_*`, `NS5_ONTOLOGY_COMPOSITION_*`, `NS5_ONTOLOGY_CARDINALITY_INCOHERENT`.
  None of them can fire on a v2 artifact: `validateNs5OntologyEntityV3` returns green on any
  `schemaVersion` that is not v3, and the eleven recorded modules are measured in the v3 test.
- `pipeline.json` `ontology30` gains `citedRules[]` and `citedCapabilities[]` next to `normalizations[]`.
- `version` is a column with no index on purpose (the engine's counter); the index rule skips it.
- A module dropping `required` on a platform field is NOT an error: the platform marks a field
  required when the engine always writes the key, which is not the same as forcing a person to fill
  it, and the hand-written gabarito omits it on four `base` fields. normalize restores the platform
  flag, so generated output never diverges.

## 2026-09-12

- Writer resolution `ns5ResolveEntityWriter`: child of a written parent (`parent`) and MDM attached by a create act (`attach`) count as writers; recorded as `writerDerived`. WITHOUT_WRITER only when `kind === 'none'`. Panel requires no field besides `idField`.
- `collectNs5LifecycleSignal.requiresTransitions` is an `act` with `effect: 'transition'`
  (not a count of `act`s). `create`/`update` do not demand lifecycle. Frota relote2
  `OrdemManutencao` (2 create + 1 update) is the fixture.
- Lifted panel replaces the same keys on `plan.moduleDetails`; plan-only keys stay
  (`replacePlanModuleDetails`). `normalizations[]` and `liftedFields` are stored on
  `pipeline.json` `ontology30`.


- Plan prompt injects internal actors whose journeys name a personal scope
  (`próprio|própria|minhas|seus|sua equipe|atribuído`) as data
  ("Actors whose scope is personal"); the model decides the Person role.
- `writer: 'journey' | 'crud' | 'inbound'` replaces `maintenance?: 'crud'` (required in the tool
  schema; omitted on the artifact means journey). `inbound` is a writer without an `act`.
  Siblings from the registry are injected as data; same `entityId`+`mdmSubtype` or core/event
  `entityId` as a sibling warns `NS5_ONTOLOGY_SIBLING_ENTITY`.
- Journey `transitionRef` citations (`effect: 'transition'`) are required on the entity
  (`NS5_ONTOLOGY_TRANSITION_REF_MISSING`); normalize adds a missing actor to `by`
  (`addTransitionBy`). Source-SCC helpers live on contracts
  (`ns5SourceSccStates` / `ns5ReachableStates`) for I2.
- Normalize drops `unique` on `idField` and `uniqueKeys` that contain it (`dropUniqueIdField` /
  `dropUniqueKeyIdField`); `NS5_ONTOLOGY_UNIQUE_ID_FIELD` is gone. Lifecycle reachability uses
  source SCCs so a cycle back to the birth state passes; an isolated state still fails. Lift covers
  any non-mdm aggregate-only kind (valueObject/event too), discards extra fields into
  `liftedFields`, and strips valueObject `maintenance`/`mutability`. Fixtures: live `Pagamento`,
  `Matricula`, `IndicadorAcademia`.

## 2026-09-11

- Normalize drops `maintenance: 'crud'` when an `act` writes the entity (`entity`
  or `affects`) or it has lifecycle; recorded on `normalizations[]`. Writer is
  `act.entity ∪ act.affects` (`NS5_ONTOLOGY_ENTITY_WITHOUT_WRITER`).
  `NS5_ONTOLOGY_CRUD_WITH_ACT` / `NS5_ONTOLOGY_CRUD_WITH_LIFECYCLE` gone. Live
  `mensalidadesAcademia` plan-draft (crud on every entity) is the strip fixture.
- `maintenance?: 'crud'` on the plan and the entity artifact. Gate:
  `NS5_ONTOLOGY_ENTITY_WITHOUT_WRITER` (written fields, not written by an `act`
  as `entity` or `affects`, not crud). Plan prompt: one sentence.
- Schema `2026-09-11-ns5-ontology-v2`: `unique` / `uniqueKeys`, typed `details`
  (`{ type, description }`), required relationship `description`, `enum[{ value, title }]`,
  intrinsic `constraints` (`min`/`max`/`maxLength`/`precision`). String `details` and
  `enum: string[]` are no longer accepted. Gate: uniqueKeys fields exist, never
  `idField`; constraints match the field type; `lifecycleStates[].state` ⊆
  `status.enum.value`.
- Actors come from `readNs5Actors` (pipeline), not `module.defs.ts`.
- Level-1 catalog (and the platform catalog) is read from 102034. Plan and entity
  prompts receive subtypes plus services/role rules derived from `platform.defs.ts`.
  `NS5_ONTOLOGY_PLATFORM_SERVICE_CANDIDATE` warns when a supporting/event entity
  whose content fields are ⊆ {url, fileName, mimeType, text} links oneToOne/oneToMany
  to an mdm entity; persist records `systemDecision` keepEntity | usePlatformService.
- Persist `liftedAggregateEntities` on the ontology30 `pipeline.json` step (and the
  draft), same class as `uncitedEntities` / `removedOrphans`. finalize80 I1 reads it.
- After entity fan-out, `liftNs5AggregateOnlyEntities` moves a core/supporting
  entity that only stores aggregates into `plan.moduleDetails` and drops it from
  the plan (no `.defs.ts`). Same predicate as `NS5_ONTOLOGY_AGGREGATE_ONLY_ENTITY`
  (the gate stays as the net when the entity has a relationship). Two lifted
  entities sharing a details key fail `NS5_ONTOLOGY_AGGREGATE_DETAIL_COLLISION`.
  Prompt plus two repair rounds left `PainelGerencial` in place; the entity pass
  cannot uncreate a plan entity. Fixtures: live `PainelGerencial`, `PainelMensalidades`.
- Plan may emit `moduleDetails` (name → description). Persist copies them onto
  `module.defs.ts` as `details`. A `core`/`supporting` entity whose only job is
  aggregates (details not empty, no journey `act` on it or in `affects`) fails
  `NS5_ONTOLOGY_AGGREGATE_ONLY_ENTITY`. Fixture: `PainelMensalidades`.
- Transitions may list `ruleRefs` (form: unique lowerCamel). Existence is finalize80 I4
  because rules40 runs after this step.
- MDM skill prepended to plan, entity and bindings system prompts.
- Persisted `oneToOne` / `oneToMany` / `manyToOne` (`fieldReference` / `fieldCollection`)
  must store a real foreign key on the owner: not `id → id`. `fieldReference` owner is
  the many side (`uuid` field); `fieldCollection` owner field is `json`. The other
  endpoint binds exactly `[idField]`. MDM owner with `fields: []` fails
  `NS5_ONTOLOGY_RELATIONSHIP_MDM_OWNER_WITHOUT_NAMESPACE`. Live `serviceOrderPhotos`
  (`id → id`, owner FotoOrdenServicio mdm empty namespace) is the failing fixture.
- After writing `ontology/index.defs.ts`, remove every `ontology/*.defs.ts` whose id is not
  in the index. Draft records `removedOrphans[]` (ns5_11).
- Normalize drops `mutability: appendOnly` when `collectNs5LifecycleSignal` is on
  (second `act` or a `decide`). Prompt plus two repair rounds did not drop the label.
  The plan gate (`NS5_ONTOLOGY_LIFECYCLE_REQUIRED`) stays as the skip-normalize net.
- Plan prompt (`prompt.md` Persistence) states the structural rule: omit `mutability`
  when journeys show a second `act` or a `decide` on the entity. Gate feedback alone
  did not drop `appendOnly` on the plan after two repair rounds.
- `collectNs5LifecycleSignal` / `ns5LifecycleHasBranchingOrigin` are the I2 structural
  predicate (second `act` or a `decide` on the same entity). The entity/bindings gate now
  requires lifecycle when that signal is on (`NS5_ONTOLOGY_LIFECYCLE_REQUIRED`,
  `NS5_ONTOLOGY_LIFECYCLE_BRANCHING_REQUIRED`). The plan rejects `appendOnly` for those
  entities so the frozen mutability cannot block entity repair. A single `act` may stay
  `appendOnly`. finalize80.checkI2 imports the same functions.

## 2026-09-10

- Isolated entity validation skips journey citation (`requireJourneyCitation: false`). The
  fan-out filters the plan to one entity, so `NS5_ONTOLOGY_JOURNEY_ENTITY` always failed when
  journeys cited more than one. Plan and bindings still require the full set.
- Normalize drops `mdmSubtype` unless `kind === 'mdm'` and `mutability: appendOnly` unless
  `kind !== 'mdm'` (prompt did not stop the model filling both on every entity). Schema `if/then`
  not used (`x-tool-strict` would leave the repair path). Gate still requires `mdmSubtype` on a
  real mdm entity. Fixture: live `comandaRestaurante5` plan draft.
- First ontology step of agentNewSolution5: entities, mdm as a role on level 1, `details`,
  lifecycle with allowed transitions, relationship bindings. Tools `submitNs5OntologyPlan`,
  `submitNs5Entity`, `submitNs5RelationshipBindings`. Gate keeps E4 idField/mdm/displayField and
  n15 relationship rules; drops projection/derivation/general/sourceRefs. Repair <= 2. Persist
  `ontology/<Entity>.defs.ts` and `ontology/index.defs.ts`. A run then stops at
  `awaitingStep: rules40`.

## 2026-11-25 (l4_p4_151)

- `prompt`: removed the sentence that forbade the access key of an outside system as data of the module; where the key lives is the module prompt's choice (owner, 2026-11-25).

## 2026-11-25 (l4_p4_152)

- `prompt`: one sentence after `storageKind`: `retentionDays` only when the request says the rows of a table are kept for a number of days and then erased; leave it out otherwise. Plan property `retentionDays` (integer, optional like `initialData`), `storage.retentionDays` in the artifact, `retentionDays` is valid only on a `timeSeries` table (runtime rt316). Gate codes `NS5_ONTOLOGY_RETENTION_NOT_TIMESERIES`, `NS5_ONTOLOGY_RETENTION_ON_ROLE`, `NS5_ONTOLOGY_RETENTION_RANGE`, `NS5_ONTOLOGY_EXTERNAL_RETENTION`.

## 2026-11-25 (l4_p4_154)

- `promptEntity`: one line where the unique key is asked for: a `timeSeries` table has no unique key and no unique field. Gate code `NS5_ONTOLOGY_TIMESERIES_UNIQUE_KEY` (entity gate, one error at the first place the key appears); Timescale refuses a unique index without the time column (How, l1_d1_294).

## 2026-11-25 (l4_p4_157)

- A `timeSeries` table of family `tdm` keeps `writer` in the artifact even when it is `journey` (the L1 generator reads "series with a writer" as "series someone writes"; a recalculated one has none). `relational` tables keep omitting `journey`. Gate code `NS5_ONTOLOGY_RETENTION_ON_DERIVED`: `retentionDays` on a `ddm` table.

## 2026-11-25 (l4_p4_158)

- `timeField` (entity step, `storage.timeField`): on a `timeSeries` table, one of its own required timestamp fields, the time of the fact. `uniqueKeys` on a series are accepted only with `timeField` and every key includes it; a unique field stays refused. Replaces the l4_p4_154 sentence and rule. Gate codes `NS5_ONTOLOGY_TIMEFIELD_NOT_TIMESERIES`, `NS5_ONTOLOGY_TIMEFIELD_INVALID`; `NS5_ONTOLOGY_TIMESERIES_UNIQUE_KEY` now means a key without the time.
