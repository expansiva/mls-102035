# agentImproveSolution

The agent of **Module Continuous Evolution**. While a module is built, each layer decides what the L4
left vague and writes it down. Improve brings those notes together, measures them against the L4 and
builds the list. Only what is mandatory (`must`) may go in without a person choosing it, once per
module; the rest waits for the person. That is `notes` mode. The ideas mode, where a person asks for
suggestions (market research), is the other way in. `practices` mode says which practices in
`practices/` would make a working module better. Each `.md` file in that folder is one practice in
use; no other text lives there. A practice is never mandatory.

This file is the contract for whoever changes the code. What the agent is, its concepts (`must`,
automatic-eligible, notebook, history) and how the Must items are sent are in
[`skill/README.md`](skill/README.md) (Portuguese).

The agent never changes the module definition and never calls the New Release. It writes under
`l4/<mod>/` (the run files and the list in `improve.defs.ts`), and it deletes the layer notebooks and,
with no Must, `pipeline/improve/`.

## Command

```
@@agentImproveSolution {"moduleName":"<mod>","mode":"notes"}
@@agentImproveSolution {"moduleName":"<mod>","mode":"practices"}
@@agentImproveSolution {"moduleName":"<mod>","direction":"<optional text>"}
```

- The project comes from `mls.actualProject`.
- `moduleName` is lowerCamel. Without `mode` the run looks for ideas: `direction` is optional (at most
  2000 characters); missing or blank means "make the module complete".
- `mode` accepts only `notes` or `practices`, and `direction` is refused with it. The mode is never
  guessed from a missing direction. Any unknown key is refused.
- The agent reads the canonical `l4/<mod>/` folder, never `tobe/plan`.

## Steps

`docs/flow.json` is the contract. One folder per step in `steps/`.

| Step | Mode | Model | What it does |
|---|---|---|---|
| `entry10` | all | none | Checks the invocation and that `module.defs.ts` exists. Reads only. |
| `context10` | all | none | Builds the analysis context in code and records its size. Plants `research20`, `notes25` in `notes` mode, or `practices27` in `practices` mode. |
| `research20` | ideas | `reasoning_max`, web search asked | Short working notes (English, no product, brand or company name) on what market systems of this kind have that matters for the request. It reads the original request, the later ones of the module (`laterRequests`, the latest wins) and the direction. |
| `moscow30` | ideas | `reasoning_max`, tool `submitImproveSuggestions`, strict | Compares request, market notes and module; returns at most 10 suggestions. |
| `notes25` | notes | `reasoning_max`, tool `submitImproveNotes`, strict | Brings the layer notes together by subject, measures them against the L4 and the request, and reviews the open suggestions. |
| `practices27` | practices | `reasoning_max`, tool `submitImprovePractices`, strict | Reads the L4 against the `.md` files in `practices/` and says which fit. Each file there is one practice in use. One call, no repair. |
| `write40` | all | none | Writes the two files of the run and the run's suggestions in `improve.defs.ts`; in `notes` mode deletes the notebooks; in `practices` mode records each fit as a `could`; with no Must may close the run. Plants no further step. |

### Context (context10)

Whole: `sourcePrompt` and `userLanguage` (request), the later requests of the module right after it
(`laterRequests`, the latest wins), module, ontology index and entities, rules, access,
workflows, integration and journeys (`journeyId` and the whole `business` part, with the text of the
steps and of the outcome). When the module has them, also the stored reports, suggestions and history.
Above 600,000 characters the entities become a summary (`entityId`, `title`, first-level field ids);
nothing else is cut.

The task record keeps only the measure (characters, limit, counts, characters per part), because the
context can pass the size limit of one stored item. `moscow30` and `notes25` build the context again
with the same function (`buildImproveContext`) from the same canonical files.

### Models

- Alias `reasoning_max` in every model step. The alias is not listed in the model types skill and, at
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

### Must

The definition for both modes is stated in [`skill/README.md`](skill/README.md); in `notes` mode a
contradiction inside the L4 is a `must` too. It is in the prompts and in the schema descriptions; no
code checks it.

### Suggestions (moscow30)

Tool `submitImproveSuggestions`, schema `schemas/suggestions.schema.json` (wrapper
`{"type":"flexible","result":{"suggestions":[...]}}`), `additionalProperties: false`, every field
required, no `$defs` or `$id`, and `maxItems: 10` on the list. Each item:

- `key`: the theme in lowerCamel, unique in the round, the same across rounds
- `priority`: `must` | `should` | `could` | `wont`
- `title`
- `value`: `gain`, `who`, `example`
- `basis`: `request` (the request asks and the module lacks it) | `essential` | `idea`
- `requestQuote`: the passage of the request, empty when `basis` is not `request`
- `change`: what enters the L4, in one or two sentences

There are no checks in code and no repair (decision of 2026-12-03: judge by the result in a module):

- The limit of 10 is only the schema.
- `requestQuote` is only a field; it is not compared with the request.
- "A must has basis `request`; `essential` is at most `should`" is only the prompt and the schema.
- An answer that is not a list of suggestions (wrong object, enum or text type) fails the step with a
  plain message and writes nothing. An empty list is a valid answer.

### Layer notes (notes25)

- Each layer writes its own `l<layer>/<mod>/improve.defs.ts` (`solution/improve/notes.ts`): a data
  file with no import and no `.ts` next to it. This agent brings them together and deletes them in
  `write40`. Notes with `importance: none` are not sent. A notebook that exists and
  cannot be read fails the run, with its path.
