# agentPlannerL4

## 2026-12-31 (l4_p4_509)

- A planner round that does not come, or that does not pass the check, stops the task: the plan is no longer closed with the round before, and `loop30` no longer ends with a part missing. The message of a planner that ended without its round says to repeat the command.

## 2026-12-30 (l4_p4_502 s2)

- A module has a plan when both definitions are there. A `tobe_` that is absent has no task. A version copies the plan files that exist. A layer with a task and no `failed` is refused by name, with the command to run. Defs of a layer are done when that `tobe_` has no such task; a run still open in the log refuses, and a lack already in the log stays pending. The close reads each version's own `tobe_`, keeps a task with `failed`, and sends a leftover note to that layer's notebook.

## 2026-12-30 (l4_p4_502 s1)

- Both effort lists become the tasks of their `tobe_` the same way: the items of the list, plus the close tasks with `failed` the list does not have. `server` is a task of `tobe_backend.json`.

## 2026-12-30 (l4_p4_501 s1)

- The screen plan files are `frontend_web.json` and `tobe_frontend_web.json`. `backend.json` and `tobe_backend.json` stay. A module with one of `frontend_web.json` and `backend.json` and not the other is an error that names the missing file. A module with neither is unchanged.

## 2026-12-30 (l4_p4_498 s1a)

- The README no longer says who a change reaches. The skill had no such section.

## 2026-12-30 (l4_p4_497 s4)

- `/apply` appends the redo line of the applied version, read from `lists` in `changeEffort.json`. With no lists, or when that file cannot be read, the answer stays `applied` and adds no line.

## 2026-12-30 (l4_p4_497 s3)

- A version is refused, before any planner step, when `agentEffortL2` or `agentEffortL1` is missing, or when `l4/<m>/tobe/effortTest.json` cannot be read or lacks `l2` or `l1`. With a change of the L4, the two agents run after the close and the closing line says what will be redone.

## 2026-12-30 (l4_p4_497 s2)

- A version no longer marks items a change of the L4 reaches, and no longer writes a task per rule or field. Round 1 of `input-1.json` no longer carries `reached`; `changed` is the list the screen side gave. The closing line and `/apply` no longer say the server will be redone.

## 2026-12-29 (l4_p4_492 s3)

- The line that closes a version, and the `applied` answer of `/apply`, say the whole server will be redone when that version's `tobe_backend` creates or removes an operation, a table or a register, and they name those items. It is a notice. `/apply` still applies when the file cannot be read.

## 2026-12-29 (l4_p4_492 s2)

- The live list (`commandList: 2`) is four commands: `agentDefsL2`, `@@agentDefsL1 <m> /redoAffected`, `agentMaterializeL1`, `agentMaterializeL2`. `/stage newRelease`, `/stage 5` and `/stage 6` left that list. A file under `l1/<m>/pipeline/redoAffected/` repeats the phase and names `missing` from `run.json` when it is there. Without the folder, layer 1 is read as a materialization is (`readClose`): an open run or missing defs refuses; a missing `.ts` stays pending. The runner no longer sends `/stage newRelease` again.

## 2026-12-29 (l4_p4_493 s1)

- On the first round of a version, an action a new rule reaches and the screen left as it was goes in `reached` of `input-1.json` and leaves `changed`. One the screen also changed stays in `changed`. An empty list is not written.

## 2026-12-29 (l4_p4_490 s2)

- The line that closes `l4files` names a new rule that no screen and no operation uses.

## 2026-12-29 (l4_p4_490 s1)

- A field in `l4diff` is `field:<Entity>.<field>`. `entity`, `before` and `after` stay as they were.

## 2026-12-28 (l4_p4_476 s1)

- A backend operation no longer carries a written refusal. The rule stays in one place and the plan cites it in `basis`. A `backend.json` of the current version that still has `refuses` on an operation is read as written.

## 2026-12-25 (l4_p4_462 s6, s7)

- What a layer lacks no longer refuses `/implemented /confirm`: it stays pending (`pending` and `lines` in the
  answer), and what no log tells becomes an `error` line in `l4/<m>/log.json`. A run in `running`, a layer with no
  defs, a failed question and an unreadable log still refuse.
- `releases/release-<n>.json` keeps a copy of the three logs.
- At the close of the creation the file of a task (`tobe_frontend`, `tobe_backend`) says its layer, not its item.
- A gap that says its `item` is matched to a log line by item alone; without it the item is still guessed.

