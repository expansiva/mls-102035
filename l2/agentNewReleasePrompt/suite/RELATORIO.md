# Replay of the recorded New Release rounds (l4_p4_298 s1)

Generated 06/12/2026 from `recorded/` and the frozen `expected.json` files. No model and no network: `replay.test.ts` runs in the agent suite (`node scripts/run-tests.mjs 102035 l2`), `NRP_SUITE_ROUNDS=14,117` runs some rounds, `NRP_SUITE_UPDATE=1` rewrites `expected.json` (read the difference first: a change there is a change of what the agent accepts or refuses).

## 1. What the replay does with a round, and what it cannot do

**The recorded model answers are almost all gone.** Every step of a task in the archive was closed with `cleaner: input_output`, so `interaction.payload` is empty in all 92 task files. What survives of a call is (a) the file set that the old `normalizeNrpEdit` returned (`Edited <kind>` result and the `applied` list that each gate step and the write step carry, repairs included), and (b) the refused answers that the agent recorded in `newReleasePrompt-refused.json` (arquivo copies and the history of the 102047 repository). So there are two tiers, and each round says which one it used:

| tier | input | what runs |
|---|---|---|
| RAW | the operations as the model wrote them (11 refused answers) | the real hook: `afterNrpEditStep` (so `normalizeNrpEdit`, the index gaps, the twin check and the retry plan), `afterNrpGateStep` for a repair, `afterNrpTriageStep` for a triage; then, if the answer is accepted now, the gate on it |
| OUTPUT | the normalized edit that the run recorded (`calls.json`) | the checks that follow `normalizeNrpEdit` in `afterNrpEditStep` on the recorded files (`assertFile`, the form check `nrpShapeIssues` with the same "lines the base already had" filter, `nrpIndexFileGaps`, `nrpCreatedTwinMessage`; the repair outputs with every line kept, as `acceptNrpRepair`); every gate step of the run through the real `beforeNrpGateStep` with its recorded cursor (gate40, the NS5 gates and finalize80, the statistics-judge hand-over, the write50 payload); the issues of each gate state; the rewrite of the changed files by write50 (`replaceDefsJsonLiteral`, round trip); one TypeScript program over every candidate file |

`normalizeNrpEdit` itself does **not** run on the OUTPUT tier: the operations were not recorded, and a synthesizer of operations would test the synthesizer. Consequences, stated once: the form check is exercised on the recorded files (so the 301 key checks and the 296 required-field checks are), but `dropFalseRequired`, `upgradeIntegrationArrivals` and `completeNewEntity` are not; the 40-operation and JSON-size limits are not (they are exercised by the RAW rounds only).

Not replayed, whatever the tier: the triage call (its output is recorded as the triage cursor and used as given), the statistics-judge call (its recorded grants travel in the cursor of the gate step that follows it), and the sibling modules. **No sibling module or registry is loaded** (the store holds only the module of the round), so the gate runs without `siblingSystems` and without the producer files of the `maps` check. That matters for the integration rounds that read a sibling (112 to 116, 120, 121, 123, 125, 127); their verdicts are frozen as the replay gives them and are marked below.

Fixtures never carry identity or secrets: the `trace` of each step (which holds the account of the run), the task owner and the cost lines were not copied; only the request, the triage cursor, the file artifacts and the step titles were. A scan of `recorded/` for e-mail addresses, tokens and key-like values found none.


### The RAW tier from an `answers.jsonl` (l4_p4_303)

Since l4_p4_303 the agent keeps every answer it ACCEPTS, in `<module>/tobe/plan/pipeline/newReleasePrompt-answers.jsonl`: one JSON line per accepted edit or repair answer, with the fields `{round, step, attempt, model, costUsd, kind, answer}` in that order (`answer` is `interaction.payload[0]` as it reached the hook). The replay takes that file as a source of the RAW tier, next to the refused answers of `raw.json`: if the folder of a round has an `answers.jsonl`, each line is put back as `interaction.payload[0]` and given to the real hook (`afterNrpEditStep` for `edit`, `afterNrpGateStep` for `repair`), in the order of the file.

- The artifact kind is not in the line. For an edit it is the kind of the edit step (`nrpEdit.kind`); for a repair it is the kind the gate decides to repair.
- The cursor of each step is not in the line either, and is not stored: the first edit order is the one the triage plans from the recorded triage (`round.json`), and each next step is the one the hook before it hands over (the next kind, the retry, the gate step), as in the run. A mechanical step is run by its own hook first. A `repair` line is only replayed after `beforeNrpGateStep` has asked for a repair at that point; if the gate says anything else the line is `unexpected` and the rest of the file is not replayed.
- The result is `answers` in `expected.json` (absent from a round with no file): per line, the artifact kind and `accepted` / `retry` / `refused` / `unexpected` with the message, and `final`, the action of the gate on the module after the last accepted answer.
- `round.json` still has to hold the request, the triage and the base of the round, as for any round.
- The first round of this kind is `synthetic_repoHost_9001`, a made-up one (1 edit and 1 repair written by hand in the format of the file, on the repoHost base of round 122) that exercises the path; it is not a model output.

To collect the file of a real send: copy `<module>/tobe/plan/pipeline/newReleasePrompt-answers.jsonl` to `suite/recorded/<spec>_<module>_<n>/answers.jsonl` BEFORE the `tobe` of that module is removed, together with the `round.json` (request, triage cursor, base) that the extractor builds from the task; then run `NRP_SUITE_UPDATE=1 NRP_SUITE_ROUNDS=<n>`, read the result, and freeze it.

