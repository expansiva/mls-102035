# workflows50

## 2026-12-23 (l4_p4_425 s3)

- Normalize, each recorded: an `alert` loses `journeyRef`/`entityRef` (`dropAlertRef`); `entityRef`/`effect` of a `mechanical`/`llm` task that disagree with the first `entityEffects` entry take its values (`copyFirstEntityEffect`); a `functionId` out of lowerCamel is joined (`idToLowerCamel`). The gate still refuses a file that carries them.

## 2026-12-03 (l4_p4_265 s3)

- A step that fails on a gate after the last repair records `codes` (the codes of the error issues that rejected it, once each) in its `pipeline.json` state next to `error`; the message is unchanged. The compile failure and any failure with no check behind it record no `codes`.

## 2026-12-03 (l4_p4_262 s2b)

- Removed gate `NS5_WORKFLOWS_TASK_REUSES_PERSON_TRANSITION` and its test.

## 2026-12-03 (l4_p4_261 s3c)

- `prompt`, `helpers/workflowReceivesForm.ts`: `entityEffects` and `receives` reduced to their definition (no use rule, no example). No gate changed.

## 2026-12-03 (l4_p4_261 s3)

- `prompt`: removed three case sentences (erasing rows after a keeping period is not a process; an arrival from a system outside the app triggers a process, with the dangling reference to it; a stage never reuses a transition of a person's step). No gate changed.

## 2026-12-03 (l4_p4_261 s2)

- `prompt`: removed the examples `blockByProcess`, `overdue, expired, below minimum` and `chat, Telegram`; the rules stay.

## 2026-11-19 (l4_p4_126)

- `prompt`: the same sentence in every step that writes a journey, an entity, a field, a rule, a permission or a process: what an administrator gives to connect the module to a system outside the app is none of them; the platform keeps it and has the screen. Intent only, no gate. `integration70` declares it in `externalSystems.settings`; `module10` and `judge35` write none of those and do not carry it.


## 2026-11-18 (l4_p4_109 s2b)

- The step asks the model also when the request names a connection of the catalog (`ns5ConnectionSignalHits`: `cm`, `releaseCatalogChanged`, `release` + `catalog`), so an English request with an arrival no longer ends in `noProcessSignal`. The word list (pt/es) is unchanged.

## 2026-11-18 (l4_p4_109 s2)

- `trigger.event` may be `<connectionId>.<operationId>` of a `serve` operation of the catalog (closed list, `## Arrivals from connections` in the human prompt); a call operation or an invented one is `NS5_WORKFLOWS_TRIGGER_EVENT`. finalize80 I1 knows a `serve` row as an arrival.

## 2026-10-19 (l4_p4_51)

- l4_p4_51: plano revisto de 18/10, §§3, 5, 6, 9.

## 2026-10-16 (l4_p4_48)

- l4_p4_48: `## Functions` — the same function serves the screen (through its BFF), the cm, and the module clock.

## 2026-10-02 (p4_21)

- p4_21: `gate.ts`, `contracts.ts` moved to `solution/gates/workflows50/` (pure normalize/validate, used outside the agent; `mls-base/skills/agentCodeIsPrivate.md`). The LLM tool (buildNs5WorkflowsTool) stayed in the agent: it moved, body unchanged, to `agentNs5Workflows.ts`. Dated reexport left at the old path of `gate.ts` for consumers of another owner (newRelease, agentReviewSolution); delete it when they switch.

## 2026-09-29 (p4_20)

- The Studio compiler is the last gate: `workflows.defs.ts` are compiled after writing; errors go to the repair (same budget), never approved; `steps.workflows50.compile` records the result for finalize80. The noProcessSignal artifact has no LLM to repair it: a compile error there fails the step.

## 2026-09-18 (ns5_56)

- `trigger.event` of the form `Entity.transitionId` is now checked against the transitions the
  JOURNEYS move (`collectNs5JourneyTransitionRefs`) when the ontology is not on disk yet, instead of
  being taken as a free declaration (ns5_49). The gate has a repair round and the catalog is what the
  model received, so the citation is answerable here; finalize80 I1 only saw it when nothing could be
  repaired. `module.eventId` (inbound) is untouched, and with the ontology on hand the lookup is the
  same as before. `prompt.md` says an event is one from the list, and that a condition the data
  already tells is a `derived` field plus a `scheduled` process with an `alert` stage — not an event.
  Measured on `manutencaoFrota`: `PlanoManutencao.preventivaVencida`, a transition no journey moves.

## 2026-09-17 (ns5_49)

- Runs on the journeys alone: `readEntities` returns `[]` when there is no ontology index instead of
  throwing, the `## Entities with lifecycle` block leaves the human prompt, and `## Valid reference
  ids` is built from the journeys (`collectNs5JourneyEntityIds`, `collectNs5JourneyTransitionRefs`),
  unioned with the ontology when one is passed -- which is the case for the thirteen recorded v2 runs.
- The gate checks that need an ontology (`NS5_WORKFLOWS_ENTITY_UNKNOWN`, the `trigger.event`
  transition lookup, `NS5_WORKFLOWS_TRANSITION` / `NS5_WORKFLOWS_TRANSITION_BY`) only run when
  `context.entities` is non-empty. `replayRealRuns` passes entities and is unchanged.
- `MUST_PROCESS` is `handoff | crossActorDecide`. `foreignBy` is read off the ontology, which does
  not exist yet at this point, so it can no longer oblige a process here; finalize80 I6 still warns.
- `prompt.md`: an `entityRef`/`transitionRef` on a `mechanical`/`llm` stage, and a `trigger.event`,
  are declarations the ontology will honour.

## 2026-09-17

- ns5_48 (`-workflows-v3`): 4th stage `kind: 'alert'` — a recurring duty of a person
  (`taskId, kind, actorRef, next, description`, all required, nothing optional). The schedule
  stays on `trigger.schedule` and the instruction on `description`; an alert names no journey
  and no entity (`NS5_WORKFLOWS_KIND` when it does, `NS5_WORKFLOWS_ALERT_ACTOR` when the actor
  is missing or unknown). Prompt: a condition read from the data (overdue, blocked) is neither
  an alert nor a process; write an alert only when the request names a recurrence or a date with
  a human duty. `NS5_WORKFLOWS_SCHEMA_VERSION_V3` is emitted by the step; the thirteen recorded
  runs stay v2 and replay through `buildNs5WorkflowsArtifact`, as ontology30 did for v2/v3.

## 2026-09-16

- ns5_43 T1: a `crossActorDecide` signal is indexed by the ROOT of an `affects` reference,
  so an act on an embedded child counts for the entity that owns it. Reads both ontology forms.

## 2026-09-12

- G13 form (`-workflows-v2`): process `trigger` (`scheduled` | `event` | `manual`);
  stage `kind` `human` | `mechanical` | `llm` | `wait`; `human` points at a journey
  (no `stepRef`); `mechanical`/`llm` point at an entity with `effect` (same form as
  `act`). One `journeyDecisions[]` row per journey. Time/event phrases are extracted
  in code (`todo|cada|quando|automaticamente|a cada|mensal|diario`, accents folded) and injected as
  data. Normalize drops duplicate `kind`+`journeyRef|entityRef`+`effect` in the same
  process. `trigger.event` is `Entity.transitionId` or `module.eventId` of an inbound event (ns5_31).

## 2026-09-11

- Actors come from `readNs5Actors` (pipeline), not `module.defs.ts`.

## 2026-09-10

- First workflows step of agentNewSolution5: orchestrated processes of human/system/wait tasks
  pointing at existing journeys/steps. Tool `submitNs5Workflows` only when a structural signal
  exists (handoff, foreign-by transition, or cross-actor decide); otherwise persist
  `processes: []` with `noProcessSignal` and no LLM call. Gate: refs, human actorRef, uncovered
  handoff, cycle without wait. v1 form, provisional; align with the production harness (G3c)
  before any executor. A run then stops at `awaitingStep: access60`.

## 2026-11-25 (l4_p4_151)

- `prompt`: removed the sentence that forbade the access key of an outside system as data of the module; where the key lives is the module prompt's choice (owner, 2026-11-25).

## 2026-11-25 (l4_p4_156)

- `prompt` and gate: a `mechanical` or `llm` stage with no `actorRef` that names a transition a journey step of a person already moves is refused (`NS5_WORKFLOWS_TASK_REUSES_PERSON_TRANSITION`); the process names its own transition, which the ontology writes with `by: []`. Without it the whole run died at `finalize80` I2, which has no repair (telegram, first round).

## 2026-11-25 (l4_p4_160)

- `prompt`: one sentence by the `scheduled` trigger: erasing rows after a keeping period is never a process, a stage or a transition; the platform erases them and the ontology step states the period on the table. No gate (one measured failure, telegram first round).

## 2026-11-25 (l4_p4_161)

- The list `## Arrivals from connections` also carries what the systems declared by sibling modules deliver; the prompt says a reaction that is more than recording is a process triggered by the arrival, and that a system this module itself connects to is named `<system>.<operation>`, which the integration step must declare. The gate already accepted a `<system>.<operation>` that is not a catalog connection.
