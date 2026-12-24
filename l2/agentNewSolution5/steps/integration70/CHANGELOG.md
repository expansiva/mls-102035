# integration70

## 2026-12-24 (l4_p4_456)

- The human prompt lists the fields of each record of the module, the ones `carries` can name; external records and secret fields are left out. Prompt text only.


## 2026-12-23 (l4_p4_427)

- A short `<Entity>.<name>` of `carries` or of a `maps` field that can only mean one field (the only path ending in the name, or the key of the N:1 link) is completed by code (`integrationPathCompleted`).
- `NS5_INTEGRATION_CARRIES` lists the paths of the entity and asks to correct them, not to take values out.
- `prompt` and the `carries` definition of the tool: the facts the act produced, since the receiver cannot read this database.

## 2026-12-23 (l4_p4_425 s3)

- Normalize, each recorded: ids of an external system, of its settings and operations out of lowerCamel are joined, and the `connections` rows that name them follow (`idToLowerCamel`); `generated` on a setting that is not secret is removed (`dropGeneratedWithoutSecret`); a `maps` row written twice stays once (`dropRepeatedMapsRow`).

## 2026-12-22 (l4_p4_415)

- The record of a removed empty optional `maps` row keeps the text of its `whenMissing`.

## 2026-12-22 (l4_p4_415, planner's second review)

- A `maps` row of an optional field with an empty `from` is removed by code and recorded, with no repair round. The guide also appears when the arrival's entities have only optional fields, with `(none)` as the required part.

## 2026-12-22 (l4_p4_415, planner's review)

- The maps guide of the human prompt lists, after the required fields, the optional ones a person fills or reads, so the model does not guess their names.

## 2026-12-22 (l4_p4_415 s2)

- An outbound event says in `carries` which fields of its record another module may count on. The paragraph of the prompt that told the model not to declare the payload is replaced. The gate checks the paths and refuses an empty list; without `carries` the whole record is offered, as before.

## 2026-12-22 (l4_p4_415 s1)

- A `maps` row with `from` "" says in `whenMissing` (`source`, `how`) what the module does without the field. Required here, refused on a filled `from`. `maps` also takes optional fields of an entity the arrival creates or updates. Three paragraphs added to the prompt, `whenMissing` added to the tool schema and kept by the normalizer.

## 2026-12-07 (l4_p4_329 s1)

- `prompt`: a plugin is an outside feature a module of the project offers, not a platform adapter. A sibling that already declares that system is used in `connections` and gets no plugin; otherwise the request is registered in `plugins`. The tool description and the human-prompt heading no longer call the plugin "platform". Three more places that the model reads lose the word too: `prompt.md` (the sentence on integrations and the structural-signal list) and the message of `NS5_INTEGRATION_PLUGIN_UNKNOWN` in the gate (`is not in the plugin catalog.`). The rule of the gate does not change.

## 2026-12-05 (l4_p4_284 s3)

- An inbound `kind: event` from a sibling may carry `maps`: a list of `{ field, from }` (optional; both keys required in each row; `from` is `""` when the producer has no such data). `submitNs5Integration` takes it, the normalize keeps it (an absent or empty `maps` leaves no key), and `prompt.md` describes it.
- The human prompt gains `## Maps of sibling arrivals` only when a sibling is expected to send something (the request names it, an event of it triggers a process, or an arrival of the previous draft comes from it) and an entity has required fields to fill: the required fields of the entities declared `writer: inbound` plus those an arrival of the draft creates (the rule of `solution/integrationFit.ts`), and the paths of the record each of those siblings publishes. Without such a sibling the human prompt is byte for byte what it was.
- Gate: `NS5_INTEGRATION_MAPS_SHAPE` (not a list of `{ field, from }` text rows, or `maps` on an arrival that is not an event from a sibling), `NS5_INTEGRATION_MAPS_FIELD` (`field` is not `<Entity>.<path>` of an entity of the module, or is listed twice) and `NS5_INTEGRATION_MAPS_FROM` (`from` is not a path of the record the producer publishes). The path checks run only when the caller gives the paths (`context.maps`); only this step does. An absent `maps` is never an error.

