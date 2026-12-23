# module10

## 2026-12-23 (l4_p4_439 s1)

- Under `/rebuild all`, the step message (approved, repair or failed) carries `removed: l<n> <found> found, <left> left` for l1, l2, l4 and l5.

## 2026-12-03 (l4_p4_265 s3)

- A step that fails on a gate after the last repair records `codes` (the codes of the error issues that rejected it, once each) in its `pipeline.json` state next to `error`; the message is unchanged. The compile failure and any failure with no check behind it record no `codes`.

## 2026-12-03 (l4_p4_261 s3c)

- `prompt`: "an external system is not an actor" reduced to its definition. No gate changed.

## 2026-12-03 (l4_p4_261 s2)

- `prompt`: removed the example list (payment gateway, messaging service, ERP) from the rule that an external system is not an actor.

## 2026-10-02 (p4_21)

- p4_21: `gate.ts` moved to `solution/gates/module10/` (pure normalize/validate, used outside the agent; `mls-base/skills/agentCodeIsPrivate.md`). Dated reexport left at the old path of `gate.ts` for consumers of another owner (newRelease, agentReviewSolution); delete it when they switch.

## 2026-09-29 (p4_20)

- The Studio compiler is the last gate: `module.defs.ts` are compiled after writing; errors go to the repair (same budget), never approved; `steps.module10.compile` records the result for finalize80. A compile repair may rewrite the `module.defs.ts` this same run wrote (not a pre-existing module).

## 2026-09-18 (ns5_55)

- `/rebuild all` deletes **after** the intent verdict, not at the entry hook. The verdict lost its
  `rebuildAll` exemption: a request that is not a module request is refused with the existing module
  untouched. Past the verdict, and before the first write, module10 calls `startNs5Pipeline(…, true)`
  — remove plus a new pipeline stamped with `rebuildAll.at`.
- While a rebuild is in flight the `pipeline.json` on disk is the previous run's, so the invocation,
  the source prompt and the "current draft" of the first attempt come from the context memory the
  entry hook filled, not from that file.

## 2026-09-18 (ns5_53)

- An external system the request names (gateway, messaging, ERP) is **not an actor**: the prompt says
  so, and `normalizeNs5ModuleArtifact` removes any `kind: system` actor the model still sends,
  recording one `dropSystemActor<Actor>` in `systemDecisions` on the step draft and on
  `pipeline.json` `module10.systemDecisions`. It is integration70 that models the system, as a
  `plugin` (it acts inside a step) or an `inbound` (it starts an event); `integration70`'s
  `pluginTerm` signal reads the prompt, not the actor list, so the plugin is still found.
- `Ns5ModuleActor.kind` and the tool schema keep `system`, and `gate.ts` keeps accepting it: a v2 run
  recorded before this decision still reads.
- When the drop is what leaves the list without a person, the repair feedback carries
  `NS5_MODULE_SYSTEM_ACTOR_NOTE` beside the gate codes, so the retry adds the missing internal actor
  instead of sending the same external system again.

## 2026-09-18 (ns5_52b)

- `requestKind` (`moduleRequest` | `notAModuleRequest`) is required by `submitNs5Module` and read by
  `ns5ModuleRequestKind`. `notAModuleRequest` answers the user with `NS5_MODULE_NOT_A_REQUEST`,
  drains the remaining steps and returns before `ensurePipeline`, so no folder is created in `l4/`.
  The verdict is not persisted: `normalizeNs5ModuleArtifact` never copies it to the artifact, and a
  payload without the field (every recorded run) still means `moduleRequest`.
- The verdict does not apply to `/rebuild all`: the entry hook already deleted the module before the
  step runs, so refusing there would leave nothing in its place. A `/rebuild all` with no request in
  the body is refused earlier, by `ns5EntryRefusal`, before the deletion.

## 2026-09-12

- `pt` → `pt-BR` on `userLanguage` / `productLanguages` / `defaultLanguage`. `en` stays
  `en`. Recorded as `ptToPtBR` on `pipeline.json` `module10.normalizations[]`.

## 2026-09-11

- Actors go to `pipeline.json` `module10.actors`, not `module.defs.ts`. `scope` is gone.
  Schema `2026-09-10-ns5-module-v2`.
- System prompt prepends the MDM skill (`skills/mdm.md`). `details` on the module
  artifact is written later by ontology30, not by this step.

## 2026-09-10

- First LLM step of agentNewSolution5: actors with `origin`, languages by prompt provenance, module
  name from `/module` or a lowerCamel proposal, scope as prose lists. Tool `submitNs5Module`, gate,
  repair <= 2, persist `module.defs.ts`.

## 2026-12-22 (l4_p4_420 s1)

- A title longer than 60 characters, or equal to the request (case and spaces aside), goes back to the model by the gate repair (`NS5_MODULE_TITLE_LONG`, `NS5_MODULE_TITLE_IS_REQUEST`). Asked only of the title module10 receives (`newTitle`); the flows that read a module from disk do not ask.
- `prompt`: `title` is two to five words, never the text of the request (l4_p4_420 s2).

## 2026-12-23 (l4_p4_421 s1)

- A new title is sent back only when it has more than 60 characters: `NS5_MODULE_TITLE_IS_REQUEST` is gone.
