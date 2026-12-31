# agentNewSolution5

## 2026-12-31 (l4_p4_510 s1)

- `schemas/workflows.schema.json`: `wake.every` no longer sends the lookahead `pattern`. The workflows gate still checks the ISO 8601 duration.

## 2026-12-29 (l4_p4_481 s2)

- `schemas/ontology-plan-v3.schema.json`: `ContactChannel` is no longer a subtype a plan may declare.
- `skills/mdm.md` and `skills/ontologyTable.md`: a phone, WhatsApp or e-mail is an item of `details.base.contacts`.

## 2026-12-29 (l4_p4_481 s1)

- `schemas/ontology-entity-v3.schema.json`: the reusable value type `ContactSummary` is `Contact` on the three `of` lists.
- `## Types shared by the project` also lists `contact`.

## 2026-12-29 (l4_p4_480 s2)

- `schemas/ontology-entity-v3.schema.json`: a choice code may contain `_` after the first letter (`NATIONAL_ID`).
- `skills/mdm.md`, "Only tighten": `docType` becomes an enum of the codes in `## Types shared by the project`; a missing type is added in capitals.

## 2026-12-29 (l4_p4_478 s5)

- `schemas/rules.schema.json`: each rule requires `replaces`, a list of ids, which may be empty.
- `skills/mdm.md`, "Only tighten": the one exception (a platform `string` may become an `enum` with this module's own values) is written in parentheses.

## 2026-12-29 (l4_p4_478 s4)

- `schemas/ontology-entity-v3.schema.json`, `fieldPlain`: optional integer `precision`. Decimal places a number or money value keeps. `skills/ontologyTable.md` already names it.

## 2026-12-29 (l4_p4_478 s3)

- `skills/mdm.md`, "Only tighten": a platform `string` may become an `enum` with this module's own values. No other type change.

## 2026-12-26 (l4_p4_473 s1)

- `skills/mdm.md`: the session person carries the id of her MDM record, her login e-mail and her name, which may be missing. A field that keeps who did something keeps that id (a `role` when the plan has one, a `string` when it has none), never a copy of the name or the e-mail. The reader sees the name or the login e-mail from that id. No capability is declared; `read.mdmRecord` reads only the record a `record` field points at.

## 2026-12-23 (l4_p4_445 s3 to s6)

- `ontology30`: the one `enum` column that holds the lifecycle states becomes `status`; a link to a record the creating journey inspects is filled by the person; a table repair shows the current table in the shape of the tool; the reread's table repair is titled `Ontology · fix (review)`. Details in `steps/ontology30/CHANGELOG.md`.

## 2026-12-23 (l4_p4_443, journeys repair)

- A journeys repair that runs after `ontology30` (`judge35` or `review72`) no longer destroys the settings journeys: `journeys20` leaves the journeys with `group` out of the call and keeps their files and index lines. A `review72` finding that asks to change one of them goes to no step and is a warning of `finalize80`; its table part goes to its owner as usual.

## 2026-12-23 (l4_p4_443 s4)

- `onboarding75` writes only `aboutModule` (`group: "about"`, `explain` steps only). `gettingStarted<EntityId>`, `gettingStartedPeople` and the create-or-explain choice made by code are gone: what is registered beforehand belongs to the settings journeys of `ontology30`. Outside settings are `explain` steps at the end of `about`, only when the integration has any. `about.people` also says who gives the access and how it is removed. The actor of `about` is the first internal one.

## 2026-12-23 (l4_p4_443 s3)

- `ontology30` has a new stage, `Ontology · settings`, between the table list and the detail: one `reasoning` call says who keeps each record, with which steps, what is left out and why. The code checks the form and writes one journey `settings<Actor>` (`group: "settings"`, `tables` marked `CRUD`) before the detail. A record the settings creates and no business journey creates becomes `writer: "crud"`. If the call fails, the run goes on without settings, with a warning.

## 2026-12-23 (l4_p4_443 s2)

- A journey `act` may declare `effect: delete`. An unknown effect is refused by name. `group` is `settings` or `about` when the code sets it; absent is a business journey. `group: settings` carries `tables` (`entity`, `maintenance: CRUD`, optional `without`). The business journey schema stays `create | update | transition`. A process task and an integration arrival do not gain `delete`. `finalize80` accepts the effect and requires the `delete` capability on the table. The plan asks for that capability; conference 5 still covers the act. The New Release effect list includes Delete. `docs/flow.json` gains no step.

## 2026-12-23 (l4_p4_443 s6)

- One rule for what is a record of the organization, the passages of `3bfa4dc5` (ns5_47): `ontology30/prompt.md` items `role` and `entity`; the opening of `skills/mdm.md` and "of these for a record kept in the MDM"; `skills/ontologyTable.md` §4, "A person, a company…". The `inactivate` sentence and the MDM title stay as in `f928922b`. The other four of the seven texts do not change.

## 2026-12-23 (l4_p4_442 s7a2)

- `ontology30` waits for the detail (and for fix 1) on a sequential step before it opens the per-table judge. The counting fan is created inside that step; the check is created beside it.

## 2026-12-23 (l4_p4_442 s7a)

- `ontology30` runs a per-table code judge between the detail and the check, then fix 1, judge 2 and fix 2. The task title of `judge35` is `Journeys · check`; the plan id stays `judge35`.

## 2026-12-23 (l4_p4_442 s4b)

- `review72` prompt: a gap no longer counts registering, correcting or taking out of use a record that a person keeps. The same sentence now says a record an event, another module or the daily work creates, or that only keeps history, does not need the last one.

## 2026-12-23 (l4_p4_442 s4)

- Seven texts are again the ones of `f928922b`, whole: `skills/mdm.md`, `skills/ontologyTable.md`, `ontology30/prompt.md`, `ontology30/promptEntity.md`, `journeys20/prompt.md`, `access60/prompt.md`, `rules40/prompt.md`. `NS5_MDM_SKILL_HEADING` is the heading of that `mdm.md`. `integration70`, `onboarding75` and the `module10` title stay. The reread sentence in `review72` is not part of this step.

## 2026-12-23 (l4_p4_442 s2)

- `ontology30`: the entity child reads its repair request from the parent step. The child's own prompt stays `entity:<Name>`.

## 2026-12-23 (l4_p4_442 s1)

- `judge35` no longer treats a boolean or two-value enum cited by a rule, a process or another record as a candidate, and no longer schedules an ontology repair for it. The ontology repair of an open decide stays. No new sentence in the judge prompt.

## 2026-12-23 (l4_p4_439 s1/s2, pastas)

- Where the program has `localStor.removeDir`, `/rebuild all` removes the module folders of l1, l2 and l4 (also when there is no file to delete) and stops with the paths if a file holds one; a run that passes removes `pipeline/` itself, and a file that holds it is only named. Without the function nothing changes and the `module10` message says the folders were not checked.

## 2026-12-23 (l4_p4_439 s3)

- `module.defs.ts` keeps the research of `operation15` in `research` (`description`, `notRequested`, `sources`), whole, so it no longer lives only in `pipeline/`. `operation15` compiles the file and is in `NS5_DEFS_WRITING_STEPS`; a skipped step writes no field. No LLM request changes.

## 2026-12-23 (l4_p4_439 s2)

- A run that passes deletes `l4/<mod>/pipeline/`; a run that fails keeps it.

## 2026-12-23 (l4_p4_439 s1)

- `/rebuild all` checks what it deleted: `removeModule` lists the module again and stops, with the paths, if a file is left, before anything is written. The `module10` message says, per level, how many files there were and how many are left.

## 2026-12-23 (l4_p4_433 s2)

- review72 prompt, `kind: gap`: when the change gives a person an act that the entity has no field, state or capability for, the entity is in `changeIn` too. A repair had written "deactivate" in a journey only, on an entity with nowhere to keep it.

## 2026-12-23 (l4_p4_433 s1)

- review72, a role of the module that nobody gives anyone (no act on it, no create act attaching it through a required link, nothing outside the journeys) is a `gap` finding of the repair round, for `journeys20`: the journeys that cite it, else a new one. Before, the list a person chose from stayed empty and no check saw it (I10 only sees a role with fields of the module). A finding only: no gate refuses for it. `ns5RootedJourneys` is exported by the `finalize80` gate.

## 2026-12-23 (l4_p4_427, items 1 to 6)

- `skills/ontologyTable.md`: a reference points at an entity, not at a platform subtype. `skills/mdm.md`: new title, and a module declares its own entity also for what only it understands.
- A field path cited without the `fields` of the file (`record.fields.details.<name>`) is kept, written as the file writes it (`reviewRefPath`), in the findings and in the assumptions.

## 2026-12-23 (l4_p4_429 s1)

- review72, a repair that makes the ontology cite a rule the catalog lacks is no longer undone for it: after `journeys20`, `workflows50` or `ontology30`, the new rule goes to `rules40` in the same round, with its id, entity and transition. After `ontology30`, what newly fails in the access goes to `access60` too (its entities are not asked again). The same I4 found before the reading goes to `rules40` too. The net is unchanged.

## 2026-12-23 (l4_p4_425 s2b)

- review72, I10 goes to who can solve it (the entity call cannot, `writer` is frozen): a record no act writes to `journeys20`, a missing arrival to `integration70`. A check that cannot run is now a `finalize80` warning (`checksSkipped`) instead of silent.

## 2026-12-23 (l4_p4_425 s3)

- What is only form is written by the code and recorded in the step's `normalizations`, instead of going back to the model: ids out of lowerCamel (`solution/lowerCamelId.ts`), fields a step kind cannot carry, an alert's journey or entity, a task's `entityRef`/`effect` against its first entry, a rule written twice with the same sentence, a list that discloses every field, `generated` on a setting that is not secret, a `maps` row written twice.

## 2026-12-23 (l4_p4_425 s2)

- review72: what the oracle of finalize80 would refuse goes back to its owner in the same repair round, even when the reading gives no answer. A repair of `journeys20` may now only add journeys (`reviewJourneys: []`).

## 2026-12-23 (l4_p4_426)

- `/resume <module>` continues a run that stopped: only the steps not approved, and what depends on them, run again, on the L4 on disk. `pipeline.json` and the run summary keep `resumedFrom`.

## 2026-12-23 (l4_p4_425 s1)

- access60 and finalize80 I5: `own` takes a link that may be empty (a title with no payer yet is not shown to the payer). An external actor's `own` through such a link is a warning in the finalize80 report, with the entity named.

## 2026-12-23 (l4_p4_424 s1)

- `access60`: a `custom` scope is no longer refused because a person is reachable and the text names the actor; it is a warning only when the actor's own person is reachable from every entity of the grant. `skill/README.md` unchanged: it already says a grant may be tailor-made, and no behaviour it describes changed.

## 2026-12-23 (l4_p4_421 s1)

- `skills/mdm.md` and `skills/ontologyTable.md` say the same as the ontology plan about what is a master record (ns5_47); `inactivate` is promised no way back.
- `assumptions74`: one item says whether a thing another module could also have belongs to the module or to the organization.

## 2026-12-22 (l4_p4_415, planner's second review)

- `integration70` removes an empty `maps` row of an optional field; the maps guide shows optional fields even with no required one.

## 2026-12-22 (l4_p4_415, planner's review)

- `integration70`: the maps guide lists the optional fields too.

## 2026-12-22 (l4_p4_415 s3)

- The integration fit no longer asks a producer for a field: `handled` and `staleSource` states, and the pending need is the receiver's.

## 2026-12-22 (l4_p4_415 s2)

- `integration70`: `outbound[].carries` says which fields the event carries.

## 2026-12-22 (l4_p4_415 s1)

- `integration70`: a field the sibling does not send says what this module does without it (`maps[].whenMissing`), and `maps` takes optional fields too.

## 2026-12-22 (l4_p4_417, over l4_p4_419 s4)

- The `assumptions74` call (input, check, prompt and schema loading) is in `solution/reviewReading.ts` too, so the New Release runs both calls of the review. No change of behaviour here.

## 2026-12-22 (l4_p4_417 s2)

- The reading of `review72` (input, ref resolver, check, prompt and schema) moved to `solution/reviewReading.ts`, and the `operation15` block reader to `solution/operationBlock.ts`, so the New Release runs the same call. No change of behaviour.

## 2026-12-22 (l4_p4_417 s1)

- `review72` reads `laterRequests` of the module right after the source request, under `## Later requests`: where they differ, the latest wins. A module without the field sends the same input.

## 2026-12-22 (l4_p4_419 s4)

- The review is two calls and nothing reads the L4 twice: `review72` (`reasoning_max`) only lists findings (`changeIn` instead of `stays`), an unknown ref is dropped by code, one repair round (journeys20 writes only the cited journeys); the new `assumptions74` runs beside `onboarding75`, writes `assumptions` and says which repaired items are still open.

## 2026-12-22 (l4_p4_419 s3)

- onboarding75: a module with an internal actor gets `gettingStartedPeople` after `aboutModule`, saying who gives each profile and that access is given in the organization.

## 2026-12-22 (l4_p4_419 s2)

- Prompts: journeys20 says who keeps a record that decides money or people and asks for the journey that goes on with an open record; ontology30 says a value changed by an act of a person is `"person"` and that ids, state codes and enum codes are always in English.

## 2026-12-22 (l4_p4_419 s1)

- journeys20 and workflows50 store an icon by its catalog name (`FilePlus` becomes `file-plus`) and drop only a name that does not exist. Skill unchanged: it says nothing about icons.

## 2026-12-22 (l4_p4_414 s5c)

- A repair of `review72` cannot fail the module. After a `journeys20` or `workflows50` repair the entity gate, I1 and I2 of the oracle and the access checks run over the whole L4, and what newly fails joins the same round with the gate message. The L4 is kept before the first round; if the `finalize80` oracle newly fails after the rounds, or the reading that follows a round fails, it comes back whole with the assumptions of the first reading and every finding becomes a warning with the reason.

## 2026-12-22 (l4_p4_414 s6)

- `review72` is in the chain, between `integration70` and `onboarding75`, which now waits for `review72-done`. `module.defs.ts` is one of its writes, so `finalize80` requires its compile record and adds `NS5_FINALIZE_REVIEW_SKIPPED` when it was skipped. In the L4 diff, a change of `assumptions` generates no work for L2 or L1, as a change of `sourcePrompt` does not.

## 2026-12-22 (l4_p4_414 s5b)

- The findings of `review72` go back to the step that wrote each part, one owner after the other, and `review72` reads again; at most two rounds. A repair that does not pass its owner gate puts the previous files back and does not fail the run; `finalize80` warns once for each item left, with its refs. The done anchors of `workflows50`, `rules40`, `access60` and `integration70` are emitted once.

## 2026-12-22 (l4_p4_414 s3)

- In the platform starting point, a required field with a catalog `default` prints as `optional · the platform fills it when nobody sends it`, and `ontology30` keeps it only when the request or a journey asks a person to read or fill it. Prompt text only; the generated file and the gates are unchanged.

## 2026-12-22 (l4_p4_414 s5)

- New step `review72`, not in the chain yet: one call with tool `submitNs5Review` reads the request, the research and the whole L4, writes `assumptions` on `module.defs.ts` and leaves `findings` (contradiction or gap) on the draft. Code checks that every cited place exists; one repair, then `skipReason`.

## 2026-12-22 (l4_p4_414 s2)

- `journeys20` declares one journey for each record someone keeps (find, register, correct, take out of use) and a way out for what a person opens by mistake, and limits what a person sees only when the request does. `ontology30`: the journey of a `crud` catalog only registers, corrects and takes out of use. Tests prove `writer: 'crud'` with an `act` passes the v3 ontology gates, `access60` and `finalize80`.

## 2026-12-22 (l4_p4_414 s4)

- `onboarding75`: the initial records are the model's choice. Code lists every entity that is not external, `inbound`, `ddm` or with `initialData`, with the journey that registers it and the records that need it; the answer puts each one in `records` (in the order of registering) or in `leftOut` with the reason, and a missing or repeated one goes back once. `registeredByCrud` and the link filter are gone.

## 2026-12-22 (l4_p4_414 s1)

- A link to who made a record no longer narrows a scope: `skills/mdm.md` and `access60` say when a scope is personal, and a grant covers what its journeys show. Taking a record out of use in the module is a field of `details.<moduleId>`, not `inactivate`. `ontology30` asks each capability what it brings or changes, and each system-filled value where it comes from. Prompts only.

## 2026-12-22 (l4_p4_402 s2)

- New step `onboarding75`, between `integration70` and `finalize80`: one call with tool `submitNs5Onboarding` writes the text of `aboutModule` and of one `gettingStarted<EntityId>` per initial record; code picks the records and assembles the journeys. Business journeys are not rewritten; the index keeps their lines and gets the new ones at the end. The `journeys20` gate and the access check run over all journeys before writing.
- A failed call (after one transport retry) or a rejected answer (after one repair), and a module that already has onboarding journeys, approve with `skipReason` and write no journey. `finalize80` now requires `onboarding75`, adds `NS5_FINALIZE_ONBOARDING_SKIPPED` and still passes; a step approved with `skipReason` needs no compile record.

## 2026-12-20 (l4_p4_388 s2)

- A failed `operation15` call, after its transport and form repairs, or an empty part 1, approves with `skipReason`. `operation.md` records the reason. The draft is not a valid answer, so the six request steps keep today's human prompt. `finalize80` adds `NS5_FINALIZE_OPERATION_SKIPPED` and still passes.

## 2026-12-20 (l4_p4_385 s2b)

- The six request steps append part 1 of `operation15` after the client request. Part 2 and the sources stay out. Without the draft the human prompt is unchanged.

## 2026-12-20 (l4_p4_385 s1c)

- `operation15`: one call with tool `submitNs5Operation`. Writes `pipeline/operation15-draft.json` and `pipeline/operation.md`. An empty part 1 fails after form repair; an empty source list is a warning.

## 2026-12-18 (l4_p4_370 s1-s3)

- `filledBy` says who writes a stored value: `platform` (the platform), `module` (the module's own flow) or, legacy, `system` (read only, never produced). Absent = a person fills it.
- Tool schema: `filledBy` enum is `["module", "person"]`; `fromPlatform` stores `platform` for every field the platform marks. Readers: any mark means a person does not fill it; only `module` counts as written by the module.

## 2026-12-03 (l4_p4_265 s3)

- `helpers/ns5Core.ts`: `ns5IssueCodes`, `ns5CodesField`, `ns5CheckFailure` and `ns5ErrorCodes`; `Ns5PipelineStepState.codes?: string[]` (absent when no check failed, never `[]`). The `update-status` intent of the task has no field but `traceMsg`, so the codes are recorded in `pipeline.json` only.

## 2026-12-03 (l4_p4_264 s1)

- `schemas/ontology-entity-v3.schema.json`: `field` and `derivedField` are `anyOf` an enum variant (`values` required, `minItems: 1`) and a variant for every other type, so a field of `type: "enum"` without `values` is refused.

## 2026-12-03 (l4_p4_263 s1)

- `schemas/ontology-entity-v3.schema.json`: `field.filledBy` (`system` | `person`), required on every field of the schema.

## 2026-11-30 (l4_p4_227 s1)

- **Schemas: `oneOf` → `anyOf` (5 places).** `workflows.schema.json` (`trigger`, `task`, `wake`, `journeyDecision`)
  and `ontology-entity.schema.json` (`transitionBy`). A schema with `oneOf` goes to the provider with
  strict off, and without strict the model drops required fields. Every alternative was already disjoint
  by its own discriminator (`kind`, `mode`, `inProcess`, string vs array), so `anyOf` accepts exactly the
  same values and goes with strict on. `schemaStrict.test.ts` refuses `oneOf`, `allOf` and `not` in any
  schema of the folder and checks the discriminators stay disjoint. Precedent: mls-102020@639fa670.

## 2026-09-19 (ns5_64)

- **judge35 `coveredByAct`.** A human transition cited on a related entity as the same act is
  covered, not missing and not unjustified. `coveredBy` is `journeyId.stepId`; the gate refuses a
  bad pointer by name. No journeys20 repair. Candidates expose `likelyCoveredBy` as a deterministic
  hint (same transitionId, related index entity, same actor).

## 2026-09-19 (ns5_62)

- **Flow v3: `judge35` after `ontology30`.** Completeness of the journeys is judged once the
  ontology (and the processes) exist. Empty candidate list approves with no LLM call. `missingJourney`
  repairs through a nested `journeys20` repair; `transitionUnjustified` is a warning and does not
  delete the transition. `rules40` and `access60` wait for `judge35-done`. Recorded v2 runs are not
  migrated.

## 2026-09-18 (ns5_52b)

- **Nothing is written until the request is known to be a module.** The deterministic invocation
  gates moved into `ns5EntryRefusal` (`helpers/ns5Core.ts`), one pure function the entry hook only
  carries to the user; `/rebuild all <module>` with no request in the body is now refused there
  instead of running a pipeline over the bare command line. Whether a non-empty text asks for a
  module at all is decided by `module10` in the tool call it already makes, before its first write.
- `ns5StatusMessage` (`helpers/ns5Dispatch.ts`) is the single way this flow answers the user without
  the root LLM; `statusTask` and the `module10` refusal both use it.

## 2026-09-17 (ns5_49)

- **Flow v2: `workflows50` runs before `ontology30`.** `NS5_STEP_IDS`, `NS5_STEP_DEPENDS_ON`,
  `docs/flow.json` (`schemaVersion 2026-09-17-ns5-flow-v2`) and `NS5_FLOW_VERSION` say the same
  order: `module10 -> journeys20 -> workflows50 -> ontology30 -> {rules40, access60} ->
  integration70 -> finalize80`. `rules40` and `access60` still fan out after `ontology30-done`;
  `integration70` still waits for the three done-anchors. Previous flow versions are not migrated.
- The step guards swapped: `workflows50` requires `journeys20` approved, `ontology30` requires
  `journeys20` AND `workflows50`.
- A `mechanical`/`llm` stage now CITES FORWARD: the `entityRef`/`effect`/`transitionRef` it names is
  a declaration, and `ontology30` declares it. A transition cited only by a stage has `by: []` --
  the process owns it, no person does.
- The pipeline panel (`newRelease/widgets/general.ts`) had its own copy of the step order; it now
  imports `NS5_STEP_IDS`.

## 2026-09-16 (ns5_45)

- `rules40` writes `rules-v2`: `rules.defs.ts` keeps the catalog as a MAP of `ruleId` to the one
  business sentence, the shape `mls-102034/l4/ontology/mdm.defs.ts` already uses. `rules-v1` (the
  array) stays valid — nothing was migrated — and `solution/rulesView.ts` is the one reading for both
  forms, used by finalize80 I4, by the newRelease screens and by the replay. The tool still asks for a
  list, as `ontology30` does since ns5_42: a strict tool schema cannot declare an open key set.

## 2026-09-16

- ns5_43: the steps after `ontology30` read the module ontology through
  `solution/ontologyView.ts` — one normalized reading of both forms. The v3 index
  (`entities[{ entityId, … }]`, `relationships[{ from, to, mode }]`) and the v3 entity
  (`record.fields` instead of `fields`) no longer break `rules40`, `workflows50`,
  `access60`, `integration70` and `finalize80` at the same eight lines.
- T1 `affects` may name a path into an embedded child (`PedidoCompra.details.itens`):
  the root is normalised, the path is kept, and finalize80 I1 resolves it against
  `record.fields` / `details`. `on: Entity.transition` is unchanged.
- T2 `rules40` receives `pipeline.ontology30.citedRules[]` as data ("rules the ontology
  cited; keep these ids"). T3 the disclosure paths of ns5_40 now reach the generator.
- T4 `registry.defs.ts` names a papel `{ subtype, roleTag, namespace }` and an entity row
  carries `class`; `level1SchemaVersion` is `mdm.defs.ts`'s own `schemaVersion`. Registries
  written before this are read through `ns4RegistryRoleSubtype` / `ns4RegistryRoleTag` and
  rewritten on the next finalize80.
- T5 I9 measures `uniqueKeys` against stored columns; I8/I10 read a v3 `role` as the papel
  over an MDM record. No new check: the eleven v2 modules replay unchanged.
- T7 the fixtures of the eleven stay v2; `replayRealRuns` reads both forms.

## 2026-09-12

- Replay fixtures of the 11 complete modules of the final leva (ns5_33 T6).
  `financeiro` stays out (content: `journeys20` collapsed to 1 journey).
- Lifecycle signal by `effect` (ns5_33): `requiresTransitions` is an `act` with
  `effect: 'transition'`; `create`/`update` do not count. `pt` → `pt-BR` only.
  Lifted panel replaces the same `module.details` keys. `normalizations[]` /
  `liftedFields` persist on `pipeline.json` `steps.<step>`.

- Internal actor with own/team/assigned scope is a Person role (mdm skill); access60
  `NS5_ACCESS_CUSTOM_HAS_ANCHOR` / `NS5_ACCESS_CUSTOM_WITHOUT_PERSON`; ontology30 plan
  injects personal-scope actors as data; finalize80 I13 counts remaining `custom` grants.
- Integration v2 (ns5_31 / G7): inbound `writes`+`effect` is a writer; outbound `on` binds the
  event to a transition/create; registry stores `entities`/`events`; sibling modules are data
  for module10/ontology30/integration70; `tobe/integration` queues a request to a sibling
  (I11 warning). `writer` replaces `maintenance?: 'crud'`.

## 2026-09-11

- Writer mode (ns5_21 r2): normalize drops `maintenance: 'crud'` when an `act` already
  writes the entity (`entity` or `affects`) or it has lifecycle (`normalizations[]`);
  WITHOUT_WRITER / I10 treat `affects` as a writer. `CRUD_WITH_ACT` / `CRUD_WITH_LIFECYCLE` gone.
- Writer mode (ns5_21): `maintenance?: 'crud'` on the ontology entity. ontology30
  `WITHOUT_WRITER`; access60 `CRUD_WITHOUT_INTERNAL_GRANT`; finalize80 I10.
- Ontology v2 (ns5_19): `unique`/`uniqueKeys`, typed `details`, relationship
  `description`, `enum[{value,title}]`, intrinsic `constraints`; finalize80 I9.
- Actors leave `module.defs.ts` (`-module-v2`, no `scope`) and live on the pipeline
  during generation, then on `access.defs.ts` (`-access-v2`, no `profiles`, grants by
  `actorRef`). Six clarifications; module10 and finalize80 have none.
- `/rebuild all` removes the whole module via `solution/removeModule` (l4/l1/l2/l5 trees,
  `l5/config.json`, `l5/project.json` including nested `routeKeys`, organization registry).
  Pipeline records `rebuildAll: { deleted, edited, at }`. `deleteModuleL4` is gone.
- MDM level-1 ontology (subtypes + `platform.defs.ts`) is emitted by 102034; ontology30
  reads it and warns `NS5_ONTOLOGY_PLATFORM_SERVICE_CANDIDATE` (ns5_14).
- Three subtractions (ns5_13): rules are `{ruleId, description}` (title/appliesTo gone;
  gate is form only); organization-wide aggregates live in `module.details` written by
  ontology30 (`NS5_ONTOLOGY_AGGREGATE_ONLY_ENTITY` against a panel entity); a
  locate→inspect journey is valid (the ≥1 `act|decide` gate is gone). Finalize I4
  checks cited `transitions[].ruleRefs` exist. MDM skill `skills/mdm.md` is the first
  block of the system prompt of module10, ontology30 (plan, entity, bindings) and
  access60. Login is the `mdm_tag` row in namespace `login`. Round 2: ontology30
  lifts an aggregate-only entity into `module.details` after fan-out
  (`liftNs5AggregateOnlyEntities`); the gate stays as the net.
  `NS5_ONTOLOGY_AGGREGATE_DETAIL_COLLISION` when two such entities share a key.
  Round 3: ontology30 writes `liftedAggregateEntities` on `pipeline.json`; finalize80
  I1 accepts a journey ref to a lifted id when `module.details` still has keys.
- Three form normalizations (ns5_12): access60 turns unrestricted `fieldsOnly` into
  `fullRecord` and drops stray `anchorEntity`; ontology30 rejects `id → id` relationship
  realization; finalize80 I2 requires a reachable origin-state transition for an `act`
  on an already-provided entity (`NS5_FINALIZE_I2_ACT_WITHOUT_TRANSITION`).
- Host unlink + per-item reconcile (ns5_11): `/rebuild all` lists the real `l4/<mod>/**`
  and deletes it; `journeys20` / `ontology30` drop defs that left the index;
  finalize80 I7 fails when disk ≠ index. Pipeline records `rebuildAll: { deleted, at }`.
- Certification: byte copies of the two complete runs (`comandaRestaurante5`,
  `ordenServicio5`) replace synthetic/derived happy-path fixtures. `replayRealRuns.test.ts`
  replays `normalize → gate → writeDefs` against the recorded defs (hashes stripped).
  `nsArtifactFieldRatchet` now lists every named source contract (module, journeys, ontology
  index included). Skill `mls-base/skills/agentNewSolution5.md`.

- `ontology30` normalize drops `appendOnly` when journeys require lifecycle (second
  `act` or a `decide`). Prompt plus two repair rounds left the label on the plan.
- `ontology30` plan prompt states the structural rule: omit `mutability` when journeys
  show a second `act` or a `decide` on the entity (gate feedback alone left `appendOnly`
  on the plan after two repair rounds).
- `ontology30` requires lifecycle when journeys show a second `act` or a `decide` on the
  entity (`collectNs5LifecycleSignal`, shared with finalize80 I2). `appendOnly` on those
  entities is rejected on the plan so frozen mutability cannot block entity repair.

## 2026-09-10

- `finalize80`: deterministic oracle I1–I6 across the six sources, organization registry upsert,
  l5 `config.json` / `project.json` via the E10 publishable helpers, `pipeline.status: complete`
  and `runNN_newsolution5.json`. Errors fail with `finalize-report.json`; warnings continue.
  Never dispatches CB/CF. I2 decide (at least two transitions from the same origin) is kept strict: an
  appendOnly entity with empty lifecycle plus a decide step is the ontology30 finding
  (task_6da10605) becoming blocking, not a finalize80 defect.
- `integration70`: inbound/outbound module endpoints, events and externals, plus platform
  plugins. Tool `submitNs5Integration` only on a structural signal (`kind: system` actor, or a
  plugin-catalog term in `sourcePrompt`); otherwise empty lists with `noIntegrationSignal` and
  no LLM call. v1 form, minimum; align with the production harness before any executor. A run
  then stops at `awaitingStep: finalize80`.
- `access60`: profiles, authorities and grants with structured disclosure (`allowedFields` /
  `deniedFields` as `Entity.field`) and a derivable person `anchorEntity` for `own` / `assigned` /
  `related`. Tool `submitNs5Access`, gate, repair <= 2, persist `access.defs.ts`. The path is
  computed by `anchorPath()` and is not stored. A run then stops at `awaitingStep: integration70`.
- `workflows50`: orchestrated processes of human/system/wait tasks pointing at existing
  journeys/steps. Tool `submitNs5Workflows` only on a structural signal (handoff, foreign-by
  transition, cross-actor decide); otherwise `processes: []` with `noProcessSignal` and no LLM
  call. v1 form, provisional; align with the production harness (G3c) before any executor. A run
  then stops at `awaitingStep: access60`.
- `notImplemented` drains only siblings without a registered hook. A parallel unimplemented step
  (`workflows50`/`access60`) no longer completes an implemented sibling still running (`rules40`).
  Failure paths still drain every non-terminal sibling so the task does not hang.
- `rules40`: prose catalog with `ruleId` + `appliesTo` (entities, fields including `details.<name>`,
  transitions, journeys). Tool `submitNs5Rules`, gate, repair <= 2, persist `rules.defs.ts`. Time
  transitions without a citing rule fail. A run then stops at `awaitingStep: workflows50`.
- `ontology30`: isolated entity validation skips journey citation (fan-out of 1 entity vs N cited
  always failed). Plan and bindings still require every journey entity.
- `ontology30`: normalize drops `mdmSubtype` unless `kind === 'mdm'` and `mutability: appendOnly`
  unless `kind !== 'mdm'` (same class as journeys20 `handoffTo`). Gate still requires a subtype on
  a real mdm entity.
- `ontology30`: plan + entity fan-out + relationship bindings. MDM identity stays out of `fields[]`.
  Calculated values are `details`. Lifecycle carries allowed transitions. A run then stops at
  `awaitingStep: rules40`.
- `journeys20`: normalize drops `handoffTo` unless `kind === 'handoff'` (prompt/feedback did not stop the self-label). Schema `if/then` not used (`x-tool-strict` would leave the repair path). Gate still requires a valid receiver on a real handoff.
- `journeys20`: omit `handoffTo` except on `kind: handoff`; gate feedback names `stepId` and says remove the field. Gate unchanged.
- `journeys20`: business journeys only (`affects`, `decide`, inferred-actor drop). Tool `submitNs5Journeys`, gate, repair <= 2, persist `journeys/*.defs.ts` + index. A run then stops at `awaitingStep: ontology30`.
- `module10`: actors with `origin`, languages by prompt provenance, module name from `/module` or a proposal, scope lists. Tool `submitNs5Module`, gate, repair <= 2, persist `module.defs.ts`. A run then stops at `awaitingStep: journeys20`.
- Skeleton: `docs/flow.json`, `createAgent`, invocation flags, pipeline on disk, `l2/solution` types + re-exports + fs.
