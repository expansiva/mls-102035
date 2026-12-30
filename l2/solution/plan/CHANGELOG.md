# plan

## 2026-12-30 (l4_p4_502 s1)

- Writing a `tobe_` with no task and no note deletes it. `finishTobePlan` moves the notes into the layer notebook (`agentPlannerL4`, `where` is the note's item or the plan file name) and then writes `keep` plus the tasks with `failed`, or deletes the file. A malformed note is told in the console and does not hold the file. It acts on the module's own files, whatever `setModuleRoot` says. No file with an empty `keep`, or a module with neither definition, does nothing. `server` is a shared unit of `tobe_backend.json`, at `backend.json`. The close ignores a `server` task left in that file, as it ignores `page:`.

## 2026-12-30 (l4_p4_498 s1b)

- The comparison of two plans item by item left `marks.ts`, with the types only it used (`markFrontend`, `markBackend`, `effective*`, `applyTobe*`, `orderPages`, `markList`, `Marked*Plan`, `Tobe*`), and so did `BackendPlanDraft`. `canonicalPlanJson` and `planPage` stay; `planPage` no longer strips marks, and a new module comes out the same.

## 2026-12-30 (l4_p4_498 s1a)

- `planWhy` is in `marks.ts`. `touched.ts` is gone. `closePlan` no longer takes the unused reach map. `PlanFrontendRound` no longer has `newRules`. `PlanBackendInput` no longer has `reached`. `isCitedReadCapability` is gone.

## 2026-12-30 (l4_p4_497 s3)

- `effortRedoText` says, per layer, what a version will redo: every screen with its count, the whole server with no count, or the items. An estimate is one figure for defs and code. A sum is written only when both layers have one. A test file names what was left out. `en` and `pt`.

## 2026-12-30 (l4_p4_497 s1)

- `PlanEffortList` is the shape both effort agents return. `effortList.ts` reads the four plan files and the L4 changes at the version root, `l4/<m>/tobe/effortTest.json` on the module (missing is null; unreadable or a missing `l2`/`l1` names which, in the module language), and `pool/<side>/effortList.json` (shape only). `effortWhy` joins every change as `<op> <changeId>`. The list is not built here. `changeEffort.json` may carry `lists`; the gate returns the field when the shape holds and accepts the file without it. No README in this folder. The agent skill notes the field; the circuit that writes it is a later step.

## 2026-12-30 (l4_p4_497 s2)

- The closure no longer measures what a change of the L4 reaches. A task says only that the item entered, changed or left the plan. `closePlan` still takes the reach map in the same place, unused (`_touched`). A `page:` task left in `tobe_backend.json` leaves and is not a `remove`.
- `planChangeEffort` puts every task under the first change. A task that already had `failed` stays out. `rule:` and `field:` are not units.

## 2026-12-29 (l4_p4_492 s3)

- `planServerRedo` names each `create` or `remove` of an operation, a table or a register. The sentence is empty when a version has none. `en` and `pt`.

## 2026-12-29 (l4_p4_492 s1)

- A new rule whose id is outside `answeredRules` (the `newRules` of screen round 1, possibly empty) says the screen review did not account for it, in `en` and `pt`. When an operation already cites it, that is the only warning. A screen marked with `added rule:<id>` counts as used, so the "nothing uses it" warning stays off. Omitting `answeredRules` leaves the previous warnings.

## 2026-12-29 (l4_p4_493 s1)

- `PlanBackendInput` may carry `reached`: actions a new rule reaches whose screens were left as they were. They are asked with the answer they had, and they are not in `changed`.

## 2026-12-29 (l4_p4_491 s1)

- `PlanFrontendRound` may carry `newRules`: each new rule and the actions it reaches, with the reason. An empty `reaches` is a rule no screen goes through. Only a version writes it.
- `planActionFields` names the fields an action asks and orders and, on a `see`, the ones its page shows of the entities its `from` brings.
- `planAnswerCites` takes those fields when the caller passes them. It adds the fields the `basis` cites, except `capabilities` and `transitions`, and the `writes` as written. A whole entity in `writes` reaches any field of it. `reads` do not enter. Without the argument the result is the same as before.

## 2026-12-29 (l4_p4_490 s2)

- A rule of a register counts as used. A new rule that nothing uses also says the entities that cite it (`cited by …`).
- A rule or a field change, and an entity change that is only the `rules` list, does not task an operation or a table whose answer came out the same.
- `rulesOfScreen` is the contract's rules when the screen is named, even as `[]`; otherwise the rules of its operations before the conversation. A rule that entered a `basis` now is added either way.
- In a version, `tobe_backend.json` gains one task per rule and per field (`rule:<id>`, `field:<Entity>.<field>`). Title or icon alone does not enter. An open task of that kind stays; `create` stays `create` until the item is removed. A new rule that no screen and no operation cites says so in the module's language.
- The effort of those tasks is a `usecase` at `l4/<module>/rules.defs.ts` or `l4/<module>/ontology/<Entity>.defs.ts`.

## 2026-12-29 (l4_p4_490 s1)

- A changed or removed rule reaches a plan item only by the place `rules.<id>`. A new rule also reaches by the entity when `planTouchedBy` keeps its default (`newRuleByEntity`), which is who chooses what to ask again.
- An entity change that is only the `rules` list reaches as the rules that entered and the ones that left.
- `planPageCites` records the fields a screen shows, asks or orders, and the rules of that screen. A field change reaches such an item only by those fields. An item that names no fields is still reached by the entity.

## 2026-12-29 (l4_p4_478 s4)

- A register field carries `precision` the same way it carries `min` and `max`.
