# agentImproveSolution

## 2026-12-31 (l4_p4_510 s1)

- `schemas/suggestions.schema.json` no longer sends `maxItems`. The prompt and the description still ask for at most 10. The reader keeps an 11th suggestion.

## 2026-12-30 (l4_p4_502 s3)

- `notes` mode reads the layer notebooks only. It no longer reads the `notes` of the two `tobe_` files, and `write40` no longer marks a plan note. `listImproveNotes` takes the notebooks and the revision. `PlanNote` no longer has `readByImprove`. The `notes25` prompt no longer says a note can come from the plan. No schema or gate changed.

## 2026-12-29 (l4_p4_489 s1)

- `practices/identityDocument.md` leaves and `practices/normalizedValue.md` enters: the form of each value people type, documents and contacts included.
- `notes25` prompt: how a list is ordered and filtered is screen work unless the request or the L4 says it; `change` takes no value that only a note brings; the notes of a current suggestion are one subject that repeats everything it says; a contradiction inside the L4 is a `must` too.
- `schemas/notes.schema.json`: the descriptions of `requestQuote`, `change` and `priority` say the same. No code changed.

## 2026-12-29 (l4_p4_484 s2)

- With no Must, `write40` of a module with the four plan files removes `pipeline/improve/` and does not copy the receipt to `releases/`. A repeated step that already has `write40-done`, and no receipt on disk, completes and writes nothing. An old `releases/improve-<n>.json` is left as it is. No prompt, schema or gate changed.

## 2026-12-29 (l4_p4_484 s1)

- `practices27` prompt: when a practice fits, `effect` shows one example of a chosen format, and `change` adds the new rules beside the ones the module already has. No schema or practice file changed.

## 2026-12-29 (l4_p4_480 s2)

- `practices/identityDocument.md`: the document type comes from the list shared by the project.

## 2026-12-29 (l4_p4_479 s1)

- Three practices in `practices/`: `identityDocument`, `generatedNumber` and `reversalLimit`, in the same form as `storedBalance`. No code, prompt or schema changed.

## 2026-12-26 (l4_p4_472 s2)

- `practices` mode records in `write40` like the ideas mode. Each practice that fits becomes one suggestion keyed by its name, `basis: idea`, priority always `could` (never a Must and never in the automatic request). The receipt gains `practices` (every answer, with reason and evidence, and the trace lines; `producer` is `practices27`). Research and the other steps' calls stay empty. A practice that does not fit leaves the list as it is. A dismissed key stays dismissed. A missing answer, or a fit with an empty title, today, matters or change, fails the step and writes nothing.

## 2026-12-25 (l4_p4_465 s1)

- `notes` mode also reads the `notes` of the two `tobe_` of a module with the four plan files (`PF:n<i>`, `PB:n<i>`), and, after recording the suggestions, `write40` deletes the notebooks and marks each plan note it read with `PlanNote.readByImprove`, which is not read again. The plan notes leave when the version is closed. A changed file keeps everything. `context10` keeps a mark of the text of each plan note.
- The `notes25` prompt says the notes also come from the plan. No schema or gate changed.

## 2026-12-24 (l4_p4_451 s3)

- Texts only: `readme.md` (code contract) and `skill/README.md` (what the agent is) start with Module Continuous Evolution ; detail that was in both stays in one and the other points to it. No code, prompt or schema changed.

## 2026-12-24 (l4_p4_450 s3)

- With no Must, `write40` of a module with the four plan files copies the receipt to `releases/improve-<n>.json` and
  removes `pipeline/improve/`. No prompt, schema or gate changed.

## 2026-12-24 (l4_p4_449)

- A suggestion born from notes keeps `origins` (layer and `where` of each note, without repetition) in the L4 list, for the L1 New Release. Ideas mode has none; a list without the field reads and writes as before. No prompt and no format version changed.

## 2026-12-24 (l4_p4_447)