## 2026-12-25 (l4_p4_462)

- The live list of a change (`commandList: 2`) has 6 commands: the L1 smoke and `agentMaterializeL1` with
  `report: true` left, and so did the `cli` phase of the screen.
- The two materialization phases and the close of the creation ask the layer's code (`moduleGaps` of 102021 and
  102020). A missing run folder no longer means finished; a layer with no defs is refused.
  (What is missing stopped refusing in s6.)

## 2026-12-24 (l4_p4_450 s6)

- `solution/plan/touched.ts` reaches less in two cases: a grant, only what its actor does (`PlanCites.actors`,
  third argument of `planAnswerCites`; without it, as before; a table has none); an entity where only the phrase of
  a reading changed, only who cites that reading (`isCitedReadCapability`, `solution/plan/capabilities.ts`).

## 2026-12-24 (l4_p4_450 s3, leftover)

- Something of `pool/` or `tobe/` that could not be deleted stops the close before `pipeline/`; the answer lists it in
  `stayed` and says in `repeat` the command that goes on. `tobe/integration/` is not a leftover.

## 2026-12-24 (l4_p4_450 s3, fix)

- Closing a version keeps in `tobe_` the tasks with `failed` (as the creation does) and lists them in `failed` of the
  answer. A repeated close takes a `tobe_` already reduced to them as the same release.

## 2026-12-24 (l4_p4_450 s3)

- A module with the four plan files closes in `l4/<m>/releases/` (`solution/candidate/releaseArchive.ts`): a confirmed
  version after `/implemented /confirm` or an `/apply` with no command, the creation by `/implemented /confirm` with no
  open change. `releases/` is out of the artifacts of the planners and of the undo seal.

## 2026-12-24 (l4_p4_450 s2, fixes)

- The effort of a version leaves out a task that already had `failed` before the conversation and that no change of
  the L4 reaches (it stays in `tobe_`), so an old failure no longer blocks `/apply`.
- An operation and a table in the effort point to `l4/<m>/backend.json`.

## 2026-12-24 (l4_p4_450 s2)

- New `solution/plan/effort.ts`: in the review of a version the code writes `pool/l4/changeEffort.json` from the
  tasks of the two `tobe_` (masters of `l5/project.json`); a task with `failed` is an `abend`. With no change of the
  L4 the effort is empty.
- The conversation over a version deletes the earlier `changeEffort.json` before anything, and refuses a half done
  layer (product files with `pipeline/agentDefsL2|L1` still there).

## 2026-12-24 (l4_p4_450 s1)

- A module with the four plan files takes the conversation also with `/candidate <revision root>`, with or without
  `/l4files` (`usesL4Files` is asked with the module root). `tobe/plan` is refused: it has no base.
- New `steps/l4files/version.ts`: before the first round the version root receives the four files of the module,
  without the notes and the tasks already done (`moduleLayerFinished` of `solution/candidate/implementationReadiness.ts`,
  a task with `failed` stays), the `l4diff.json` and `changes-1.json`; L1 receives `input-1.json`, always. Offers
  open no round. A run that fails leaves no plan in the version.
- `candidate` goes in the prompt of every planner step.
- `writeClosedPlan` takes the reasons of the removals; in a version the tasks come with the changes of the L4 that
  reach each item (`planTouchedBy`) and with the `why` each side gave for what it took out.

## 2026-12-24 (l4_p4_448)

- `solution/candidate/implementationReadiness.ts`: a phase of the L2 or L1 agents, or of the smoke, whose agent folder in `pipeline/` has no live file is done and not verified. With any file there, the receipt decides as before.
- `/implemented /confirm` answers also `changedDefs` (count) and `phasesWithoutReceipt`.

## 2026-12-23 (l4_p4_444 s7)

- `solution/plan/check.ts`: new code `L4PLAN_READS_SHORT` in `checkBackendPlan`, blocking: a `see` answered `can` or
  `canIf` has in `reads` an entity its page shows and its `from` brings when it is of its own `from`, when no other
  `see` of the page brings it by its own `from`, or when the `displayField` of the listed entity links to it.

## 2026-12-23 (l4_p4_444 s6)

