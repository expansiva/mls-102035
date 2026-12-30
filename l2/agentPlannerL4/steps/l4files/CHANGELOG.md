# l4files

## 2026-12-30 (l4_p4_502 s2)

- A version needs both definitions. A missing `tobe_` is not copied and has no task. A layer with a task and no `failed` is refused by name. `openTasks` is gone.

## 2026-12-30 (l4_p4_502 s1)

- `tasksFromList` is the same for both layers. `server` from the server list is a task of `tobe_backend.json`, plus the close tasks with `failed` the list does not have.

## 2026-12-30 (l4_p4_498 s1a)

- The conversation tests no longer build `newRules` or read `reached`.

## 2026-12-30 (l4_p4_497 s3)

- A version with a change of the L4, after the close, asks `agentEffortL2` and then `agentEffortL1`. The lists become the tasks of the two `tobe_`. `server` stays in `lists` only. With a test file, the tasks of each layer are the items of its list, plus the closing tasks with `failed` it does not have. The lists of a run that died are deleted before the first round. `changeEffort.json` then carries `lists`, and only then `effortTest.json` and the two `effortList.json` go. A missing agent, or an `effortTest.json` that cannot be read, refuses before the first step. The closing line uses `effortRedoText`.

## 2026-12-30 (l4_p4_497 s2)

- `closePlConversation` no longer reads the contracts or `newRules`, and no longer returns `touched`. `preparePlVersion` no longer reads the contracts before the conversation. The closing line no longer names an unused rule or a server redo.

## 2026-12-29 (l4_p4_492 s3)

- The line that closes a version adds, in the module language, that the whole server will be redone when `tobe_backend` creates or removes an operation, a table or a register, and names those items. A version without them keeps the line as it was.

## 2026-12-29 (l4_p4_492 s1)

- In a version, `reachedItems` reads `newRules` from screen round 1 (that round itself when it is the only one). Each action still on the final plan marks its screen with `added rule:<id>`, beside the other reasons. The rule ids of that list go to `answeredRules`. No `newRules` and no new rule writes the same tasks as before.

## 2026-12-29 (l4_p4_493 s1)

- `plBackendInput`, on round 1 of a version that names `newRules`, puts in `reached` the actions those rules reach that are still on the plan and that `changedPlanActions` does not call changed. Those leave `changed`, including one the L2 forgot to list. No `newRules`, or any later round, writes the same file as before. The `unlisted` check is unchanged.

## 2026-12-29 (l4_p4_490 s2)

- In a version the rules of each screen come from its contract (read by a helper of the L2). `preparePlVersion` reads them first, so a contract that cannot be read stops the run before the paid conversation.
- `reachedItems` takes the rules of each screen as a parameter. It does not read them. Task assembly asks `planTouchedBy` without reaching a new rule by the entity.
- The closing line cites a new rule that no screen and no operation uses.

## 2026-12-24 (l4_p4_450 s6)

- `finish.ts` gives the actors of the steps of each screen and action to the reach rule, so a changed grant marks
  only what its actor does. An answer with no screen action keeps them absent.

## 2026-12-24 (l4_p4_450 s3)

- `removePlPool` uses `removeL4Folder` of `solution/fs.ts`, shared with the close in `releases/`. Same behaviour.

## 2026-12-24 (l4_p4_450 s2)

- `version.ts`: `writePlVersionEffort` writes the effort of the version at the end; `preparePlVersion` deletes the
  earlier one first; a half done layer is refused.

## 2026-12-23 (l4_p4_444 s6)

- `finish.ts`: the `unanswered` row of the backend side reaches `writeClosedPlan` with `cause` and `codes`; an
  action it did not speak of is `noAnswer`.

## 2026-12-23 (l4_p4_444 s3)

- Nothing leaves `pool/` during the rounds: the screens and the answers are read from each side's
  `round-<n>.json`, and the four plan files are written once, at the end (`finish.ts`, `writeClosedPlan`).
- The plan is checked once more before the write; a `cannot`, a `canIf` still open and an action without an
  answer are tasks with `failed`. The task result lists the notes by subject.
- `/answers` is gone. The entry refusal is `planFromScratchRefusal`.
- Gone: `markedFiles.ts`, `before-<n>.json`, the removal of `tobe_` and of empty ready files before the first
  round.
- An L1 round with something `unanswered` is asked again when L2 comes back, even with nothing changed.

## 2026-12-23 (l4_p4_444 s1)

- The plan files changed form in `solution/plan/`. This conversation behaves as before: its marked `tobe_` files are read and written by `markedFiles.ts` (temporary, step 3 removes it), and an operation of `backend.json` counts as a `can` answer. `condition.owner` of `canIf` is only `screen`.

## 2026-12-23 (l4_p4_428 s1)

- `changedPlanActions` is called once, with `planBroughtEntities`; the L4 is read whole for it (`readL4PlanSources`).
  Supersedes the second call, which added a `see` of a connection to `changed` without failing L2: L2 now has to
  compare with the same function.

## 2026-12-22 (l4_p4_416 s3)

- Created: L2 → L1 and back with what is open, up to three rounds; `/answers` runs the first round of L1 alone.
- The end of a round is the side's `round-<n>.json`, not its step.
- A `see` of a connection whose page changes what it shows of the external entity is added to `changed`
  for L1, without failing L2, whose own comparison reads the entity from the `from` prefix.