- The layer notebook is `l<layer>/<module>/improve.defs.ts` (before: a JSON under the layer's `pipeline/`). A data file with no import and no `.ts` next to it, written by each layer and read by this agent. The old file is not read or migrated.
- `write40` in `notes` mode deletes the two notebooks, after checking that the L4 list holds what the run recorded and that they still hold the notes of the receipt.
- The module layers seal (`solution/candidate/moduleLayers.ts`) leaves the notebooks out.

## 2026-12-22 (l4_p4_417, planner's review)

- `research20` reads the module's later requests right after the original one, under `## Later requests`. A module without them sends the same prompt.

## 2026-12-22 (l4_p4_417 s1)

- The context carries the module's later requests (`laterRequests`) right after `sourcePrompt`, under `## Later requests`, and the module object goes without them. An `l4Quote` is not looked up in them.

## 2026-12-22 (l4_p4_412)

- `notes25` prompt: when two passages of the L4 disagree, the one that stays is the closest to the request; a limit the request does not state does not win over what it allows.

## 2026-12-22 (l4_p4_408)

- `improveAutomaticEligibleIds`: a `must` with no report (the agent's own) is now eligible; one with reports still needs all of them `moduleGap` + `verified`. So `<runId>.request.txt` carries the agent's Musts.
- `@@agentNewReleasePrompt {"moduleName","improve":"must"}` takes every eligible Must of the current base, once per module (`selected` entries with origin `automatic`).

## 2026-12-22 (l4_p4_407)

- New mode: `{"moduleName","mode":"notes"}` runs `context10 → notes25 → write40`. `notes25` brings the L1 and L2 notebooks together by subject, measures them against the L4 and the request and reviews the open suggestions; it adds no subject of its own. Code guarantees and one repair in `steps/notes25/subjects.ts`; what still fails becomes a `could`.
- `write40` in `notes` mode records from the receipt, which gained `notes` (the origin of each suggestion). A suggestion with any history entry is left alone.
- A review of an open suggestion changes the suggestion only (`applyImproveReview` in `solution/improve/model.ts`, `writeImproveReviews` in `store.ts`): the report keeps what the layer wrote. The `write40` trace names the subjects that fell on an already decided suggestion.
- One definition of `must` in both modes: something the person asked for in the request does not work, or comes out wrong, without the change. In `moscow30` only `basis: request`; `essential` is at most `should`.
- Context: journeys go whole (`journeyId` and `business`), no longer as `kind:entity:effect`.
- `docs/flow.json` v5.

## 2026-12-18 (l4_p4_371 s3)

- The suggestions tool asks for `key` (lowerCamel, unique in the round). `write40` records that key as `ideaKey`. The context shows one line per stored suggestion: key, title, priority, status. The prompt tells the model to reuse the key, to skip `dismissed` and `implemented`, and that an open theme may change priority.

## 2026-12-18 (l4_p4_371 s2)

- `write40/record.ts`: each item of the analysis is recorded as a suggestion through `upsertIdea`, with `priority`, `basis`, `proposedChange` and the receipt; no `unclassified` report is created any more. `ideaKey` is derived from the title until the tool asks for `key`.
- `solution/improve`: `ImproveSuggestion` and `ImproveContribution` carry an optional `basis` (`request`, `essential`, `idea`); an older file without it is still read.

## 2026-12-13 (l4_p4_359 s1)

- `write40` writes `<runId>.request.txt` from `improve.defs.ts` after consolidation: eligible Musts of
  the current revision (`improveAutomaticEligibleIds` + `baseRevision`), one `- <proposedChange>` line
  each. Model observations stay out. Empty proposed change fails the step. No eligible line keeps 0 bytes.
  A non-empty file of the same run is kept. Historical receipts without consolidation stay untouched.

## 2026-12-03 (l4_p4_267 s4)

- `readme.md` and `CHANGELOG.md`: invocation, the five steps, models, schema, files written, runId, the known risks of the proof with a model, and the proof without a model (focal tests, l2 suite equal to the baseline, NS5 replay intact, tsc, diff only in this folder).

## 2026-12-03 (l4_p4_267 s3)

- `steps/write40/`: new step, no model. Writes `l4/<mod>/pipeline/improve/<runId>.json` (direction, user language, model trace lines, web flags, the whole list) and `<runId>.request.txt` (the Must items only, one line each; empty when there is no Must). The agent does not call the New Release.
- `runId` from the task id (or `message.orderAt`); no random id.
- `moscow30` plants `write40` once the answer reads as a list of suggestions.
- `docs/flow.json` v3.

## 2026-12-03 (l4_p4_267 s2, review)

- `moscow30`: no checks in code and no repair (judge by the result). Removed `IMPROVE_TOO_MANY`, `IMPROVE_QUOTE`, `IMPROVE_MUST_BASIS`, `IMPROVE_UNREADABLE`, `moscow30-repair-N` and `helpers/retryStep.ts`.
- `schemas/suggestions.schema.json`: `maxItems: 10` on `suggestions` (the only limit). Probe: `toStrictToolParameters` and `toAnthropicStrictToolParameters` keep it.
- `steps/moscow30/prompt.md`: one sentence, a Must only comes from the request or is essential.
- `docs/flow.json` v4.

## 2026-12-03 (l4_p4_267 s2)

- `steps/research20/`: alias `reasoning_max`, `<!-- x-web-search: true -->`, no tool; the answer is `{"type":"flexible","result":"<notes>","webUsed":true|false}`. The `research20-done` anchor keeps `web.requested` (trace) and `web.usedReportedByModel` (the model's own statement), and the model trace lines.
- `steps/moscow30/`: alias `reasoning_max`, tool `submitImproveSuggestions`, `x-tool-strict`; context built again by `buildImproveContext`.
- `schemas/suggestions.schema.json`, `helpers/intents.ts`, `helpers/trace.ts`, `fixtures/answers/`, `promptMarkers.test.ts`.
- `docs/flow.json` v2.

## 2026-12-03 (l4_p4_267 s1)

- New agent `@@agentImproveSolution {"moduleName","direction"}`: `entry10` (invocation and module exist) and `context10` (context built in code, size recorded; the whole L4 artifacts plus the journeys as a summary; entities also summarized above 600,000 characters).
- `helpers/invocation.ts`, `helpers/artifacts.ts`, `helpers/context.ts`; fixture copied from a generated module for the tests.
- No shared file changed: the agent list loads any `agent*.ts` that exports `createAgent`.
- `docs/flow.json` v1.