- The `failed` of an action with no answer comes from the `cause` of the backend side, in the language of the
  module, with the check `codes` in parentheses; the technical `reason` is no longer written. Needs L1 with
  `d1_541 s5`.
- `solution/plan/types.ts`: `PlanUnanswered` has `cause` and `codes`.
- `solution/plan/marks.ts`: `PLAN_TEXTS` is picked by the module language (whole tag, then its first part,
  else English).
- `steps/l4files/finish.ts`: the row of L1 is no longer rebuilt with only `answerId` and `reason`.

## 2026-12-23 (l4_p4_444 s5, review)

- `L4PLAN_SEARCH_TEXT` goes back once and then stays as a warning (`L4_PLAN_WARN_AFTER_ONE_RETURN`).

## 2026-12-23 (l4_p4_444 s5)

- `solution/plan/check.ts`: new code `L4PLAN_SEARCH_TEXT`: a `see` citing `<Entity>.locate.byText` or `locate.byName` with no inform for what the person types (`field` null and `what`).
- `solution/plan/check.ts`: a `do` that creates (`create`, `register.*`) may inform a link to a record of a table of the module, also marked `module`; links to a person and the other `module` fields stay refused.
- `solution/plan/marks.ts`: the `why` and `failed` written by code are in Portuguese for a module in Portuguese (`userLanguage`, read by `writeClosedPlan`), in English for the others. Tasks already open keep their text.
- `steps/l4files/finish.ts`: an action with no reason from the backend side gets its text from `marks.ts`.

## 2026-12-23 (l4_p4_444 s3)

- `/l4files`: nothing leaves `pool/` during the rounds; the four plan files are written once, at the end of a good conversation (`writeClosedPlan`). A failed side or a plan that fails the check writes nothing.
- `cannot`, an open `canIf` and an action without an answer end as tasks with `failed`; the task result lists the notes by subject.
- `/answers` is gone; the command says so. The entry refuses a module with a ready item (`planFromScratchRefusal`).
- With something `unanswered`, L1 is called again when L2 comes back, even with nothing changed.
- A good end removes `pool/` also when an action stayed unanswered; only a failed side keeps it.

## 2026-12-23 (l4_p4_444 s2)

- `solution/plan/check.ts`: who does an action is the actor of the journey of each step it cites (`planActionActors`). New codes: `L4PLAN_NO_STEP`, `L4PLAN_STEP_ACTOR`, `L4PLAN_PAGE_ACTORS`, `L4PLAN_SETTINGS_PAGE`, `L4PLAN_INFORM_WHAT`, `L4PLAN_EXPLAIN_EMPTY`. `order` is checked like the fields; check 5 also asks a place for the `act` steps of the settings journeys; `basis` accepts `ontology.<Entity>.uniqueKeys`. Check 8 and `help` are gone.
- Who has a record on a page, for denied fields: the actors of the `see` actions that bring the entity; with none, those of the `see` actions that bring a record that points to it.
- `changed.ts`: the actors of a page no longer change an action (its steps do); what comes empty is the same as absent. `touched.ts`: `help` is no longer read.

## 2026-12-23 (l4_p4_444 s1)

The four plan files take form 4.0 (`solution/plan/`). Step 1: types, reading, writing and the task list.

- `frontend.json` and `backend.json` are the definition (`2026-12-23-frontend-v2`, `2026-12-23-backend-v2`): a page has `explain`, an action has `steps`, `order` and `detail`, the backend lists `operations`. Gone: `description`, `help`, `act`, `expects`, the `actors` of an action and the `what` of `shows`. Files of the 3.7 form are no longer read.
- `tobe_frontend.json` and `tobe_backend.json` are `{ tasks, notes }` (`2026-12-23-tobe-v1`). They are never deleted.
- `writeClosedPlan` writes the four at the end of a conversation: what each answer becomes, the tasks against the definition of before (`planTasks`, `planMenuTask`), the two `tobe_` first. Running it again, also after a stop in the middle, gives the same four.
- New for both planners: `planFromScratchRefusal` and `readPlanScreens` (`plan/files.ts`), `planActionActors` (`plan/actors.ts`). Code puts `maintenance: "CRUD"` on the tables of the `settings` page that the settings journeys mark.
- `movePlanItemToReady` and `blockPlanItem` are gone: closing a release is step 4.
- The conversation of `/l4files` is not changed yet (step 3): meanwhile it keeps its marked `tobe_` files through `steps/l4files/markedFiles.ts`, which is temporary. It does not call `writeClosedPlan`.
- `check.ts`, `changed.ts` and `touched.ts` only changed enough for the new types (step 2 does the rest): who does an action is read from the actors of its page.