The replay store can be written in memory (the same `addOrUpdateFile` and `localStor.setContent` as `steps/edit30/acceptedAnswer.test.ts`), so the hook that keeps an accepted answer does not log an error for each one; a test of the runner fails if any such error is logged.

## 2. Coverage: 78 of 126 rounds replayed

Read the number with the split in mind: only 11 of the 78 have the answer of the model as it wrote it (and one of those, round 12, is a triage answer, not an edit or a repair); the other 67 replay the normalized output the run recorded, with `normalizeNrpEdit` not run. No task file holds a raw payload: `cleaner: input_output` emptied every one.

| | rounds |
|---|---|
| replayed, OUTPUT tier only | 67 |
| replayed, RAW tier only (the edit was refused, nothing else recorded) | 3 |
| replayed, both tiers (accepted outputs, then a refused answer) | 8 |
| **replayed in total** | **78** |
| not replayed: the model answer was a triage question or refusal, no edit call | 14 |
| not replayed: no task file in the archive | 34 |
| bonus (not among the 126): the two rounds that ran after the levantamento and passed (289 third send, 293 adjustment) | 2 (rounds 127 and 128) |

Replay time: about 0.8 s for the 81 rounds (80 recorded and the synthetic one) plus about 0.5 s for the one typecheck pass over about 300 candidate and base files (the whole test file, 85 tests, runs in about 2 s). The limit of the spec is 2 minutes.

### Rounds not replayed

| round | spec | module | levantamento | reason |
|---|---|---|---|---|
| 1 | l4_p4_206 | telegram | TQ | the model answer was a triage question or refusal (valid:false); no edit or repair call exists to replay. |
| 5 | l4_p4_211 | slack | TQ | the model answer was a triage question or refusal (valid:false); no edit or repair call exists to replay. |
| 6 | l4_p4_211 | slack | TQ | the task file is missing from the archive; the triage asked a question (no edit call). |
| 7 | l4_p4_211 | slack | TQ | the model answer was a triage question or refusal (valid:false); no edit or repair call exists to replay. |
| 9 | l4_p4_211 | slack | RE | the triage failed on a mechanical mark (a path of the module) before any edit; no raw answer was kept. |
| 11 | l4_p4_211 | slack | TQ | the model answer was a triage question or refusal (valid:false); no edit or repair call exists to replay. |
| 24 | l4_p4_216 | slack | TQ | the model answer was a triage question or refusal (valid:false); no edit or repair call exists to replay. |
| 26 | l4_p4_216 | slack | TQ | the model answer was a triage question or refusal (valid:false); no edit or repair call exists to replay. |
| 30 | l4_p4_219 | slack | TQ | the model answer was a triage question or refusal (valid:false); no edit or repair call exists to replay. |
| 36 | l4_p4_220 | slack | TQ | the model answer was a triage question or refusal (valid:false); no edit or repair call exists to replay. |
| 41 | l4_p4_220 | slack | TQ | the model answer was a triage question or refusal (valid:false); no edit or repair call exists to replay. |
| 42 | l4_p4_220 | slack | TQ | the model answer was a triage question or refusal (valid:false); no edit or repair call exists to replay. |
| 51 | l4_p4_222 | slack | TQ | the model answer was a triage question or refusal (valid:false); no edit or repair call exists to replay. |
| 52 | l4_p4_222 | slack | TQ | the model answer was a triage question or refusal (valid:false); no edit or repair call exists to replay. |
| 70 | l4_p4_232 | telegram | TQ | 01/12 rounds of specs 232-240: the levantamento itself has no task file, time, cost or tokens for them (spec text and commits only). |
| 71 | l4_p4_232 | telegram | PD | 01/12 rounds of specs 232-240: the levantamento itself has no task file, time, cost or tokens for them (spec text and commits only). |
| 72 | l4_p4_233 | telegram | TQ | 01/12 rounds of specs 232-240: the levantamento itself has no task file, time, cost or tokens for them (spec text and commits only). |
| 73 | l4_p4_233 | telegram | TQ | 01/12 rounds of specs 232-240: the levantamento itself has no task file, time, cost or tokens for them (spec text and commits only). |
| 74 | l4_p4_233 | telegram | P1 | 01/12 rounds of specs 232-240: the levantamento itself has no task file, time, cost or tokens for them (spec text and commits only). |
| 75 | l4_p4_234 | telegram | TQ | 01/12 rounds of specs 232-240: the levantamento itself has no task file, time, cost or tokens for them (spec text and commits only). |
| 76 | l4_p4_234 | telegram | TQ | 01/12 rounds of specs 232-240: the levantamento itself has no task file, time, cost or tokens for them (spec text and commits only). |
| 77 | l4_p4_234 | telegram | TQ | 01/12 rounds of specs 232-240: the levantamento itself has no task file, time, cost or tokens for them (spec text and commits only). |
| 78 | l4_p4_238 | telegram | PD | 01/12 rounds of specs 232-240: the levantamento itself has no task file, time, cost or tokens for them (spec text and commits only). |
| 79 | l4_p4_240 | telegram | RV | 01/12 rounds of specs 232-240: the levantamento itself has no task file, time, cost or tokens for them (spec text and commits only). |
| 80 | l4_p4_240 | telegram | RV | 01/12 rounds of specs 232-240: the levantamento itself has no task file, time, cost or tokens for them (spec text and commits only). |
| 81 | l4_p4_240 | telegram | RV | 01/12 rounds of specs 232-240: the levantamento itself has no task file, time, cost or tokens for them (spec text and commits only). |
| 82 | l4_p4_240 | telegram | RE | 01/12 rounds of specs 232-240: the levantamento itself has no task file, time, cost or tokens for them (spec text and commits only). |
| 83 | l4_p4_240 | telegram | RV | 01/12 rounds of specs 232-240: the levantamento itself has no task file, time, cost or tokens for them (spec text and commits only). |
| 84 | l4_p4_250 | slack | RV | spec 250: the archive keeps the New Release report, the diffs and the tobe operations, not the task; no cursor and no edit output to replay. |
| 85 | l4_p4_250 | slack | RV | spec 250: the archive keeps the New Release report, the diffs and the tobe operations, not the task; no cursor and no edit output to replay. |
| 86 | l4_p4_250 | slack | RE | spec 250: the archive keeps the New Release report, the diffs and the tobe operations, not the task; no cursor and no edit output to replay. |
| 87 | l4_p4_250 | slack | PD | spec 250: the archive keeps the New Release report, the diffs and the tobe operations, not the task; no cursor and no edit output to replay. |
| 89 | l4_p4_252 | tarefas | P1 | spec 252 run 2: the archive keeps the change folder, not the task; no edit output to replay. |
| 90 | l4_p4_253 | slack | PD | spec 253: the archive keeps the report and one refused answer, but no triage cursor, so the scope the model saw is unknown (the refused answer is not replayable alone). |
| 91 | l4_p4_267 | compras | TR | spec 267 attempts killed by the watchdog (TR): no task file; the one answer that came back late is not kept. |
| 92 | l4_p4_267 | compras | TR | spec 267 attempts killed by the watchdog (TR): no task file; the one answer that came back late is not kept. |
| 93 | l4_p4_270 | manutencaoFrota | NX | no model call happened (NX): the run died before the edit (database locked / the waiter never sent). |
| 94 | l4_p4_270 | manutencaoFrota | P1 | no task file in the archive; only the promoted commit 1dc59757 (the result, not the answer). |
| 95 | l4_p4_272 | compras | RE | no task file in the archive and no promoted commit (the run was refused). |
| 96 | l4_p4_272 | compras | RE | no task file in the archive and no promoted commit (the run was refused). |
| 97 | l4_p4_272 | compras | P1 | no task file in the archive; only the promoted commit 1c7ef334 (the result, not the answer). |
| 98 | l4_p4_267 | compras | P1 | spec 267 third attempt: no task file; only the promoted commit 120edd03 (the result, not the answer). |
| 99 | l4_p4_271 | mensalidadesAcademia | P1 | no task file in the archive; only the promoted commit ce0341e2 (the result, not the answer). |
| 100 | l4_p4_271 | compras | P1 | no task file in the archive; only the promoted commit f148f2bc (the result, not the answer). |
| 101 | l4_p4_271 | mensalidadesAcademia | PR | no task file in the archive; only the promoted commit 42d1e889 (the result, not the answer). |
| 102 | l4_p4_271 | compras | P1 | no task file in the archive; only the promoted commit 8e512f8d (the result, not the answer). |
| 108 | l4_p4_282 | financeiro | TQ | the model answer was a triage question or refusal (valid:false); no edit or repair call exists to replay. |
| 124 | l4_p4_288 | conteudo | NX | no model call happened (NX): the run died before the edit (database locked / the waiter never sent). |