## 2026-12-03 (l4_p4_265 s3)

- A step that fails on a gate after the last repair records `codes` (the codes of the error issues that rejected it, once each) in its `pipeline.json` state next to `error`; the message is unchanged. The compile failure and any failure with no check behind it record no `codes`.

## 2026-12-03 (l4_p4_262 s2b)

- Removed gates `NS5_INTEGRATION_PROCESS_ARRIVAL_NOT_DECLARED` and `NS5_INTEGRATION_SYSTEM_SERVE_SECRET`, their tests and the readme line of the second.

## 2026-12-03 (l4_p4_261 s3c)

- `prompt`: the `usedBy` of a call over an outside record and the AI-goes-through-the-cm sentence reduced to their definition. No gate changed.

## 2026-12-03 (l4_p4_261 s3)

- `prompt`: removed the sentence that a system with a `serve` operation has a secret setting. No gate changed.

## 2026-11-20 (usedBy text)

- The human prompt lists each `usedBy` ref with the step text (`title: description`) or the stage text (`kind: description`), cut at 240 characters. `prompt.md` says a step or stage that goes over the records of an entity that lives outside the module belongs in `usedBy` of the `call` that lists or reads that entity. No new gate.

## 2026-11-20 (arrival effects on the tool)

- `submitNs5Integration` asks for `entityEffects` on each inbound row and on each connection row. `writes` and `effect` leave the inbound tool schema. A connection row keeps `entityRefs` and `effect` for `call` (`entityEffects` is `[]` there) and uses `entityEffects` on `serve` (`entityRefs` is `[]`). One entity may list more than one effect. An arrival that only informs sends `entityEffects: []`. An entity that lives outside the module is not written by an arrival.

## 2026-11-20 (l4_p4_130 s3b)

- `normalizeInbound` drops `effect` and `transitionRef` when `writes` is empty and records `dropEffectWithoutWrites` (detail is the discarded effect, or `missing`). With `writes`, an invalid `effect` still becomes `create`. `NS5_INTEGRATION_EFFECT` requires `effect` only when `writes` is non-empty; a present `effect` is still one of `create`, `update`, `transition`. The Integration tab select has an empty first option (`integration.choose`). `integration.schema.json` is unchanged.

## 2026-11-20 (l4_p4_130 s2)

- `NS5_INTEGRATION_ARRIVAL_WRITES_EXTERNAL`: an `inbound.writes` entry, or a `connections` row with `direction: serve` and `effect` `create` or `update`, that names an ontology entity `external`. The record lives on that connection; the module does not store a row of it, and an arrival does not rewrite it. `direction: call` and `effect: transition` are not checked. No new sentence in `prompt.md`.

## 2026-11-20 (l4_p4_127 s2)

- An ontology entity `external` that cites a `connectionId` outside the platform catalog and outside the systems a sibling declares is a signal (`externalEntitySystem`). The human prompt lists those ids under `## Systems the ontology cites`. The gate requires that id in `externalSystems` (`NS5_INTEGRATION_ENTITY_SYSTEM_MISSING`). A catalog connection and a sibling system do not require a declaration.

## 2026-11-19 (l4_p4_123)

- A system with a `serve` operation declares at least one setting with `secret: true` (the secret agreed with the system, to check what it sends): intent in `prompt.md`, and `NS5_INTEGRATION_SYSTEM_SERVE_SECRET` in the gate sends a system without it to the repair.

## 2026-11-19 (l4_p4_120)

- `prompt.md` (`## External systems`): a language model or any AI service is never declared in `externalSystems`; the module's AI goes through the catalog connection that offers it (`cm`). Prompt only, no gate.

## 2026-11-19 (l4_p4_117)