## 2026-12-23 (l4_p4_441 s1)

- A conversation of the plan that did not fail leaves the four files on disk: `frontend.json` and `backend.json` are born empty. The entry refuses only a ready frontend with a screen; an empty ready file is removed before the first round and written back at the end.

## 2026-12-23 (l4_p4_440 s2)

- A conversation that ends well removes every file of `pool/` of the module, and the folder where the program can; what stays is named in the message. A failed one keeps it.
- Before that, `checkBackendPlan` runs over `backend.json` plus `tobe_backend.json`: with an answer missing, the message and the `l4files-done` result name it (`unanswered`), `pool/` stays and no other round is asked.
- `frontend.json` and `tobe_frontend.json` take `notes`, carried to the ready file with `withoutScreen`.

## 2026-12-23 (l4_p4_440 s1)

- The module picks the path (`usesL4Files`): a new module takes the conversation over the four files with or without `/l4files`; a module of the previous way refuses `/l4files` and is otherwise unchanged.
- The entry of the new path refuses while `pipeline/pipeline.json` exists (presence only) and when a planner is missing; it neither reads `pipeline/` content nor reads or writes `l5/config.json`.

## 2026-12-23 (l4_p4_418 s2)

- `solution/plan/touched.ts` says which items of a plan a change of the L4 reaches, one rule for both planners: by entity (entity, field, transition, rule, grant) or by place (journey, step, process, integration). `title`, `icon` and `artifact` reach nothing.
- `markFrontend` / `markBackend` take, optionally, the reached items and the `tobe_` from before. A ready item that was reached is `change` with `why`, kept until it moves to ready; a pending item equal to the one before keeps `blocked`. Without the new arguments the output is as before.
- Types: `candidate` on the step args, `removed` on the rounds and the backend input, `items` on the backend input, `PlanChangesFile`.

## 2026-12-23 (l4_p4_418 s4, acerto)

- `/apply` refuses (`l4.apply_plan_not_reviewed`, before anything is sealed) a version with none of the four plan files when the module has any; the message carries the `/l4files /candidate <root>` command. `planNotReviewed` is gone.

## 2026-12-23 (l4_p4_418 s4)

- The plan goes with the version and comes back: applying copies the four plan files of the version root to the module and records the previous ones in `pipeline/releases/<baseId>/plan.json`; a version with none leaves them. The return from the seals gives the four back and deletes the L4 `.defs.ts` that the base does not have.

## 2026-12-23 (l4_p4_418 s1)

- Check of the plan (`solution/plan/check.ts`): `L4PLAN_INFORM_NOT_PERSON` holds only for a `do` action. A `see` action may be searched by what the system filled (a sequence number, a calculated field); the field still has to exist and be visible to the actor.

## 2026-12-23 (l4_p4_432)

- `/apply` with no command pending closes the Improve round of the applied revision, as the screen does: the suggestion leaves `proposed` and the next `improve: [ids]` is accepted. A round that does not close leaves the change applied; the answer carries `improveRoundNotClosed` with the reason.

## 2026-12-23 (l4_p4_428 s2, forma 3.5)

- A screen of the plan has `help`: the `journeyId` of the onboarding journeys (`gettingStarted…`) it shows. Required; empty when none.
- Check 8 (`checkFrontendPlan`): each of those journeys is on one page, and one only, that its actor uses. Missing, repeated and wrong actor go back once, like a place (`L4_PLAN_WARN_AFTER_ONE_RETURN`); anything else in `help` is refused with the valid list. With no page of the actor it is only a warning (`L4_PLAN_WARN_ONLY`).
- A change of `help` alone marks the page `change` and is not in `changed`.

## 2026-12-23 (l4_p4_428 s1)

- A read record brings the ones it points to (`planBroughtEntities` in `solution/plan/check.ts`): one hop, by a link `N:1` or `1:1` whose `via` is on the record. Check 7 takes it, so a page shows a pointed record without an action of its own.
- The comparison between two rounds uses the same function, once. An action that brings a pointed record, or the `entityRefs` of a connection, and whose page changes what it shows of it must be in `changed`: it is no longer added for L2 without failing.