## 3. Bases

The base of a round is the module as the run found it. It was taken from the history of the 102047 repository (`git show <commit>:l4/<module>/...`): the latest commit before the start of the task whose entities, rules, journeys, grants, processes and events match the `Index ready` result of that task. The 62 bases are stored once (`recorded/_bases/<module>@<commit>.json` lists the files; the text of each file is in `recorded/_blobs/`, as `.defs.ts.txt` so that the compiler does not read it).

The check that the base is right is the write step: the module that the replay hands to write50 is compared, file by file, with the artifacts the recorded write step carried (`mergedVsRecorded`). It is `identical` for every round that reached the write step, except the six noted in section 4 (10, 38 and 39, and 112, 113 and 114, which the gate stops today). Three bases are chains, because the run started from a `tobe/plan` that was never committed as such: round 38 and round 39 start from the files that round 37 wrote, and round 125 starts from the files that round 123 wrote.

Round 127 (289, second send): the red of this round in the draft expected was the base changing while it was generated (289b was promoted, `31ed0a1f`, 05:44, during the generation), according to the planner; it was not measured here. The base of this round is now explicit: the L4 of controleEstoque at `be0a9c0a` (tree `0b832c1e`, which is also the tree at `8ea6617f` and at `8521732c~1`), the last commit that touched the module before the send (task start 05:00 local; `8521732c`, the promotion of the round, is 05:09:58; `31ed0a1f` is after the round). Every file was checked blob by blob with `git show` and `git hash-object`, and the module the replay hands to write50 is identical to the one the recorded write step carried. The first version of the fixture already took the base from a fixed commit (`8521732c~1`), so nothing moved under it; `expected.json` of round 127 was regenerated from scratch with the explicit base and is byte-identical to the frozen one.

