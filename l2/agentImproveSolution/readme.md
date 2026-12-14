# agentImproveSolution

Reads a generated module, researches what market systems of its kind usually have, and suggests
improvements to the module's L4 with a MoSCoW priority. It only writes the analysis and the text of a
New Release request that carries the Must items. It never changes the L4 and never calls the New
Release: sending the request is a separate `send`, which makes its own task.

## Command

```
@@agentImproveSolution {"moduleName":"<mod>","direction":"<optional text>"}
```

- The project comes from `mls.actualProject`.
- `moduleName` is lowerCamel. `direction` is optional (at most 2000 characters); missing or blank means
  "make the module complete". Any other key is refused.
- The agent reads the canonical `l4/<mod>/` folder, never `tobe/plan`.

## Steps

`docs/flow.json` is the contract. One folder per step in `steps/`.

| Step | Model | What it does |
|---|---|---|
| `entry10` | none | Checks the invocation and that `module.defs.ts` exists. Reads only. |
| `context10` | none | Builds the analysis context in code and records its size. Plants `research20`. |
| `research20` | `reasoning_max`, web search asked | Short working notes (English, no product, brand or company name) on what market systems of this kind have that matters for the request. |
| `moscow30` | `reasoning_max`, tool `submitImproveSuggestions`, strict | Compares request, market notes and module; returns at most 10 suggestions. |
| `write40` | none | Writes the two files of the run and consolidates the run's observations into `improve.defs.ts`; plants nothing else. |

### Context (context10)

Whole: `sourcePrompt` and `userLanguage` (request), module, ontology index and entities, rules, access,
workflows, integration. Journeys go as a summary made by code: `journeyId`, `actorRef`, `goal` and
steps as `kind:entity:effect` (the effect segment is empty when the step has none). Above 600,000
characters the entities also become a summary (`entityId`, `title`, first-level field ids); nothing
else is cut.

The task record keeps only the measure (characters, limit, counts, characters per part), because the
context can pass the size limit of one stored item. `moscow30` builds the context again with the same
function (`buildImproveContext`) from the same canonical files.

### Models

- Alias `reasoning_max` in both model steps. The alias is not listed in the model types skill and, at
  the time of writing, falls back to another model on the platform; the model that answered is
  recorded per call (see Trace).
- `research20` carries `<!-- x-web-search: true -->`. It has no tool, so the call goes out with
  `json_object` and the prompt asks for `{"type":"flexible","result":"<notes>","webUsed":true|false}`.
- The platform has no signal that a search was used. collab-messages writes the trace line
  `x-web-search: requested`; collab-llm turns the search on only when the model of the alias supports
  it and says nothing when it does not. So the agent keeps what was requested (from the trace) and
  `webUsed` as the model stated it about its own answer (`null` when it said nothing). Nothing else is
  claimed about web use.
- `moscow30` receives the request, the direction, the research text and the context. Titles, values
  and changes come out in the `userLanguage` of the module; ids stay as in the context.

### Suggestions (moscow30)

Tool `submitImproveSuggestions`, schema `schemas/suggestions.schema.json` (wrapper
`{"type":"flexible","result":{"suggestions":[...]}}`), `additionalProperties: false`, every field
required, no `$defs` or `$id`, and `maxItems: 10` on the list. Each item:

- `priority`: `must` | `should` | `could` | `wont`
- `title`
- `value`: `gain`, `who`, `example`
- `basis`: `request` (the request asks and the module lacks it) | `essential` | `idea`
- `requestQuote`: the passage of the request, empty when `basis` is not `request`
- `change`: what enters the L4, in one or two sentences

There are no checks in code and no repair (decision of 2026-12-03: judge by the result in a module):

- The limit of 10 is only the schema.
- `requestQuote` is only a field; it is not compared with the request.
- "A must only comes from the request or is essential" is one sentence of the prompt.
- An answer that is not a list of suggestions (wrong object, enum or text type) fails the step with a
  plain message and writes nothing. An empty list is a valid answer.

### Files written (write40)