## 2026-12-22 (l4_p4_416 s3)

- `@@agentPlannerL4 <m> /l4files` runs the conversation of the two planners over the four plan files (`steps/l4files/`), and `/l4files /answers` only the first round of the backend. Without the option the run is the same. Flow schema `2026-12-22-pl-flow-v6`.
- `solution/plan/changed.ts` says which screen actions changed between two plans.

## 2026-12-22 (l4_p4_416, forma 3.3)

- `markFrontend` writes `order` in `tobe_frontend.json`: every `pageId`, in the planned menu order. Moving a page to the ready file keeps that order.
- A `tobe_frontend` with no screen to generate writes the new order and `withoutScreen` straight to `frontend.json`; with no `frontend.json` either, it is an error.
- An entity outside the module is cited by `<connectionId>.<operationId>` of a `call` connection: `list` and `read` in a `see`, `create`, `update` and `remove` in a `do`. Citing it places the journey steps of its `usedBy`; access asks for one of its `entityRefs`.
- `pageId` and `actionId` that are not lowerCamel come back as `L4PLAN_ID_FORMAT`.

## 2026-12-22 (l4_p4_417 s1)

- In the L4 diff, a change of `laterRequests` in `module.defs.ts` generates no work.

## 2026-12-22 (l4_p4_414 s6)

- In the L4 diff, a change of `assumptions` in `module.defs.ts` generates no work, as a change of `sourcePrompt` does not.

## 2026-12-22 (l4_p4_416, itens 6 e 7)

- The plan check expects a backend answer for `mechanical`, `llm` and `alert` process tasks and for process functions without `receives`; `human` and `wait` tasks ask for none.
- `readL4PlanSources` in `solution/plan/sources.ts` is the one reading of the L4 for the plan check, for both planners.

## 2026-12-22 (l4_p4_416 s2)

- `solution/plan/check.ts` holds the seven plan checks, offers included, and `capabilities.ts` the list of what only reads. Nothing calls them yet.

## 2026-12-22 (l4_p4_416 s1)

- `solution/plan` holds the four L4 plan files (types, conversation messages, offers, marks, read and write, move to ready, blocked, `usesL4Files`). Nothing calls it yet.

## 2026-12-20 (l4_p4_377 s2)

- Command list `2` is eight lines: the six of 375, then the L1 smoke (`agent: cli`, `npx tsx … smokeCli.ts <module> mls-<project> --write`) and `@@agentMaterializeL1 {"report":true,"scope":"<module>"}`. Phase 5 (`MaterializeL1` without `report`) is done on a `partial` whose only cause is `SMOKE_STALE` or `SMOKE_PENDING` and no open unit. `SMOKE_BLOCKED` stays failed. Phase 7 reads `smoke.json` (`blocks` empty). Phase 8 requires `report.json` `complete`. `/implemented /confirm` still requires every phase done, so a smoke-only partial on phase 5 does not confirm.

## 2026-12-19 (l4_p4_375 s3)

- `/implemented /confirm` on a `commandList: 2` record reads the pipeline file of each pending command before it records anything (`solution/candidate/implementationReadiness.ts`): `DefsL2` complete and approved with the sources equal to the applied revision; `/stage newRelease` with `newRelease.state: done` and the diff of this change's `l4diff.json`; `/stage 5` and `/stage 6` recorded in `stages.json`; `MaterializeL1` `complete`; `MaterializeL2` `complete` with `notApproved` and `problems` empty. Anything else is `refused: l4.implemented_not_ready: …` with nothing written. Older records keep the declaration.
- The runner of the screen (`newRelease/helpers/implementationRunner.ts`) uses the same reading to decide a phase is done, sends `/stage newRelease` again while the file says `repeat` (up to 8 times, then `repeatLimit`), and dispatches `agentAddLanguage` only when its line is in an answer of the l2 master of the effort and `MaterializeL2` is done.

## 2026-12-19 (l4_p4_375 s2)

- The maintenance list that `/apply` leaves pending depends on `commandList` of the `implementation.json` record (`solution/candidate/moduleImplementation.ts`). Absent: the 5 old commands. `2` (written by every new acceptance): `agentDefsL2`, `agentDefsL1 /stage newRelease`, `/stage 5`, `/stage 6`, `agentMaterializeL1`, `agentMaterializeL2`. `/implemented` still declares them done; the reading of the pipeline files comes in the next step. In the runner, `agentAddLanguage` of a list-2 record fails closed (`missingCommand`) until its producer rule exists.

