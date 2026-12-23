# finalize80 — integrity oracle, registry, l5, complete

Deterministic. No LLM call. Writes `pipeline/finalize-report.json`, upserts the organization
registry, fills `l5/config.json` and `l5/project.json` with the same E10 publishable helpers
(re-exported from `solution/lib.ts`), marks `pipeline.status: complete`, and writes
`pipeline/runNN_newsolution5.json`. Never dispatches agentChangeBackend or agentMaterializeL2.

## Input

The six approved sources plus `pipeline.json` with `onboarding75: approved`. A step approved with `skipReason` (operation15, review72, assumptions74, onboarding75) adds a warning. So does each finding of review72 that is left (the ones that went to no step, the rejected repairs and the ones assumptions74 says are still open, or every one when the repairs were undone, with the reason), with its refs. The task graph waits for `onboarding75-done` and `assumptions74-done`.

## Output

- `l4/<mod>/pipeline/finalize-report.json` — checks I1-I14, `errors` and `warnings`
- organization `l4/organization/registry.defs.ts` — module block with actors,
  `mdmSubtype <- <mod>.<Entity>` roles, `entities`, outbound `events`
- `l5/config.json` / `l5/project.json` — workspaceDependencies, projects, platform block
  defaults, module listed, `appEnv`/`projectType`/`modules[]` only when absent
- `l4/<mod>/pipeline/pipeline.json` — `status: complete`, `finalize80: approved`
- `l4/<mod>/pipeline/runNN_newsolution5.json` — command, cost sum, verdict, `handoff: never`

I10 asks `solution/entityWriter.ts` who writes an entity (`ns5WriterPlanOfOntology`) and passes `ns5WrittenOutsideJourneys` (process, inbound, serve) into the resolver.

When the run passes, everything in `l4/<mod>/pipeline/` is deleted after the run summary: the report, `pipeline.json` and the run file above do not remain. The `finalize80-done` result keeps the report `warnings`. A failed run keeps the folder, for `/resume`.

## Oracle

| check | meaning | on fail |
|---|---|---|
| I1 | every id ref between sources exists (actor, entity, field, transition, rule, journey). A journey `entity`/`affects` naming an id in `pipeline.json` `ontology30.liftedAggregateEntities` is a `module.details` ref when that map has keys — not an unknown entity | error |
| I2 | an `act` with `effect: 'transition'` must cite a declared `transitionRef` whose `by` includes the journey actor and whose `from` intersects states reachable from source-SCC births (`NS5_FINALIZE_I2_ACT_WITHOUT_TRANSITION`); the same citation + reachability applies to workflow `mechanical`/`llm` stages (`by` is `system`/`time` or the actor). `create` is not an I2 error; `update` with a declared actor transition is a warning. Every `decide` has at least two transitions from the same origin state. Does not apply to a locate→inspect journey. Structural signal for `decide` (`requiresBranching`) comes from ontology30 `collectNs5LifecycleSignal` — do not recompute it here | error (warning does not fail) |
| I3 | every `access.actors` row has at least one journey and one grant | error |
| I4 | every cited `transitions[].ruleRefs` exists in `rules.defs.ts`. An id in a v3 entity `rules` that is neither a platform rule nor in `rules.defs.ts` is the same mistake (`Unknown rule`) | error |
| I5 | every mdm entity has `mdmSubtype`; every non-mdm entity on an `own` grant reaches a `party: person` (`anchorPath(…, 'any')`: a link may be empty); an external actor's `own` through such a link is a warning | error |
| I6 | a `handoff` without a covering human `journeyRef`, or a foreign-by / cross-actor decide with `processes: []`; a `by: system`/`time` transition that is not a mechanical/llm `effect: transition` or `trigger.event` (`NS5_FINALIZE_I6_SYSTEM_TRANSITION_UNOWNED`) | warning |
| I7 | `journeys/*.defs.ts` and `ontology/*.defs.ts` on disk equal the index plus `index.defs.ts` | error (`NS5_FINALIZE_I7_ORPHAN_FILE`) |
| I9 | every `uniqueKeys` fieldId exists on the entity | error (`NS5_FINALIZE_I9`) |
| I10 | written entity is an `act` `entity` or `affects`, or `writer: 'crud'` / `'inbound'`, or written outside journeys (`ns5WrittenOutsideJourneys`: process stage, inbound.writes, serve create/update), or derived `parent`/`attach`; crud has an internal-actor grant; declared inbound needs an arrival source (`inbound.writes` or serve), not a process stage | error (`NS5_FINALIZE_I10`) |
| I11 | inbound event from a sibling (or predicted module) that does not publish it; queues `l4/<target>/tobe/integration/<requestedBy>--<eventId>.defs.ts` | warning (`NS5_FINALIZE_I11_INBOUND_PENDING_IN_SIBLING`) |
| I12 | `outbound.on` is `Entity.transitionId` or `Entity.create` of this module; `plugins.usedBy` is an existing journey.step or process.task; `from: organization` events are in the platform catalog | error (`NS5_FINALIZE_I12`) |

