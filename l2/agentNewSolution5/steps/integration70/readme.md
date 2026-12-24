# integration70 — what enters and leaves the module

One LLM call with tool `submitNs5Integration` **only when a structural signal exists**. Writes
`l4/<mod>/integration.defs.ts`. Clarification is reserved and has no screen; `/fast` auto-approves.

v2 form (ns5_31), and v5 when an arrival carries `entityEffects`. A module talks to another by event (`outbound.on` = `Entity.transitionId` or
`Entity.create`; an inbound arrival writes by `entityEffects`, or by `writes` + `effect` on an older artifact), module endpoint, external system, or
a plugin, an outside feature a module of the project offers (`usedBy` = `journey.step` or `process.task`). The human prompt shows each ref with what it does (step `title: description`, stage `kind: description`, cut at 240 characters) so the model can put a step or stage that goes over outside records on the `call` that lists or reads them.

## Input

- The original request (`sourcePrompt`)
- Module actors (`kind: system` is a signal)
- Ontology entity ids
- Solution registry module names (siblings)
- Plugin catalog (closed; same ids E6 has named)
- `externalSystems` that the sibling modules declare, read from each sibling's own `l4/<sibling>/integration.defs.ts` (never from a written list)
- The fields of each record that is not external, without secret ones, so that `carries` can name them (l4_p4_456)

## Output

`Ns5IntegrationArtifact`: `inbound[]`, `outbound[]`, `plugins[]`, `connections[]` when the module names an operation (omitted when empty), and `externalSystems[]` when the module declares a system outside the app (omitted when empty; the artifact is then `...-integration-v4`, otherwise v3; `...-integration-v5` when any arrival has `entityEffects`). The tool asks the model for inbound
`{ id, kind, from, event?, entityEffects, transitionRef?, description }`. Each entry is `{ entityId, effects[] }`; effects may be more than one (`create` and `update`). `entityEffects: []` is an arrival that only informs. An older artifact is still `{ id, kind, from, event?, writes[], effect?, transitionRef?, description }`, with `effect` omitted when `writes` is empty. Outbound is
`{ id, kind, to, event, on, entityRefs[], description }`. A plugin is
`{ pluginId, usedBy[], description }`. An external system is `{ id, title, description, settings[{ id, title, description, secret }], operations[{ operationId, direction, description }] }`: intent only, never address, method, header, format, authentication or input/output types. Empty lists are valid when there is no signal; the step
then writes that artifact **without** an LLM call and records `noIntegrationSignal` on the pipeline
step.

## Signals (LLM vs skip)

The step calls the model only when at least one of:

- an actor `kind: system` on the module
- `sourcePrompt` contains a term from the plugin catalog (`stripe`, `cardPayment`)
- `sourcePrompt` contains a connection-catalog id (lets the step run; does not by itself require an item)
- a sibling module is already in the organization registry
- an ontology entity `external` cites a `connectionId` that is not a platform catalog connection and not a system a sibling declares (the step then requires that id in `externalSystems`)

No signal ⇒ empty lists, cost 0, `noIntegrationSignal: true`. Shared MDM (`Product`, `Person`) is
not a signal and is not an integration item.

## Invariants

- Ids are unique lowerCamel across inbound and outbound. Plugin ids are unique.
- Inbound items name `from`. Outbound items name `to`.
- `entityEffects` entries (and, on an older artifact, `writes` / serve `entityRefs`) exist in the ontology when set. `transitionRef` only with
  `effect: 'transition'`; leftover refs are dropped (`dropTransitionRef` on
  `normalizations[]`). `effect: 'transition'` without `transitionRef` is
  `NS5_INTEGRATION_TRANSITION_REF`; a named id that does not exist is
  `NS5_INTEGRATION_TRANSITION_UNKNOWN`.
- `pluginId` is in the plugin catalog; `usedBy` is `journeyId.stepId` or `processId.taskId`.
- `from` / `to` that is not a registry sibling, `organization` or `any` is a warning
  (`NS5_INTEGRATION_UNKNOWN_MODULE` / `unknownModule`), not an error (`kind: external` never warns).