## 2026-12-19 (l4_p4_374)

- `/adopt` binds and calculates the Improve round of a command chain (`solution/improve/commandRound.ts`); `/apply` records the approval verdict of that round before applying (`solution/improve/commandVerdict.ts`). Both are no-ops without an Improve round. The binding helper moved to `solution/improve/reviewBinding.ts` (the screen imports it from there).
- `agentNewReleasePrompt` takes `improve:[ids]`; `agentReviewSolution <m>` seals the open Improve request before reviewing. See their skills.

## 2026-12-18 (l4_p4_371 s4)

- `helpers/plImplemented.ts`: `/implemented /confirm` now also runs `closeConfirmedImproveRound` (the same Improve closure the screen runs) after the revision is confirmed. With no Improve round linked to the revision, nothing changes in the Improve file.

## 2026-11-26 (l4_p4_178)

- `/implemented /confirm` no longer retires `pool/l2/web/menu.json` (nor does the New Release screen): the pool menu keeps the organisms, authorities and menuSchema that `agentDefsL2` and `agentDefsL1` read, so the next adjustment needs it. `solution/candidate/poolMenuRetire.ts` was removed; `barrier`/`initialFile` went back into `newRelease/helpers/implementationRunner.ts`.

## 2026-11-26 (l4_p4_177)

- `/implemented` and `/implemented /confirm`: complete an applied change with pending L2/L1 commands without the screen (`helpers/plImplemented.ts`); `retirePoolMenu` moved to `solution/candidate/poolMenuRetire.ts` so both sides share it. `agentNewReleasePrompt` (`entry10`, `write50`) now refuses a new request while an accepted implementation owns the change (`assertNewReleaseEditable`, moved to `moduleImplementation.ts`).

## 2026-11-25 (l4_p4_165)

- `/adopt`: adopts the output of the review as the active, result revision (`helpers/plAdopt.ts` → `solution/candidate/moduleAdopt.ts`); handled before any step is planned, like `/apply`. README lists the five commands of the chain with no screen in order.

## 2026-11-25 (l4_p4_164)

- `/apply`: the "Apply" button of the New Release screen without the screen. Handled in `beforePromptImplicit` before any step is planned (`entry10` wipes the pool). `helpers/plApply.ts` calls `solution/candidate/moduleApply.ts` and answers `applied: {…}` or `refused: <why>`.

## 2026-09-29 (p4_17)

- `runPlDispatch` writes only the `l4→l2` pool message and its `delivered` trace. `pool/l1` is
  no longer written at dispatch time — it has no reader there (L1 accepts a message only from
  L2, with `needs.json`; the `l4diff.json` it reads comes straight off disk, written by `diff20`).
  A direct `l4→l1` message used to sit in `pool/l1` forever, and its `delivered` trace inflated
  the round count `decidePlLoop` reads for box `l1` before L2 ever wrote the real `l2→l1` message.
  `pool/l1/web/l4diff.json` keeps being written by `diff20`, unchanged.

## 2026-09-28 (p4_16)

- `plInvokeOutput` also treats a side as produced when `pool/<side>/pipeline.json` exists with
  the matching `thread` and `status: 'complete'` (L2 still requires `menu.json` too). Fixes a
  false "ran without output": the L1 contract of 2026-09-27 deletes the `l2→l1`/`l1→l2` message
  once processed, so the old message-only check could miss a side that had genuinely finished.

## 2026-09-27 (p4_14)

- `dispatch20` tags both pool messages `mode: estimate` (was implicitly `implement`). This
  planning loop never writes `mode: implement` — that is the newRelease accept, once a run
  is `ready`.
- `loop30` also drains `pool/l4`, the mailbox L4 itself owns: L2's `l2→l4` effort-ready report
  is traced `processed` and deleted below round 3; at round 3 it is traced `disputed` and kept,
  so the newRelease review run reads that outcome the same way it already does for l1/l2.
  "Defined" is l1 and l2 with no fresh work and `pool/l4` with no pendency. No new pipeline
  state is added for "awaiting accept" — the newRelease `ready` run owns that.