- A module with the four plan files also brings the `notes` of `l4/<mod>/tobe_frontend_web.json` and
  `tobe_backend.json`, as `PF:n<i>` and `PB:n<i>` (`i` = position in the file, from 1), with `where` = the
  `item` of the note or the file name. A note marked `readByImprove` is not read again. They count as written for the current L4, have no `origins`, and the
  key of one that becomes a `could` by code also carries its text. A `tobe_` that cannot be read fails the run.
- The model is called only when there is a note to bring or an open suggestion to review (proposed,
  not `wont`, no history entry). Otherwise the run ends with an empty result.
- Tool `submitImproveNotes`, schema `schemas/notes.schema.json`: `subjects` (note ids, quotes, reason,
  outcome `alreadyInL4` | `notL4` | `suggestion`, key, title, motivation, change, priority) and
  `reviewed` (id, reason, stands, priority).
- Code guarantees (`steps/notes25/subjects.ts`): every note goes out in a subject; an `alreadyInL4`
  quote is a passage of the L4 sent; a suggestion is complete; no suggestion without a note behind it.
  One repair turn; what still fails becomes a `could` with the text of the note, never a `must`.
- The step writes no file: the result stays in the `notes25-done` anchor.

### Notebooks deleted and plan notes marked (write40, `notes` mode only)

After the list and the request are written, `write40` rereads `l4/<mod>/improve.defs.ts` and checks
that it holds each suggestion of the run, with the same proposed change, and each review (a review of
a suggestion with history is not applied, so it is not expected). Then, under the module writer, it
checks that each notebook and each `tobe_` still holds the notes of the receipt, deletes both notebooks
and marks each plan note it read with `readByImprove: true`. The plan notes stay, for the layers that read them,
until the version is closed.

- Not recorded, or the write failed: the notebooks stay and the step fails.
- A notebook or a `tobe_` changed during the run: nothing is deleted or marked, and the step message says which.
- One deletion failed: the list stands, and the message says which notebook stayed.
- Notes that brought no suggestion are deleted too: they were read and are in the receipt.
- A repeat of the step finds no notebook and ends well. Ideas mode deletes nothing.

### Files written (write40)

With no Must, a module with the four plan files, no open change and no applied version still to close, closes the run here:
`pipeline/improve/` leaves (`pipeline/` too when empty). Nothing is written under `releases/`. A file that cannot be
deleted stays and the trace line names it. A repeated step, when the task already has `write40-done` and the receipt
is not on disk, writes nothing.

The two run files go to `l4/<mod>/pipeline/improve/`, the canonical folder. Besides them, `write40`
records the run's suggestions in `l4/<mod>/improve.defs.ts` through `writeImproveContribution` (and,
for the reviews of `notes` mode, `writeImproveReviews`), from the receipt, so a replay gives the same
result.

- `<runId>.json`: `schemaVersion`, `runId`, `moduleName`, `direction`, `userLanguage`, `modelCalls`
  (trace lines of the model steps of ideas mode: provider, model, alias, fallback), `web`
  (`requested`, `usedReportedByModel`) and the whole list in the order the model gave. In `notes` mode
  those research and suggestion fields are empty and `notes` holds the numbered notes, the subjects,
  the reviews with the text each suggestion had before, what fell back to `could`, what was dropped and
  the trace lines. It is where the origin of each suggestion is kept. In `practices` mode those
  research and suggestion fields are empty and `practices` holds every answer (`reason` and `evidence`),
  the trace lines and `producer` `practices27`.
- In `practices` mode each answer with `fits: true` is an idea keyed by the practice name, `basis: idea`,
  an empty request quote and priority `could` (the code sets it: a practice is never a must and never
  enters the automatic request). The motivation is `today`, `matters` and `effect`. One that does not
  fit leaves the list as it is and keeps its reason on the receipt. A dismissed suggestion with that
  key stays dismissed. A missing answer, or a fit with an empty `title`, `today`, `matters` or `change`,
  fails the step and writes nothing.
- In `notes` mode a suggested subject is an idea keyed by its `key`, on the current base. A review that
  does not stand sets `wont` with its reason; one that stands is written only when priority or base
  changed. A review changes the suggestion only: its report is what the layer saw and is never
  rewritten. A suggestion with any history entry is left alone (for a review, checked under the module
  writer); a suggested subject that falls on one is not written, and the `write40` trace line says how
  many there were and their keys.
- `<runId>.request.txt`: after the run is consolidated into `improve.defs.ts`, one line per
  automatic-eligible Must of the current revision, in file order: `- <proposedChange>` (line breaks
  become spaces, same as `solution/improve/request.ts`). Eligibility is `improveAutomaticEligibleIds`
  (must, not dismissed or implemented, and every report, when it has any, `moduleGap` + `verified`), so
  a Must of this agent, which has no report, is in. An eligible suggestion with an empty proposed
  change fails the step. **No eligible line: the file is empty (0 bytes)**. A replay of the same task
  keeps a non-empty file. A receipt without consolidation leaves the historical bytes untouched. The
  `.json` is written anyway.

`runId` is the id of the task (`task/#<id>` without the prefix, only `[A-Za-z0-9]`, prefixed by `r`,
at most 64 characters); without a task it uses `message.orderAt` cleaned the same way; without both
the step fails (no random id). A send is a task, so the id is unique per run; running the same task
again keeps a receipt already on disk and a non-empty request, and writes nothing when the task already
has `write40-done` and the receipt is gone. The `write40-done` anchor and the trace line repeat the runId
and the two paths.

### Trace

The cleaner `input_output` removes the model trace of a completed step, so `research20-done`,
`moscow30-done` and `notes25-done` keep the trace lines (provider, model, alias, fallback, without the
user id) in `calls`.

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
  is decided with the case in hand. Since l4_p4_408 a Must of this agent reaches the request.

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