- A signal other than `connectionTerm`, with inbound, outbound, plugins and connections all empty, fails `NS5_INTEGRATION_SIGNAL_WITHOUT_ITEM`.
- A connection row names `connectionId` and `operationId` that resolve, in this order, against the platform catalog, a system this module declares, a system a sibling declares. `direction` is filled from the operation found. `call` needs a real `usedBy`. `entityRefs` and `effect` come together or not at all.
- Normalize writes what is only form and records it: external ids out of lowerCamel joined (their `connections` rows follow), `generated` without `secret` removed, a `maps` row written twice kept once.
- An external system: `id`, `settings[].id` and `operations[].operationId` are lowerCamel and unique at their level; `direction` is `call` or `serve`; `title` and `description` are not empty; `secret` is a boolean; `id` repeats neither a platform catalog connection nor a sibling's system (`NS5_INTEGRATION_SYSTEM_*`). The model no longer writes `inbound`/`outbound` with `kind: external`; the gate still accepts what already exists.
- A language model or any AI service is never an `externalSystems` entry: the prompt sends the module to the catalog connection that offers AI (`cm`). Intent only, no gate (l4_p4_120); if a live run declares one anyway, it goes back to the planner.
- An inbound entry, and a `serve` entry, with a write effect (`create`, `update`, `remove` or `transition`) name a table or a role of the module. Naming an entity `external` is `NS5_INTEGRATION_ARRIVAL_WRITES_EXTERNAL` (the record lives outside; the arrival does not rewrite it). A `call` row is unchanged: it still sends `entityRefs` and `effect`, and `entityEffects: []`.
- Gate repair is bounded (2). After that the pipeline step is `failed`.
- Success emits the `integration70-done` result. `finalize80` then runs the oracle, writes
  the registry and l5, and marks the pipeline complete.
- p4_20: after writing, `integration.defs.ts` go through the Studio compiler (`helpers/ns5Compile.ts`, never a disk tsc). Diagnostics go to this step's repair as `gateFeedback`, same budget as the gate; past it the step is `failed` with the error. `steps.integration70.compile` records `clean`/`errors`/`unavailable` and the file count; `unavailable` (no `mls.l2.typescript`) is a state, never clean. The noIntegrationSignal artifact has no LLM to repair it: a compile error there fails the step.

## Known traps

- Do not emit a card / token entity for a payment plugin.
- Do not treat a shared MDM entity as inbound/outbound.
- Do not add prompt examples of a domain. Placeholders (`<id>`, `<moduleName>`, `<Entity>`) are
  context.
- The catalog is platform, not domain. Do not grow it from a module prompt.
- p4_21: `gate.ts`, `contracts.ts` moved to `solution/gates/integration70/` (pure normalize/validate, used outside the agent; `mls-base/skills/agentCodeIsPrivate.md`). The LLM tool (buildNs5IntegrationTool) stayed in the agent: it moved, body unchanged, to `agentNs5Integration.ts`. Dated reexport left at the old path of `gate.ts` for consumers of another owner (newRelease, agentReviewSolution); delete it when they switch.

## `maps` of an arrival from a sibling (l4_p4_284, l4_p4_415)

An inbound `kind: event` from a sibling may carry `maps`, one `{ field, from, whenMissing? }` row per field. `field` is `<Entity>.<path>` of this module: every required field of the entities the arrival creates, plus any optional field of an entity it creates or updates that a person needs to recognize the record or to act on it. `from` is `<ProducerEntity>.<path>` of the record the producer publishes (`outbound.on`), or `""` when the producer has no such data.

`whenMissing` (`{ source: 'fixed' | 'computed' | 'person' | 'none', how }`) says what this module does without the field. It goes with an empty `from`, and only with it: the gate refuses the row otherwise (`NS5_INTEGRATION_MAPS_WHEN_MISSING`). The refusal applies to what is being written (this step, and the rows a New Release adds or rewrites). A row a module already had is a warning, so a finished module stays valid. A caller says which case it is with `whenMissing: { existing }` in the gate context; without it every such row only warns.

A row of an optional field with `from` "" says nothing: code removes it (`dropEmptyOptionalMaps`, recorded as `dropEmptyOptionalMapsRow`, with the text of its `whenMissing` when it had one) before the gate, here and on the rows a New Release adds, and the gate asks nothing about it. The human prompt lists the required fields (`(none)` when only optional ones exist), then the optional ones of the same entities that a person fills or reads (nothing calculated or system-filled), and the published records (`solution/integrationMapsGuide.ts`, with the rule of `solution/integrationFit.ts`). The gate checks the form, that `field` may be filled by the arrival (not `id`, `version`, `derived`, `filledBy` or of a role; the refusal lists the ones that may) and that `from` is published (`NS5_INTEGRATION_MAPS_*`). Whether the arrival is complete is the integration fit of finalize80 and gate40, as a warning.

## `carries` of an outbound event (l4_p4_415)

An outbound row may carry `carries`: the `<Entity>.<path>` of the record of `on` that another module may count on. Optional, never empty. The gate checks that each one is of the entity of `on` and, with the entity paths in its context, that the record has it (`NS5_INTEGRATION_CARRIES`). `publishedRecordOf` (`solution/integrationFit.ts`) then offers only those, a carried group bringing what is under it; without `carries` it offers the whole record, as before. So the `maps` of a consumer is checked, and listed in its prompt, against what the producer says it carries. Before the gate, a short `<Entity>.<name>` (in `carries` and in a `maps` field) that can only mean one field is completed by `completeNs5IntegrationPaths` (`integrationPathCompleted`, l4_p4_427).