- `entry10`'s wipe is unchanged in behavior; documented that it also invalidates an `implement`
  message left unconsumed by a prior accept (a new plan invalidates an old accept, regardless
  of `mode`).

## 2026-09-21 (p4_09)

- `setModuleRoot` / `moduleFolder` override: `/candidate` (default `<mod>/tobe/plan`)
  or `/candidate <relativeRoot>`. Stored on `longTermMemory.candidate` and on the
  invoke prompt `{ moduleName, thread, file, candidate }`. Without the flag
  `moduleFolder` is the canonical name, byte for byte.
- New `diff20` between `entry10` and `dispatch20`. Writes `pool/l1/web/l4diff.json`
  and `pool/l2/web/l4diff.json` (sealed release × candidate). No candidate ⇒
  `items: []`. Dispatch cites both files. Unknown pipeline `flowId` is recorded.

## 2026-09-20 (p4_08 rodada 2)

- `dispatch20` creates only L2 r1. L1 r1 is created by `loop30` with the real `l2→l1`
  filename once that message is in the box (`dependsOn` of an agent step waits for
  scheduling, not the artifact). A completed planner that produced no output fails
  the task (`<planId> ran without output`); the table cell is `no-output`.

## 2026-09-20 (p4_08)

- `entry10` wipes `l4/<mod>/pool/{l1,l2,l4}/` (messages via `deletePoolMessage` after
  `outcome: 'processed'`, plus `web/*.json`) and records `poolWiped`. Pending pool no
  longer refuses: the pool is derived from l4.
- `dispatch20` creates `type: 'agent'` steps L2 r1 → L1 r1 (`dependsOn: l2-r1`) in the
  same task. Prompt is `{ moduleName, thread, file }`. No `add-message-ai`.
- `loop30` creates L2 effort r1 with the real `l1→l2` filename (ramification B: L2 does
  not accept `file: ''` as a step prompt). Rounds 2 and 3 only when a new message with
  `round > 1` is in the box; round 3 with a non-empty box is `disputed`. Writes
  `{ round, l2, l1, effort }` on the l4 pipeline.

## 2026-09-18 (p4_06)

- Dispatch to other planners is suspended (Wagner, 18/09) so the L4 planner can be tested
  alone. `dispatch20` writes `pool/l1` and `pool/l2`, traces `delivered`, and completes.
  `loop30` reports the boxes via `listPoolBox` and completes immediately. Neither step
  creates a `type: 'agent'` child or a wait. `createPlInvokeStep` and `decidePlLoop` stay
  in the code (the 3-round / `disputed` rule is unchanged; it is just not fired).

## 2026-09-18 (p4_05)

- A step never emits `add-message-ai`. Refusal and planner-missing status travel as an
  `AIResultStep` (`stepTitle: 'Status'` or the step's done-anchor) plus `updateStatus`.
  `plStatusMessage` lives next to `statusTask` and is not exported.

## 2026-09-18 (p4_03)

- `dispatch20` lists module artifacts (excluding `pipeline/`, `tobe/`, `pool/`), writes the two
  equal pool messages (`to: l2` and `to: l1`), traces them as `delivered`, and invokes
  `agentPlannerL2` by name. `agentPlannerL1` is invoked only when that agent is present in
  `mls.stor.files`; otherwise the status says the requests stayed in the box.
- `loop30` counts rounds from the L4 `pipeline.json` pool trace and `listPoolBox`. It never reads
  `l2/<mod>/pipeline/` or `l1/`. At round 3 with a non-empty box it records `disputed` and does
  not delete. No LLM.

## 2026-09-18 (p4_02)

- Skeleton in the NS5 pattern: `createAgent`, `helpers/plCore.ts` (parse, `plEntryRefusal`, planned
  steps `type: 'agent'`), `helpers/plDispatch.ts` (hooks per step), `docs/flow.json` +
  `flowContract.test.ts`. Steps `entry10 → dispatch20 → loop30`; 20 and 30 are declared and waiting.
- `entry10` is deterministic: invocation parse, refusals in English, `l5/config.json` planner
  deps (`102020`, `102021`) appended when missing, `l5Adjusted` recorded on the module pipeline.
  No LLM. A config that already lists both ids is left byte-identical.
- `/estimate` refuses with `not available yet`. Pool pending refuses with
  `module has pending pool messages; finish or dispute them first`.
