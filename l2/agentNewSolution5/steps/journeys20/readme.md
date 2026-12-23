# journeys20 — business journeys only

One LLM call with tool `submitNs5Journeys`. Writes `l4/<mod>/journeys/<journeyId>.defs.ts` and
`journeys/index.defs.ts`. Clarification is reserved and has no screen; `/fast` auto-approves.

## Input

- The original request (`sourcePrompt`)
- Actors from `module.defs.ts` (`actorId`, `kind`, `origin`, `title`, `description`)

## Output

`Ns5JourneyArtifact` per journey: `business` (actor, entry, steps with `affects`, decide, outcome),
with no `businessHash` (legacy field, not written). Index: order plus `systemDecisions`. No `useRules`, no `featureRefs`, no
`resolution`/`realization`.

## Journeys with `group`

This step writes business journeys only. A later step writes the ones with `group` (the settings of
`ontology30`). In a repair (`steps.journeys20` already `approved`: `judge35`, `review72` and their
transport and gate retries) they are not in the draft, the gate or the answer; their files are not
written, and their index lines are kept as they were, after the business ones. A journey answered under
one of their ids is left out. In a first run nothing is kept, so what an earlier run left is removed.

## Invariants

- `actorRef` is an actor from `module.defs.ts`. Ids are unique lowerCamel.
- A journey of only `locate`/`inspect` is valid (consultation). `act`/`decide` only
  when the request names a change or a human choice.
- `affects` is only on `act`, does not repeat `entity`, has no duplicates (normalize removes what breaks this, and the action fields of an `explain` step, and records it). An entry is an
  entity id, or a path into an embedded child of one (`PedidoCompra.details.itens`, ns5_43 T1):
  the root is normalised to PascalCase, the path segments are kept as written.
- An `act` declares `effect`: `create` (new record), `transition` (names `transitionRef`)
  or `update` (edits fields). Missing `effect` is `NS5_JOURNEY_ACT_EFFECT_REQUIRED`.
  `transitionRef` without `effect: 'transition'` is dropped (`normalizations[]`);
  `effect: 'transition'` without `transitionRef` is `NS5_JOURNEY_TRANSITION_REF_REQUIRED`.
  Either field on a non-act is `NS5_JOURNEY_ACT_EFFECT_KIND`.
- `handoffTo` is an actor id and only on `handoff`.
- A step's `title` is the short on-screen name (2 to 6 words); `description` explains
  the step in a sentence. Both are prompted and schema-described (ns5_71).
- Twin journeys (same actor, same set of `kind:entity`) fail the gate.
- After the gate: inferred `external` actor without an exclusive step is dropped from
  `module.defs.ts` and recorded as `dropInferredActor<Actor>`. `kind: system` stays.
- A module with no `decide` step is valid; the count is stored on the pipeline step.
- p4_20: after writing, every `journeys/<journeyId>.defs.ts` and `journeys/index.defs.ts` go through the Studio compiler (`helpers/ns5Compile.ts`, never a disk tsc). Diagnostics go to this step's repair as `gateFeedback`, same budget as the gate; past it the step is `failed` with the error. `steps.journeys20.compile` records `clean`/`errors`/`unavailable` and the file count; `unavailable` (no `mls.l2.typescript`) is a state, never clean.

## Known traps

- A confirmation is not a `decide`. Do not add prompt examples to fight invented decides — the
  gate does not require a decide.
- Entity names here are UpperCamel text. ontology30 is the step that must declare them.
- `handoffTo` is only on `kind: handoff`. The model copies `actorRef` onto every step as a
  "who does this" label (measured: 17/17 non-handoff steps, 3 calls, after an explicit omit
  prompt plus named `gateFeedback`). Normalize drops the field unless `kind === 'handoff'`
  before the gate — same class as module10 overwriting `schemaVersion`/`sourcePrompt`. Schema
  `if/then` was not used: `x-tool-strict` would reject the whole tool call and leave the
  repair path. The gate still fails a `handoff` step that lacks `handoffTo` or names an unknown
  actor.
- p4_21: `gate.ts`, `contracts.ts` moved to `solution/gates/journeys20/` (pure normalize/validate, used outside the agent; `mls-base/skills/agentCodeIsPrivate.md`). The LLM tool (buildNs5JourneysTool) stayed in the agent: it moved, body unchanged, to `agentNs5Journeys.ts`. Dated reexport left at the old path of `gate.ts`, `contracts.ts` for consumers of another owner (newRelease, agentReviewSolution); delete it when they switch.

- l4_p4_125: what an administrator gives to connect the module to a system outside the app (where it is, the key, a secret agreed with it) is neither a journey nor an entity of the module; the platform keeps it (`integration70` declares it in `externalSystems.settings`). Intent in `prompt.md`, no gate.

- l4_p4_126: what an administrator gives to connect the module to a system outside the app is neither a journey, an entity, a field, a rule, a permission nor a process of the module; the platform keeps it (`integration70` declares it in `externalSystems.settings`). One sentence in `prompt.md`, no gate.