## 4. The criterion, round by round

### 4.1 What was accepted and is accepted now, with the same diff

66 replayed rounds wrote a version then. 55 are accepted again with the module the replay produces identical to the one the run wrote, every gate step taking the decision the run recorded, the files write50 rewrites being the ones the run listed, and the candidate typechecking with no new error: 8, 13, 14, 16, 17, 18, 19, 20, 22, 23, 25, 27, 28, 29, 31, 32, 33, 34, 35, 37, 40, 43, 44, 45, 46, 47, 48, 49, 50, 53, 54, 55, 57, 58, 59, 60, 61, 62, 63, 64, 65, 66, 68, 69, 104, 106, 107, 109, 110, 111, 115, 116, 118, 122, 125.

3 more (2, 4, 21) are accepted again with the identical module, the same gate decisions and no new type error, but the write step of that day listed journey files whose JSON value the replay finds unchanged (the cause was not measured; the write step of 29/11 to 30/11 is not the one of today), so the list of files the replay hands over to write50 is shorter than the one the run recorded.

Against the promoted commit (`promoted` in each `round.json`): 57 rounds have one; for 48 the module the run wrote is identical to the commit. The others were edited by hand after the run (the PD of the levantamento): 8 (activateSlackBot, reviewSlackMessageAudit), 18 (activateSlackBot), 19 (registerSlackBot), 20 (registerSlackBot), 21 (registerBot, checkAndActivateBot, reviewAudit), 23 (registerSlackBot), 27 (activateSlackBot), 37 (index, rules, workflows, access, integration, reviewSlackMessageAudit, MessageAudit), 56 (reviewSlackMessageAudit). That is a record of the hand edits, not a failure.

The 8 that differ:

- round 10 (slack, PD): The module differs from the recorded write only in access.defs.ts (the write step ran `fieldsOnlyFix`, which the statistics-judge hand-over of the replay does not). One `required: false` type error (normalized by l4_p4_301 in normalizeNrpEdit, not run in the OUTPUT tier).
- round 39 (slack, PD): Base is the chain of round 37 (see Bases); one journey differs from the recorded write only by `businessHash`.
- round 56 (slack, P1): One `required: false` type error, normalized by l4_p4_301 in normalizeNrpEdit (not run in the OUTPUT tier).
- round 112 (controleEstoque, RV): Accepted then (maps invented). Today the gate asks for a repair: NS5_INTEGRATION_MAPS_FIELD on inbound[0].maps[1..2] (the s6/s7 checks). Siblings not loaded.
- round 113 (financeiro, RV): Accepted then (maps invented). Today the gate asks for a repair: NS5_INTEGRATION_MAPS_FIELD on 6+ maps rows. Siblings not loaded.
- round 114 (controleEstoque, RV): Accepted then (extra StockMovement.id/version rows). Today the gate asks for a repair: NS5_INTEGRATION_MAPS_FIELD. Siblings not loaded.
- round 123 (conteudo, RV): The repair wrote `trigger.from`, which no gate looked at and tsc refused (TS2353). Today the form check of the repair (l4_p4_301) refuses it with the path.
- round 126 (inscricaoEvento, RV): The edit wrote `states`, which no gate looked at and tsc refused (TS2353). Today the form check (l4_p4_301) refuses it with the path.

### 4.2 What dropped a gate (TypeError) is now a refusal with a path

- Round 117 (repoHost, outbound row `{eventId, entityId, description}`) and round 119 (inscricaoEvento, process `{id, name, tasks, trigger}`): the recorded edit is refused by the edit step before any gate runs. The lines name the path: for 117, `integration.outbound[0].eventId is not a field of Ns5IntegrationItem`, `...entityId is not a field...`, `integration.outbound[0].entityRefs is required (list of entity ids)`; for 119 one line for each missing field and each key the type does not declare. The repair outputs of the same rounds are refused the same way. The gate steps, replayed on their own, still end in `NRP_GATE_FAILED` / `NRP_FINALIZE_FAILED` at path `$` (the gates still throw on that shape; only the edit check keeps it from reaching them).
- Round 123 (conteudo: the repair wrote `trigger.from`) and round 126 (inscricaoEvento: the edit wrote `states`): they passed every gate and failed in tsc (TS2353). Today the form check refuses them with the path, in the repair for 123 and in the edit for 126. The typecheck pass reproduces the TS2353 on the recorded candidates.

### 4.3 What was refused

The eleven refused answers (RAW tier). Six of them (3, 25, 37, 67, 88, 103) use the operation keys of before l4_p4_279 (`expectedJson` / `valueJson`, JSON text); the reader of today refuses them as they are with `Edit operation expected is required (null when it does not apply)`, which says nothing about what the answer did. So each of those is also replayed **converted** (`expectedJson` to `expected`, `valueJson` to `value`, text parsed as JSON): a derivation, kept in `raw.converted`, not a recorded answer.