- `externalSystems[]` on `submitNs5Integration`: the module declares the system outside the app it talks to (`{ id, title, description, settings[], operations[] }`, no address, method, format or authentication). A row of `connections` resolves against the platform catalog, then this module's systems, then a sibling's (read from the sibling's own `integration.defs.ts`). The artifact is `...-integration-v4` only when it declares a system; otherwise it stays v3. The model no longer writes `inbound`/`outbound` with `kind: external`; the gate still accepts what exists. The human prompt lists the siblings' systems.

## 2026-11-18 (l4_p4_109 s2)

- An arrival from a catalog connection is a `serve` row of `connections`, never an `inbound` too. Normalize drops an `inbound` (`kind: external`, `from` = a catalog connection) that a `serve` row of that connection repeats (same entity, `create`/`update`); the gate charges any other such `inbound` (`NS5_INTEGRATION_INBOUND_NO_SERVE`). The three texts that told the model to write `inbound.writes` now also name the `serve` row.

## 2026-11-17 (l4_p4_107 s2c)

- `connections[]` on `submitNs5Integration`: closed catalog in the human prompt, no `direction` or `kind` asked of the model. A connection-catalog term is a signal, so the step runs; it does not by itself require an item.

## 2026-10-02 (p4_21)

- p4_21: `gate.ts`, `contracts.ts` moved to `solution/gates/integration70/` (pure normalize/validate, used outside the agent; `mls-base/skills/agentCodeIsPrivate.md`). The LLM tool (buildNs5IntegrationTool) stayed in the agent: it moved, body unchanged, to `agentNs5Integration.ts`. Dated reexport left at the old path of `gate.ts` for consumers of another owner (newRelease, agentReviewSolution); delete it when they switch.

## 2026-09-29 (p4_20)

- The Studio compiler is the last gate: `integration.defs.ts` are compiled after writing; errors go to the repair (same budget), never approved; `steps.integration70.compile` records the result for finalize80. The noIntegrationSignal artifact has no LLM to repair it: a compile error there fails the step.

## 2026-09-16

- ns5_43 T4: reads the ontology through `solution/ontologyView.ts`, so a v3 index does not
  break the entity/writer list. The registry it feeds names a papel `{ subtype, roleTag }`.

## 2026-09-12

- Inbound `transitionRef` with `effect ≠ transition` is dropped (`dropTransitionRef`); `effect: transition` without `transitionRef` stays `NS5_INTEGRATION_TRANSITION_REF`; unknown id stays `NS5_INTEGRATION_TRANSITION_UNKNOWN`.
- Form `-integration-v2` (ns5_31): inbound `{ id, kind, from, event?, writes[], effect, transitionRef? }`;
  outbound `{ id, kind, to, event, on, entityRefs[] }`; plugins `{ pluginId, usedBy[], description }`.
  `inbound.writes` is a writer. `outbound.on` is `Entity.transitionId` or `Entity.create`.
  Signals also fire when siblings exist in the registry. `unknownModule` is a warning for
  event/moduleEndpoint peers not in the registry. Gate: inbound writer coverage, outbound.on,
  plugins.usedBy, platform events (`from: organization`).

## 2026-09-11

- Actors come from `readNs5Actors` (pipeline), not `module.defs.ts`.

## 2026-09-10

- First integration step of agentNewSolution5: inbound/outbound module endpoints, events and
  externals, plus platform plugins. Tool `submitNs5Integration` only when a structural signal
  exists (`kind: system` actor, or a plugin-catalog term in `sourcePrompt`); otherwise persist
  empty lists with `noIntegrationSignal` and no LLM call. Gate: refs, plugin catalog,
  `moduleEndpoint` unknownModule as a warning. v1 form, minimum; align with the production
  harness before any executor. A run then stops at `awaitingStep: finalize80`.

## 2026-11-25 (l4_p4_161)

- Gate `NS5_INTEGRATION_PROCESS_ARRIVAL_NOT_DECLARED`: a process triggered by `<system>.<operation>` needs a system that delivers it (catalog, sibling, this module's `externalSystems` with the operation as `serve`, a `serve` row of `connections`, or an `inbound` row). The prompt receives the list `## Arrivals the processes wait for` and the rule that a `call` made because of an arrival is used by a stage of the process it triggers.