Both go to `l4/<mod>/pipeline/improve/`, the canonical folder. Besides them, `write40` records the run's observations in `l4/<mod>/improve.defs.ts` through `writeImproveContribution`.

- `<runId>.json`: `schemaVersion`, `runId`, `moduleName`, `direction`, `userLanguage`, `modelCalls`
  (trace lines of the two model steps: provider, model, alias, fallback), `web`
  (`requested`, `usedReportedByModel`) and the whole list in the order the model gave.
- `<runId>.request.txt`: after the run is consolidated into `improve.defs.ts`, one line per
  automatic-eligible Must of the current revision, in file order: `- <proposedChange>` (line breaks
  become spaces, same as `solution/improve/request.ts`). Eligibility is `improveAutomaticEligibleIds`
  (must, not dismissed or implemented, every report `moduleGap` + `verified`). The model list does
  not choose the lines: a measured report from another producer is enough, and a model Must without
  that proof stays out. Observations of the run stay `unclassified`/`notMeasured` and never enter.
  An eligible suggestion with an empty proposed change fails the step. **No eligible line: the file
  is empty (0 bytes)**. A replay of the same task keeps a non-empty file. A receipt without
  consolidation leaves the historical bytes untouched. The `.json` is written anyway.

`runId` is the id of the task (`task/#<id>` without the prefix, only `[A-Za-z0-9]`, prefixed by `r`,
at most 64 characters); without a task it uses `message.orderAt` cleaned the same way; without both
the step fails (no random id). A send is a task, so the id is unique per run; running the same task
again overwrites only these two files. The `write40-done` anchor and the trace line repeat the runId
and the two paths.

### Trace

The cleaner `input_output` removes the model trace of a completed step, so `research20-done` and
`moscow30-done` keep the trace lines (provider, model, alias, fallback, without the user id) in
`calls`.

## Sending the Must items

The agent does not send anything. To implement the Must items, read `<runId>.request.txt` (the eligible
measured gaps of the current `improve.defs.ts`, not the model list) and send it as the `request` of
`@@agentNewReleasePrompt {"moduleName":"<mod>","request":"..."}` in its own task.
An empty file means there is nothing to send.

## Known risks (for the proof with a model, s5)

- **Compound extension.** `<runId>.request.txt` has a dot in the file extension (like `.defs.ts`).
  `assertShortName` of `solution/fs.ts` forbids a dot in the short name, and the tests with the fake
  host accept the name, but nobody has shown that the real stor accepts an unknown compound extension
  at level 4. If it refuses, the fallback is `<runId>-request.txt`.
- **Empty file.** The real stor writing a 0-byte file is also unproven. The real `writeText` creates the
  file and then sets it again (two writes per new file).
- **Alias.** `reasoning_max` currently falls back to another model; confirm in the first call which
  model answers and that it accepts tools.
- **`json_object` with web.** `research20` sends `response_format json_object` together with the web
  search. No one has checked that every provider accepts the pair.
- **`maxItems` in strict mode.** The schema passes `toStrictToolParameters` and
  `toAnthropicStrictToolParameters` with `maxItems: 10` intact and the real validator of the proxy
  refuses 11 items, but acceptance by the real provider was not measured. collab-llm retries without
  strict when a provider answers 400 about the schema.
- **Inflation or an invented Must.** With no gate, only the result shows it; if it happens, the check
  is decided with the case in hand.

## Tests

Focal tests per step and per helper, with answers written by hand in `fixtures/answers/` and a module
copied into `fixtures/` (only here and in tests). `promptMarkers.test.ts` checks that the prompts carry
no module example and no product or company name. Run through the monorepo runner:
`node scripts/run-tests.mjs 102035 l2`.

## Notes

- `loadImproveArtifacts` resembles `loadNrpArtifacts` of `agentNewReleasePrompt`; it is not imported
  because an agent never imports another agent's folder (`agentPrivateImports.test.ts`). If both are
  unified, the owner moves the loader to `l2/helpers`.
- The prompts are in English; the text a person reads comes out in the `userLanguage` of the module.
- No example module, product or company in prompts or schema.
