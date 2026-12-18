# agentImproveSolution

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
