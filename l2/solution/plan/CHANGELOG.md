# plan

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
