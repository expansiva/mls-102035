# journeys20

## 2026-12-23 (l4_p4_443)

- A repair that runs once `journeys20` is approved (`judge35`, `review72`, their retries) leaves the journeys with `group` out of the call: their files and index lines stay as they are, after the business ones. An answer under one of their ids is not written. Before, the `judge35` repair removed the settings journeys and the `review72` repair dropped their `group` and `tables`.

## 2026-12-23 (l4_p4_442 s4)

- `prompt.md` is again the text of `f928922b`.

## 2026-12-23 (l4_p4_427)

- `prompt`: the way out of a record opened by mistake says what happens when it already has something in it.

## 2026-12-23 (l4_p4_425 s3)

- Normalize removes what a step cannot carry and records it (`dropStepField`): `effect`, `transitionRef`, `handoffTo` and `affects` of an `explain` step, `affects` of a step that is not `act`, and an `affects` entry that repeats the step entity. The gate still refuses a file that carries them.

## 2026-12-23 (l4_p4_425 s2)

- `reviewJourneys: []` on the prompt is a repair that only adds journeys (an actor with none): every journey on disk stays.

## 2026-12-03 (l4_p4_265 s3)

- A step that fails on a gate after the last repair records `codes` (the codes of the error issues that rejected it, once each) in its `pipeline.json` state next to `error`; the message is unchanged. The compile failure and any failure with no check behind it record no `codes`.

## 2026-12-03 (l4_p4_265 s0)

- `prompt`: the id sentence is the one of ontology30 `promptEntity`.

## 2026-12-03 (l4_p4_261 s3)

- `prompt`: `decide` is now a choice by a person that leads to different paths, each outcome a different transition of the entity (choosing a value and following the same path is `act` with `effect: update`); the parenthetical list of example choices is removed. Added the suggestion that ids are best in English.

## 2026-11-19 (l4_p4_126)

- `prompt`: the same sentence in every step that writes a journey, an entity, a field, a rule, a permission or a process: what an administrator gives to connect the module to a system outside the app is none of them; the platform keeps it and has the screen. Intent only, no gate. `integration70` declares it in `externalSystems.settings`; `module10` and `judge35` write none of those and do not carry it.


## 2026-11-19 (l4_p4_125)

- `prompt.md`: what an administrator gives to connect the module to a system outside the app (where it is, the key that gives access, a secret agreed with it) is not a journey of the module; the platform keeps it and has the screen. Intent only, no gate.

## 2026-10-02 (p4_21)

- p4_21: `gate.ts`, `contracts.ts` moved to `solution/gates/journeys20/` (pure normalize/validate, used outside the agent; `mls-base/skills/agentCodeIsPrivate.md`). The LLM tool (buildNs5JourneysTool) stayed in the agent: it moved, body unchanged, to `agentNs5Journeys.ts`. Dated reexport left at the old path of `gate.ts`, `contracts.ts` for consumers of another owner (newRelease, agentReviewSolution); delete it when they switch.

## 2026-09-29 (p4_20)

- The Studio compiler is the last gate: every `journeys/<journeyId>.defs.ts` and `journeys/index.defs.ts` are compiled after writing; errors go to the repair (same budget), never approved; `steps.journeys20.compile` records the result for finalize80.

## 2026-09-28 (p4_16)

- title wording no longer says verb + object: in controleEstoque it split the register step into a `decide` (finalize I2, 2/2 runs); without it the run passed (A/B).

## 2026-09-27 (ns5_71)

- Prompt §Steps now says what a step's `title` is (short on-screen label) and `journey.schema.json`
  `$defs.step.title` gets a matching `description`; the model was filling the required field with
  a placeholder ("x") because neither named it.

## 2026-09-19 (ns5_62)

- Nested repair from `judge35` does not emit a second `journeys20-done` when that planId already
  exists in the task. Persist is unchanged. No new gate and no new prompt phrase.

## 2026-09-16

- ns5_43 T1: an `affects` entry is an entity id OR a path into an embedded child of one
  (`PedidoCompra.details.itens`). The root is normalised to PascalCase, the path segments
  are kept verbatim. `NS5_JOURNEY_STEP_AFFECTS_ID` and `journey.schema.json` accept the path.

## 2026-09-12

- An `act` declares `effect`: `create` | `update` | `transition` (required; not derived).
  `transitionRef` only with `effect: 'transition'`; leftover refs are dropped and
  recorded on `draft.normalizations[]` and `pipeline.json` `journeys20.normalizations[]`.
  `creates` / `NS5_JOURNEY_ACT_INTENT_BOTH` are gone.
  Gate: `NS5_JOURNEY_ACT_EFFECT_REQUIRED` / `NS5_JOURNEY_TRANSITION_REF_REQUIRED`.

## 2026-09-11

- Inferred-actor drop writes `droppedActors` on `pipeline.json` `journeys20` and
  no longer rewrites `module.defs.ts`. Actors are read via `readNs5Actors`.
- System prompt prepends `skills/mdm.md` (same `composeNs5SystemPrompt` as
  module10/ontology30/access60). Skill § Identity and login: registering a
  login person is an `act`; the platform invites; no invite/verify-email step.
- A journey of only `locate`/`inspect` is valid. The ≥1 `act|decide` gate
  (`NS5_JOURNEY_ACT_OR_DECIDE`) is gone; it had no business basis (G15). Fixture:
  `consultarMisOrdenes` without the fabricated `act`.
- After writing `journeys/index.defs.ts`, remove every `journeys/*.defs.ts` whose id is not
  in the index. Draft records `removedOrphans[]`. Closes the class where a new id set left
  previous files on disk (Q1 / ns5_11).

## 2026-09-10

- Normalize drops `handoffTo` unless `kind === 'handoff'` (prompt + named `gateFeedback` did not
  stop the model filling the field as a self-label: 17/17 x 3). Schema `if/then` not used:
  `x-tool-strict` would reject the batch and leave the repair path. Gate still requires a valid
  `handoffTo` on a real handoff. Fixture: live `comandaRestaurante5` self-label payload.
- Prompt omits `handoffTo` except on `kind: handoff` (structural counter-example with placeholders).
  `NS5_JOURNEY_HANDOFF_TO_KIND` names the `stepId` and says `remove the field`; formatted feedback
  includes the path. Gate unchanged. `MAX_REPAIRS` stays 2.
- First journeys step of agentNewSolution5: business only, `affects`, `decide`, mechanical drop of
  inferred external actors without an exclusive step. Tool `submitNs5Journeys`, gate, repair <= 2,
  persist `journeys/*.defs.ts` and `journeys/index.defs.ts`. A run then stops at
  `awaitingStep: ontology30`.

## 2026-11-25 (l4_p4_151)

- `prompt`: removed the sentence that forbade the access key of an outside system as data of the module; where the key lives is the module prompt's choice (owner, 2026-11-25).