| round | answer | then | now (as recorded) | now (converted to the schema of today) |
|---|---|---|---|---|
| 3 | edit | Edit payload must list operations. | **refused** Edit operation expected is required (null when it does not apply). | **accepted** TelegramDeliveryStatus; gate: write |
| 12 | triage | Triage valid must be a boolean. | **accepted** triage: valid=false artifacts= |  |
| 25 | edit | Edit operation expectedJson is longer than 6000 characters. | **retry** Edit operation expected is required (null when it does not apply). | **retry** Edit operation expected is longer than 6000 characters. |
| 37 | edit | expectedJson does not match the current value at /connections/7/description. | **retry** Edit operation expected is required (null when it does not apply). | **retry** expected does not match the current value at /connections/7/description. |
| 67 | edit | expectedJson does not match the current value at /processes/1/tasks/0/description. | **refused** Edit operation expected is required (null when it does not apply). | **refused** expected does not match the current value at /processes/1/tasks/0/description. |
| 88 | repair | Edit operation expectedJson must be JSON text. | **refused** Edit operation expected is required (null when it does not apply). | **failed** the hook returned no intent: the gate no longer asks for a repair of this module (l4_p4_305; was: refused, Pointer /ontology does not exist). |
| 103 | edit | Edit operation valueJson must be JSON text. | **refused** Edit operation expected is required (null when it does not apply). | **failed** the legacy text is not JSON: Expected ',' or '}' after property value in JSON at position 794 (line 1 column 795) |
| 104 | edit | Index lists gerenteCadastraEditaMesas but the file was not created. / Index lists gerenteCadastraEditaMenuItems but the file was not created. | **retry** Index lists gerenteCadastraEditaMesas but the file was not created. / Index lists gerenteCadastraEditaMenuItems but the file was not created. |  |
| 105 | repair | Edit file verMesasEAbrirComanda is not a target. Allowed: index. Expected file: verMesasEAbrirComanda pointer: /business/steps/1/entity. | **accepted** the repair is applied and the gate runs again |  |
| 120 | edit | expected does not match the current value at /inbound/0/entityEffects. | **accepted** integration; gate: write |  |
| 121 | edit | Edited ontology file entradaEstoqueRegistrada has the wrong shape. | **refused** Edit file entradaEstoqueRegistrada is not a target. Allowed: StockMovement, index. |  |

Reading: 25, 37 and 67 are refused for the same reason as then (the 6000-character limit, and a stale `expected`), which is the behaviour wanted. 3 is accepted once the `{result: ...}` wrapper is read (l4_p4_210) and the schema is the current one. 88 (since l4_p4_305) is not refused: the gate no longer asks for a repair, so the hook has nothing to apply the answer to (`failed` is a note of the harness, not a verdict of the agent; before l4_p4_305 it was refused with `Pointer /ontology does not exist`). 103 cannot be converted: the model's own JSON text is malformed (the missing closing brace of the recorded run). 104 is refused for the same reason as then (and retried, as then). 105 (the repair that named a file the scope did not allow) and 120 (`expected` with the keys in another order) are accepted now (l4_p4_280 and the `sameJson` fix), and 120 passes the gate with no fresh issue. 121 is still refused, and the reason is better: the integration id is not an entity file (l4_p4_297). 12, the triage wrapped in `{result}`, is read now and gives `valid: false` with a clarification, as the model meant.

Gate-level refusals of the OUTPUT tier: round 15 (GC) stops at the second gate with the same two issues as then, and round 88 (GC) asked for a repair of integration at the first gate until l4_p4_305 (see Findings); since then it passes the first gate (statistics-judge hand-over) and is accepted with no repair.

## 5. Findings of the replay (not fixed here)

The replay found no new defect. It reproduces two that the levantamento lists (class A) and that have no fix commit in the analysis (b):

