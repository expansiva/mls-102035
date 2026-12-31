# agentNewReleasePrompt

## 2026-12-31 (l4_p4_510 s1)

- The edit schema no longer sends `maxItems`. `readOperations` still refuses more than 40 operations.

## 2026-12-31 (l4_p4_508 s2)

- A command Improve request stores `improveRef` on the task. `write50` seals the post-prompt revision from the module when the write records files, and returns `changeId` and `revisionId`. A write that records nothing does not seal. Without `improveRef` the screen path is unchanged. The receipt checked is the one for this task.

## 2026-12-30 (l4_p4_503 s4)

- `write50` writes a def whose value matches the module file as that file stands. Any other changed or new def is stamped; a copy of a sibling loses the sibling date. The request's `module.defs.ts` is stamped the same way.

## 2026-12-29 (l4_p4_480 s3)

- `edit30`: an ontology request carries the project document list when a file is a person or company role, the same section the ontology step sends. A role the edit creates or changes takes that spelling. Skill unchanged: the step line still says it applies the mechanical edits and asks the model for the rest.

## 2026-12-29 (l4_p4_478 s5)

- The shared lifecycle text, sent with every ontology edit, now says that `ruleRefs` names only rules that allow, refuse or calculate something in that move. The tests that count or compare the prompt bytes include the sentence.

## 2026-12-23 (l4_p4_434 s1c)

- `edit30`: the ontology request says that `required: true` means no record is created without the field, and that a field only a transition asks for goes in its `payload`, not `required`. Text only, no check. Skill unchanged: it describes the steps and what is checked, not the sentences of the prompt.

## 2026-12-23 (l4_p4_434 s1b)

- `edit30` and the `gate40` repair (`normalizeNrpEdit`): a `create` of an id the triage lists as new for another kind leaves the list when `artifacts` has that kind. The other operations are applied and the edit's reasons name the id and the owner. With the owner outside `artifacts` the refusal stays, and it says whose id it is.

## 2026-12-23 (l4_p4_434 s1)

- `edit30`: an id the triage lists in `newIds` is no longer put in `creates` because the targets cite it. The new-id rule alone says whether it is a file and of which kind, so a new journey is not asked of the ontology call as an entity, and a new field or transition is not asked as a file.

## 2026-12-23 (l4_p4_427)

- `edit30`: `carries` is defined with the sentence of integration70.
- `gate40`: a short `<Entity>.<name>` of `carries` or of a `maps` field in an edited integration is completed by the function of integration70 (`completeNs5IntegrationPaths`), before the gate.

## 2026-12-22 (l4_p4_420 s1)

- `edit30`: the normalizer of a created entity gets the table catalogs, so a capability a field description cites is added there too, and `status` of a new record with a lifecycle is `filledBy: "module"`. Skill unchanged: the text about this step says it uses the NS5 normalizer.

## 2026-12-22 (l4_p4_415)

- The note of a removed empty optional `maps` row keeps the text of its `whenMissing`.

## 2026-12-22 (l4_p4_415, planner's second review)

- A `maps` row the edit adds on an optional field with an empty `from` is removed before the gate and said in the notes; no repair round.

## 2026-12-22 (l4_p4_415, planner's review)

- The maps lists of the integration edit and repair prompts carry the optional fields too (`solution/integrationMapsGuide.ts`).

## 2026-12-22 (l4_p4_415 s2)

- The integration shape of the edit prompt says what `carries` of an outbound event is. gate40 checks its paths when the triage edits the integration file. The frozen refusal of round 117 lists `carries` among the keys of a row.

## 2026-12-22 (l4_p4_415 s1)

- A `maps` row the change adds or rewrites with `from` "" needs `whenMissing`, or gate40 sends the integration file to repair. A row the module already had is not charged. The integration shape of the edit prompt says what `whenMissing` is.
- The frozen results of the recorded rounds 115 and 116 changed from accepted to a repair of the integration: their answers add rows with an empty `from` and no `whenMissing`.

## 2026-12-22 (l4_p4_417, adapted to the review of l4_p4_419 s4)

- `review45` is the findings call of the new design (`changeIn`, unknown refs dropped by code), with `fromLatest` on each finding, only here. A finding counts when it touches a changed item or has `fromLatest`, so what a removal leaves behind goes back too.
- What counts goes back once to the `gate40` repair, and the findings are not read again. The new step `assumptions46` runs the call of `assumptions74` over the version to be written: assumptions, and `stillOpen` as warnings.
- Both calls are asked once more when the call fails or the answer has no list, as in NS5.
- The report of the reading is `warnings`, `sent`, `older`, `failures`, `reason`, `normalizations`. `failures` replaces `failure`; `assumptions` is a new kind of accepted answer.

## 2026-12-22 (l4_p4_417, planner's review of s2)

- A finding of `review45` counts by item, not by file: one of its refs has to be new or have other content after the request. A change elsewhere in the same file does not count it.
- The repair of a finding reads as the request the original one and the later ones, the new one last: where they differ, the latest wins.

## 2026-12-22 (l4_p4_417 s2)

- New step `review45` between `gate40` and `write50`, on a module with `assumptions`: the reading of `review72` over the edited L4. Findings about changed files go back once to the `gate40` repair; what is left is a warning in the report and in the answer; a failed reading or repair writes what was approved. `write50` records the new assumptions.

## 2026-12-22 (l4_p4_417 s1)

- `write50` appends the request to `laterRequests` of `module.defs.ts` in the version in editing, with the change id and the date, only when it writes and only for a module that has `assumptions`. `sourcePrompt` stays.