A removed check keeps its number: the others are not renumbered.

After the oracle, the integration fit (`solution/integrationFit.ts`, run by `solution/integrationFitRun.ts`) adds one warning
`NS5_FINALIZE_INTEGRATION_FIT` (check id I11) per need of a sibling arrival that is not met, and writes `pipeline/integrationFit.json`
beside `finalize-report.json`. Met is `ok` (the `from` is published), `fixedValue` (the L1 already writes a value) or `handled`
(`from` "" with `whenMissing`; the report keeps its `how` in `value`). Pending is `noSource`, `notMapped`, `noSystem`, or
`staleSource`: the `from` names a path that the published record does not have, and the warning says the name and the record.
The report asks no module for a field: the one who adjusts is the module that receives. It is only a warning: `finalStatus` still comes from the errors. A module with no sibling relation
gets no new warning and no new file.

Errors fail the run with the report. Warnings only continue.

ontology30 rejects `appendOnly` plus a transition `act` or a `decide` first, with repair. I2 still
fails a `decide` without a branching origin if that shape reaches here; an `update` `act` without
`transitionRef` is a warning, not an error.

## Invariants

- One code per check: `NS5_FINALIZE_I1` ... `NS5_FINALIZE_I6`; I7 uses `NS5_FINALIZE_I7_ORPHAN_FILE`;
  I2 act-without-transition uses `NS5_FINALIZE_I2_ACT_WITHOUT_TRANSITION`;
  possible missing `transitionRef` uses `NS5_FINALIZE_I2_POSSIBLE_MISSING_TRANSITION_REF`;
  I6 unowned system/time transition uses `NS5_FINALIZE_I6_SYSTEM_TRANSITION_UNOWNED`;
  I9 uses `NS5_FINALIZE_I9`;
  I10 uses `NS5_FINALIZE_I10`; I11 uses `NS5_FINALIZE_I11_INBOUND_PENDING_IN_SIBLING`; I12 uses `NS5_FINALIZE_I12`.
- An LLM reply on this step fails (`finalize80 is deterministic`).
- Status updates use `cleaner: input_output`.
- Converted ce02 / ce05 fixtures: comandaRestaurante5 and ordenServicio5 pass I1-I10
  with no warnings when disk matches the index. I10 counts `affects` as a writer
  (`ItemCardapio`, `Presupuesto`).
- p4_20: before the oracle, every writing step must have recorded a clean Studio compile (`steps.<step>.compile.status === 'clean'`); `unavailable` (no compile capability) or no record fails the step. `runNN_newsolution5.json` `counts.compile` holds the status and file count per step.
- p4_21: `gate.ts`, `contracts.ts` moved to `solution/gates/finalize80/` (pure normalize/validate, used outside the agent; `mls-base/skills/agentCodeIsPrivate.md`). Dated reexport left at the old path of `gate.ts`, `contracts.ts` for consumers of another owner (newRelease, agentReviewSolution); delete it when they switch.