1. **A renamed journey step leaves `integration.connections[].usedBy` stale (round 15, 211 pedido 3a).** The recorded edits (journeys, rules) are accepted by the edit check; the gate then reports `NS5_INTEGRATION_CONNECTION_USED_BY` at `connections[0].usedBy[0]` and `NS5_FINALIZE_I12` at `integration.connections[0].usedBy[0]`; the recorded repair left the same two errors and the gate stops. Evidence: `recorded/l4_p4_211_slack_15/expected.json` (`gates[0]`, `gates[1]`: action `repair` then `stop`, same issues). The agent has no step that carries a step rename to the integration file; the repair only has the model.
2. **Removing an external entity had no path to converge (round 88, 252 run 1). Fixed by l4_p4_305 (see the note below).** After the six accepted edits the gate asks for `NS5_FINALIZE_I14` at `ontology.Agent` (an external entity with no call operation), and `nrpIssueOwner` gives that code to the integration file, so the repair is allowed to edit only `integration` (the hint of the code is to cite the entity in an `entityRefs`). Deleting the entity needs an ontology edit, which no repair of this code can make. The recorded repair tried to remove `/ontology/Agent` from the integration file, which does not exist; replayed today it is refused with `Pointer /ontology does not exist. Expected file: integration pointer: /ontology/Agent`. Evidence: `recorded/l4_p4_252_tarefas_88/expected.json` (`gates[0]`, `raw.converted`).

   **Note of l4_p4_305 (06/12): the cause was not the owner of the code but the candidate.** The edit of the ontology had already taken `Agent` off the index, but `replaceKind` (`solution/candidate/moduleVerification.ts`) never took the entity out of `merged.entities`, so the gate judged a ghost that write50 deletes (`droppedIndexIds`) and no repair of any kind could close it. Now an ontology edit takes out of the candidate only the ids the index listed before that edit and the edited index no longer lists; an entity added with no index line stays and the gate names it; the `journeys` branch is not changed (no measured case). The override of I14 to `integration` (`releaseGate.ts`, l4_p4_140 s1c) is unchanged. In the replay only round 88 changed (the other 84 rounds are identical): its `expected.json` now freezes the first gate as `stat-judge` (no fresh issue), flow `accepted`, `persist.changed` with no `ontology/Agent.defs.ts` (the removal of the file is write50's), round trip `ok`, no new type error. The `raw` of the round (the recorded repair, as recorded and converted) is `failed: the hook returned no intent`: the repair is no longer asked for, so `afterNrpGateStep` has nothing to answer; that is a harness note, not a verdict.

Observations that are not defects: the gates still throw `TypeError` on the shapes of 117 and 119 (kept from the gates by the edit check of l4_p4_296); the gate of today refuses the invented `maps` of 112, 113 and 114 that it let through then (with no sibling loaded, so the list can be longer or shorter with the producers in place); the replay of the pre-271 rounds ends at the hand-over to the statistics judge, whose answer is not recorded, so the candidate there is the overlay of the edits.

A note on `expected.json`: it freezes the text of the TypeScript diagnostics (cut at 200 characters) of the four rounds that have a new type error, so a TypeScript upgrade can change it with no change in the agent.

## 6. Per-round table

Tier: O = OUTPUT, R = RAW. Edits: the model edit outputs (and repair outputs) with the form-check verdict. Gates: the action the real `beforeNrpGateStep` takes at each recorded gate step (`(differs)` = not the step that followed in the run). tsc: new type errors of the candidate against the base file. Rows 127 and 128 are beyond the 126.

| round | spec | module | then | tier | edits | gates | flow | tsc | raw | note |
|---|---|---|---|---|---|---|---|---|---|---|
| 2 | l4_p4_206 | telegram | RV | O | rules | write | accepted | 0 |  |  |
| 3 | l4_p4_206 | telegram | RE | R | - | - | raw edit: refused | - | edit: refused; converted: accepted |  |
| 4 | l4_p4_206 | telegram | RV | O | ontology, integration, rules | stat-judge | accepted | 0 |  |  |
| 8 | l4_p4_211 | slack | PD | O | journeys, rules, access | stat-judge | accepted | 0 |  |  |
| 10 | l4_p4_211 | slack | PD | O | ontology, rules, access, workflows, integration | stat-judge | accepted | 1 |  | The module differs from the recorded write only in access.defs.ts (the write step ran `fieldsOnlyFix`, which the statistics-judge hand-over of the replay does not). One `required: false` type error (normalized by l4_p4_301 in normalizeNrpEdit, not run in the OUTPUT tier). |
| 12 | l4_p4_211 | slack | RE | R | - | - | raw triage: accepted | - | triage: accepted |  |
| 13 | l4_p4_211 | slack | P1 | O | rules, access, workflows, integration | stat-judge | accepted | 0 |  |  |
| 14 | l4_p4_211 | slack | RV | O | journeys, rules, workflows, workflows(repair), workflows(repair) | repair/workflows > repair/workflows > stat-judge | accepted | 0 |  |  |
| 15 | l4_p4_211 | slack | GC | O | journeys, rules, integration(repair) | repair/integration > stop | stopped by the gate | - |  | Still stops with the same two issues (NS5_INTEGRATION_CONNECTION_USED_BY, NS5_FINALIZE_I12): see Findings. |
| 16 | l4_p4_211 | slack | P1 | O | rules | write | accepted | 0 |  |  |
| 17 | l4_p4_211 | slack | RV | O | journeys, rules, integration | stat-judge | accepted | 0 |  |  |
| 18 | l4_p4_211 | slack | P1 | O | journeys, integration | stat-judge | accepted | 0 |  |  |
| 19 | l4_p4_211 | slack | P1 | O | rules, journeys | stat-judge | accepted | 0 |  |  |
| 20 | l4_p4_211 | slack | P1 | O | ontology, rules, journeys | stat-judge | accepted | 0 |  |  |
| 21 | l4_p4_206 | telegram | P1 | O | ontology, integration, rules | stat-judge | accepted | 0 |  |  |
| 22 | l4_p4_215 | slack | P1 | O | rules, access | stat-judge | accepted | 0 |  |  |
| 23 | l4_p4_215 | slack | PR | O | ontology, rules, journeys, workflows, integration | stat-judge | accepted | 0 |  |  |
| 25 | l4_p4_216 | slack | P1 | O+R | access, rules | stat-judge | accepted | 0 | edit: retry; converted: retry |  |
| 27 | l4_p4_216 | slack | P1 | O | rules, journeys, integration | stat-judge | accepted | 0 |  |  |
| 28 | l4_p4_217 | slack | P1 | O | rules | write | accepted | 0 |  |  |
| 29 | l4_p4_217 | slack | P1 | O | access, rules | stat-judge | accepted | 0 |  |  |
| 31 | l4_p4_219 | slack | PD | O | ontology, rules, workflows, integration, access | stat-judge | accepted | 0 |  |  |
| 32 | l4_p4_219 | slack | P1 | O | workflows | write | accepted | 0 |  |  |
| 33 | l4_p4_220 | slack | PD | O | ontology | stat-judge | accepted | 0 |  |  |
| 34 | l4_p4_220 | slack | P1 | O | ontology | stat-judge | accepted | 0 |  |  |
| 35 | l4_p4_220 | slack | PD | O | rules, access, workflows | stat-judge | accepted | 0 |  |  |
| 37 | l4_p4_220 | slack | GC | O+R | ontology, rules, journeys, access, workflows, integration, ontology(repair) | repair/ontology > stat-judge | accepted | 0 | edit: retry; converted: retry |  |
| 38 | l4_p4_220 | slack | RE | O | ontology, ontology(repair) | repair/ontology > stat-judge | accepted | 0 |  | Base is the chain of round 37; one journey differs only by `businessHash`. Nothing changed, as recorded. |
| 39 | l4_p4_220 | slack | PD | O | ontology, ontology(repair), ontology(repair) | repair/ontology > repair/ontology > stat-judge | accepted | 0 |  | Base is the chain of round 37 (see Bases); one journey differs from the recorded write only by `businessHash`. |
| 40 | l4_p4_220 | slack | P1 | O | ontology | stat-judge | accepted | 0 |  |  |
| 43 | l4_p4_220 | slack | RV | O | workflows, rules, integration(repair) | repair/integration > write | accepted | 0 |  |  |
| 44 | l4_p4_220 | slack | P1 | O | ontology | stat-judge | accepted | 0 |  |  |
| 45 | l4_p4_220 | slack | P1 | O | ontology | stat-judge | accepted | 0 |  |  |
| 46 | l4_p4_222 | slack | P1 | O | integration, workflows | write | accepted | 0 |  |  |
| 47 | l4_p4_222 | slack | PD | O | rules, ontology, journeys | stat-judge | accepted | 0 |  |  |
| 48 | l4_p4_222 | slack | P1 | O | ontology | stat-judge | accepted | 0 |  |  |
| 49 | l4_p4_222 | slack | P1 | O | ontology, rules, access, workflows, integration | stat-judge | accepted | 0 |  |  |
| 50 | l4_p4_222 | slack | P1 | O | workflows | write | accepted | 0 |  |  |
| 53 | l4_p4_222 | slack | PD | O | ontology | stat-judge | accepted | 0 |  |  |
| 54 | l4_p4_223 | slack | P1 | O | rules, ontology, workflows | stat-judge | accepted | 0 |  |  |
| 55 | l4_p4_223 | slack | P1 | O | workflows, integration | write | accepted | 0 |  |  |
| 56 | l4_p4_223 | slack | P1 | O | ontology, rules, journeys, access, workflows | stat-judge | accepted | 1 |  | One `required: false` type error, normalized by l4_p4_301 in normalizeNrpEdit (not run in the OUTPUT tier). |
| 57 | l4_p4_223 | slack | P1 | O | ontology | stat-judge | accepted | 0 |  |  |
| 58 | l4_p4_223 | slack | P1 | O | ontology, rules, workflows | stat-judge | accepted | 0 |  |  |
| 59 | l4_p4_223 | slack | P1 | O | workflows, integration | write | accepted | 0 |  |  |
| 60 | l4_p4_223 | slack | P1 | O | workflows, rules | write | accepted | 0 |  |  |
| 61 | l4_p4_223 | slack | P1 | O | integration | write | accepted | 0 |  |  |
| 62 | l4_p4_223 | slack | P1 | O | ontology | stat-judge | accepted | 0 |  |  |
| 63 | l4_p4_223 | slack | P1 | O | workflows, integration | write | accepted | 0 |  |  |
| 64 | l4_p4_223 | slack | P1 | O | rules, workflows | write | accepted | 0 |  |  |
| 65 | l4_p4_223 | slack | P1 | O | integration, ontology | stat-judge | accepted | 0 |  |  |
| 66 | l4_p4_223 | slack | P1 | O | workflows | write | accepted | 0 |  |  |
| 67 | l4_p4_223 | slack | RE | O+R | rules | - | raw edit: refused | - | edit: refused; converted: refused |  |
| 68 | l4_p4_223 | slack | P1 | O | rules | write | accepted | 0 |  |  |
| 69 | l4_p4_224 | slack | P1 | O | rules | write | accepted | 0 |  |  |
| 88 | l4_p4_252 | tarefas | GC | O+R | ontology, rules, journeys, access, workflows, integration | stat-judge (differs) | accepted | 0 | repair: failed (no repair asked); converted: failed | l4_p4_305: the first gate passes (the ghost `Agent` left the candidate); accepted with no repair. See Findings. |
| 103 | l4_p4_276 | comandaRestaurante | RE | O+R | ontology | - | raw edit: refused | - | edit: refused; converted: failed |  |
| 104 | l4_p4_276 | comandaRestaurante | PR | O+R | ontology, journeys, access | stat-judge > judge-prompt > write | accepted | 0 | edit: retry |  |
| 105 | l4_p4_278 | comandaRestaurante | RE | O+R | journeys | repair/journeys | needs a repair of journeys | - | repair: accepted | The gate asks for the repair (journeys[5].business.steps[1].entity); the recorded repair answer is now accepted (l4_p4_280). |
| 106 | l4_p4_278 | comandaRestaurante | P1 | O | journeys | stat-judge > judge-prompt > write | accepted | 0 |  |  |
| 107 | l4_p4_281 | locacaoEquipamentos | P1 | O | journeys | stat-judge > judge-prompt > write | accepted | 0 |  |  |
| 109 | l4_p4_286 | comandaRestaurante | P1 | O | journeys | stat-judge > judge-prompt > write | accepted | 0 |  |  |
| 110 | l4_p4_287 | comandaRestaurante | P1 | O | journeys | stat-judge > judge-prompt > write | accepted | 0 |  |  |
| 111 | l4_p4_282 | financeiro | P1 | O | ontology | stat-judge > judge-prompt > write | accepted | 0 |  |  |
| 112 | l4_p4_284 | controleEstoque | RV | O | integration | repair/integration (differs) | needs a repair of integration | - |  | Accepted then (maps invented). Today the gate asks for a repair: NS5_INTEGRATION_MAPS_FIELD on inbound[0].maps[1..2] (the s6/s7 checks). Siblings not loaded. |
| 113 | l4_p4_284 | financeiro | RV | O | integration | repair/integration (differs) | needs a repair of integration | - |  | Accepted then (maps invented). Today the gate asks for a repair: NS5_INTEGRATION_MAPS_FIELD on 6+ maps rows. Siblings not loaded. |
| 114 | l4_p4_284 | controleEstoque | RV | O | integration | repair/integration (differs) | needs a repair of integration | - |  | Accepted then (extra StockMovement.id/version rows). Today the gate asks for a repair: NS5_INTEGRATION_MAPS_FIELD. Siblings not loaded. |
| 115 | l4_p4_284 | financeiro | P1 | O | integration | write | accepted | 0 |  |  |
| 116 | l4_p4_284 | controleEstoque | P1 | O | integration | write | accepted | 0 |  |  |
| 117 | l4_p4_288 | repoHost | GC | O | integration**refused**, integration(repair)**refused** | repair/integration > stop | refused at edit30 (form check) | - |  | Gate threw then (NRP_GATE_FAILED). Today edit30 refuses the invented outbound row with 3 lines naming the paths; the gate itself still throws on that shape. |
| 118 | l4_p4_293 | hiringPipeline | P1 | O | workflows | write | accepted | 0 |  |  |
| 119 | l4_p4_293 | inscricaoEvento | GC | O | workflows**refused**, workflows(repair)**refused** | repair/workflows > stop | refused at edit30 (form check) | - |  | Gate threw then (NRP_GATE_FAILED). Today edit30 refuses the invented process with the paths of each missing field and each key the type does not declare. |
| 120 | l4_p4_289 | controleEstoque | RE | R | - | - | raw edit: accepted | - | edit: accepted |  |
| 121 | l4_p4_289 | controleEstoque | RE | O+R | integration | - | raw edit: refused | - | edit: refused |  |
| 122 | l4_p4_288 | repoHost | P1 | O | integration | write | accepted | 0 |  |  |
| 123 | l4_p4_288 | conteudo | RV | O | integration, workflows(repair)**refused**, workflows(repair)**refused** | repair/workflows > repair/workflows > write | refused at the gate40 repair (form check) | 1 |  | The repair wrote `trigger.from`, which no gate looked at and tsc refused (TS2353). Today the form check of the repair (l4_p4_301) refuses it with the path. |
| 125 | l4_p4_288 | conteudo | P1 | O | workflows | write | accepted | 0 |  |  |
| 126 | l4_p4_293 | inscricaoEvento | RV | O | workflows**refused** | write | refused at edit30 (form check) | 1 |  | The edit wrote `states`, which no gate looked at and tsc refused (TS2353). Today the form check (l4_p4_301) refuses it with the path. |
| 127 | l4_p4_289 | controleEstoque | - | O | ontology, integration, integration(repair) | repair/integration > stat-judge > judge-prompt > write | accepted | 0 |  |  |
| 128 | l4_p4_293 | inscricaoEvento | - | O | workflows | write | accepted | 0 |  |  |

## 7. How the fixtures were made

The extraction is a one-off script chain that reads the archive of the supervisor and the 102047 repository, so it is not part of this folder. The steps, in order: (1) match each row of the levantamento to its task file by module and start minute (`mapround.py`); (2) find the base of each task by comparing the `Index ready` result with the history of the module (`extract1.py`); (3) cut each task into `round.json`, `calls.json` and, for the eleven refused answers, `raw.json` (`extract2.py`), checking that the recorded outputs equal the `Edited <kind>` results and that each gate cursor is a prefix of the next; (4) write the bases and the chain bases (`extract3.py`); (5) keep the rounds that have an edit, a repair or a refused answer (`install_stage.py`); (6) this report (`mkreport.py`). The scripts are in `todo/gerarApp/what/agents/l4Supervisor/arquivo/l4_p4_298/s1_extractor/`. The next phase (answers recorded by the 18 cases) needs the same `round.json` / `calls.json` / `raw.json` format, now with the raw answer of every call, which a run can keep only if its steps are not closed with `cleaner: input_output`.

## 8. Files

- `replay.test.ts`: the runner (replay, one typecheck pass, comparison with `expected.json`, time limit).
- `replayHarness.test.ts`: the replay of one round (store stub, tiers, gates, write50 rewrite). `replayTypecheck.test.ts`: the typecheck pass. Both are support files with no test in them (the convention of `repairCases.test.ts`); they are named `*.test.ts` so that `tsconfig.frontend.json` excludes them.
- `recorded/<spec>_<module>_<round>/`: `round.json` (request, triage cursor, gate steps as they ran and what followed, recorded outcome, promoted commit), `calls.json` (the recorded edit and repair outputs), `raw.json` (the refused answer, when kept), `expected.json` (the frozen result). `recorded/_bases` and `recorded/_blobs`: the bases.
- `cases/`, `fixtures/`, `cases.test.ts`, `diffMatcher*.ts`: the s2 work, not touched here.

