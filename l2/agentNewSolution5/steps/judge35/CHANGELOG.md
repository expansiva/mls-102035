# judge35

## 2026-12-23 (l4_p4_442 s7a)

- Task title is `Journeys · check`. Plan id `judge35` and the step name stay. No other change.

## 2026-12-23 (l4_p4_442 s1)

- A boolean or two-value enum cited by a rule, a process or another record is not a candidate and does not schedule an ontology repair. The open-decide ontology repair stays.

## 2026-12-18 (l4_p4_370 s2b)

- `filledBy` on the field view is `platform`, `module` or legacy `system`. The value is copied as it came. `isWrittenSwitch` skips any mark: a person does not fill it.

## 2026-12-03 (l4_p4_265 s3)

- `failOpenDecide` records `codes` (`NS5_ONTOLOGY_DECIDE_NEEDS_BRANCH`) in `steps.judge35` next to `error`; `Ns5JudgeDecideIssue` and the `fail` action carry them.

## 2026-12-03 (l4_p4_265 s2b)

- An open decide (`NS5_ONTOLOGY_DECIDE_NEEDS_BRANCH`, found by `checkDecideBranching` on the module's journeys and ontology, whatever `openIssues` says) goes to the existing `journeys20` repair with a brief on the decide definition (journey, step, entity), then to the existing ontology repair, within the current caps; with none left the round FAILS with the code and the issue text (the one exception to ns5_66: it is never approved with the decide open). `steps.ontology30.openIssues` is cleared when the check finds nothing. No open decide, no change.

## 2026-12-03 (l4_p4_263 s1)

- `isWrittenSwitch` skips a `filledBy: "system"` column (the field view carries `filledBy`); it is not added to `derivedFields`, the citation corpus stays the calculated fields only.

## 2026-09-20 (ns5_66)

- Additive: the step never fails the run. A malformed verdict, a leftover orphan after repair and a
  missing precondition become `comments[]` (`code` + `message`) on `judge35-draft.json` and
  `normalizations[] { kind: 'judgeComment' }`. Valid verdicts in the same batch still apply. The
  draft is written on every path, including skip. `finalize80` remains the step that fails a broken
  pipeline.

## 2026-09-20 (ns5_65)

- Fourth verdict `switchNeedsLifecycle`: a written boolean or two-value enum on an entity with no
  lifecycle, cited by a rule, a process stage or another entity's derived field, needs a lifecycle
  with a transition in and out. `states` is `[on, off]` in English. One nested `ontology30`
  `parallelEntityStep` (entity feedback) then the existing journeys20 repair. A switch the judge
  does not confirm records `normalizations[] { kind: 'switchKeptAsField' }` and is not repaired.
- Candidates: `writtenSwitch`, keyed `entityId.fieldId`. Match is folded (lowercase, no accent) on
  field id and title against rule id/text, process text and other-entity derived descriptions.
  No citation ⇒ not a candidate.

## 2026-09-19 (ns5_64)

- Third verdict `coveredByAct`: a cited `act` on a related entity is the same human act. `coveredBy`
  is `journeyId.stepId`. The gate names the refusal (`COVERED_BY` / `COVERED_STEP` / `COVERED_ACT` /
  `COVERED_TRANSITION` / `COVERED_LINK` / `COVERED_ACTOR` / `COVERED_KIND`); no silent accept.
  Records `normalizations[] { kind: 'transitionCoveredByAct' }` and does not repair.
- Candidates carry `likelyCoveredBy`: act steps whose `transitionRef` has the same id on a related
  index entity, same actor. Hint only; the judge confirms. Index N:N edges count (not a FK walk).

## 2026-09-19 (ns5_62)

- New step. After `ontology30-done`, before `rules40`/`access60`. Deterministic candidates (human
  transitions no journey or process cites; `decide` origins the module does not cover). Empty list
  approves without an LLM call. One strict-tool verdict per candidate. `missingJourney` repairs
  through the existing `journeys20` repair channel, nested under this step; `transitionUnjustified`
  is a warning and does not delete the transition. Two repair rounds, then a named failure.
