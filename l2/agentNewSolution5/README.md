# agentNewSolution5

L4 v5 source compiler. Writes the six business sources of a module and a deterministic
finalize. Does not emit derived copies (operations, workspaces, usecases, landings) and
never dispatches agentMaterializeL2 (`agentChangeBackend` was deleted, p4_15, 27/09).

`module10`, `operation15`, `journeys20`, `ontology30`, `judge35`, `rules40`, `workflows50`, `access60`, `integration70`, `review72`, `assumptions74`,
`onboarding75` and `finalize80` are implemented. The six steps that take the client request append part 1 of `operation15` after it. `finalize80` is deterministic: integrity oracle I1–I14,
organization registry, l5 config/project.json, `pipeline.status: complete`. It never
dispatches CF (CB was deleted). Gate tests run on the seed-run fixtures plus live access of
the measured modules; `replayRealRuns.test.ts` replays `normalize → gate → writeDefs`
against the recorded defs of `comandaRestaurante5`, `ordenServicio5` and the 11 complete
modules of the final leva (`NS5_LEVA_MODULES` minus `financeiro`, which failed on content).
`writeDefs` stamps `// createdAt` on a new or changed def and keeps the text when the value is the same.

## Invocation

```
@@newSolution5 <prompt> /module <lowerCamel>
@@newSolution5 <prompt> /fast /module <lowerCamel>
@@newSolution5 <prompt> /fast
@@newSolution5 /rebuild all <module>
@@newSolution5 /resume <module>
```

- `/module` fixes the folder name. Without it, `module10` proposes a lowerCamel name.
- `/fast` skips reserved clarification anchors (they have no screen) and auto-approves each
  implemented step.
- `/rebuild all` calls `solution/removeModule`: unlinks exact `l4/l1/l2/l5/<module>/**`, strips the
  module from `l5/config.json`, `l5/project.json` and the organization registry, then recreates the
  pipeline. Neighbouring modules, `l4/organization` (except the registry block), `l2/designSystem.ts`
  and `l2/project.ts` stay.
  It then lists the module again: a file left stops the run with its path, before anything is written.
  The `module10` message gives the count per level.
  Where the program has `localStor.removeDir`, the module folders of l1, l2 and l4 are removed too.
- An existing module without `/rebuild all` is refused.
- `/resume` (l4_p4_426) continues a run that stopped, on the L4 on disk. It takes no request text and no
  `/rebuild all`; `/fast` follows `pipeline.json`. It refuses, writing nothing, a module that does not
  exist, has no NS5 `pipeline.json`, is `complete` or has no approved `module10`. It runs every step not
  approved and every step that depends on one of them; the task has a completed `<step>-done` anchor for
  each step kept. The state of the steps that run leaves `pipeline.json`, with their drafts, except the
  failed step's, which goes back to the model as the current draft. `resumedFrom` stays on
  `pipeline.json` and on the run summary. A resumed run may mix two generators: a run that counts for the
  bench is always a whole one.

## L4 table

| source | file | schema |
|---|---|---|
| module | `l4/<mod>/module.defs.ts` | module-v2 (`assumptions`, written by `assumptions74`, and `research`, written by `operation15`, are optional) |
| journeys | `l4/<mod>/journeys/<journeyId>.defs.ts` + `journeys/index.defs.ts` | journey-v1 (`effect`) |
| ontology | `l4/<mod>/ontology/<Entity>.defs.ts` + `ontology/index.defs.ts` | ontology-v2 (`writer`, `uniqueKeys`, typed `details`) |
| rules | `l4/<mod>/rules.defs.ts` | rules-v2 (`rules` is a map `ruleId` -> sentence; rules-v1 arrays still read) |
| workflows | `l4/<mod>/workflows.defs.ts` | workflows-v2 |
| access | `l4/<mod>/access.defs.ts` | access-v3 |
| integration | `l4/<mod>/integration.defs.ts` | integration-v2 |
| integration request | `l4/<target>/tobe/integration/<mod>--<eventId>.defs.ts` | integration-request-v1 |
| pipeline | `l4/<mod>/pipeline/pipeline.json` | pipeline-v1 |

Types live in `/_102035_/l2/solution/types.ts`. Shared pure helpers are re-exported from
`/_102035_/l2/solution/lib.ts`. The NS4 agent was deleted (p4_15, 27/09); its used files
live now in `/_102035_/l2/solution/helpers/` (`ns4Types.ts` etc).

## Pipeline

`docs/flow.json` is the contract: `module10 → journeys20 → workflows50 → ontology30 → judge35 → {rules40, access60} → integration70 → review72 → {assumptions74, onboarding75} → finalize80`.
Inside `ontology30`: table list → `Ontology · settings` (one call; journeys `settings<Actor>`, `group: "settings"`, written by the code) → detail.
`finalize80` writes `pipeline/finalize-report.json` and `pipeline/runNN_newsolution5.json`.
A run that passes then deletes `pipeline/`; a run that fails keeps it.
Oracle errors fail the run; warnings do not. The step never dispatches CF (CB was deleted).

`pt` → `pt-BR` (`en` stays `en`). An `act` declares `effect: 'create' | 'update' | 'transition' | 'delete'`;
`delete` asks the table for the capability of the same name. A journey may carry `group: 'settings' | 'about'`
(set by code; absent is business). `settings` carries `tables`. The model schema of a business journey stays without `delete`.
Lifecycle is required only for `transition` or a `decide`. `writer` is `'journey' | 'crud' |
'inbound'`; a child of a written parent (`parent`) and an MDM attached by a create act (`attach`)
also count. Workflows carry a process `trigger` and stage `human`/`mechanical`/`llm`/`wait`.
A lifted panel replaces the same keys on `module.details`. `normalizations[]`, `liftedFields`
and `writerDerived` persist on `pipeline.json` `steps.<step>`.
