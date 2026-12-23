# agentPlannerL4

L4 planner. On accept it **wipes** the module pool, diffs the sealed release against
the `/candidate` root, lists the artifacts of an existing complete module, writes
`pool/l2`, and orchestrates L2 → L1 → L2 by `type: 'agent'` steps
**in the same task**. No LLM, except when a master asks for the model in the maintenance effort (`/candidate`). Does not read ontology to opine. A step never emits
`add-message-ai`.

`entry10` parses (including `/candidate`), sets `moduleFolder`, refuses, wipes
`l4/<mod>/pool/{l1,l2,l4}/` (messages + `web/*.json`), adjusts `l5/config.json`.
Wiping is unconditional: an `implement` message left unconsumed by a prior accept
is wiped too — a new plan invalidates an old accept, regardless of `mode`.
`diff20` writes `pool/l1/web/l4diff.json` and `pool/l2/web/l4diff.json`.
`dispatch20` lists artifacts, cites the two `l4diff.json` files, writes only the
`l4→l2` message tagged `mode: estimate`, traces `delivered`, and creates `L2 r1`.
`pool/l1` gets no message at dispatch time — L1 has no reader for a direct `l4→l1`
pointer (it reads `l4diff.json` off disk and otherwise waits for L2's own message).
`loop30`
creates `L1 r1` with the real `l2→l1` filename when that message is in the box,
then `L2 effort r1` with the real `l1→l2` filename (L2 does not accept `file: ''`
as a step prompt). A completed planner without output fails the task. Rounds 2 and
3 only when a new message with `round > 1` is in the box. Round 3 with a non-empty
box is `disputed`. `loop30` also drains `pool/l4` — the mailbox L4 itself owns —
every tick: L2's `l2→l4` effort-ready report is traced `processed` and deleted
below round 3, and traced `disputed` and kept at round 3 (the newRelease review
run reads that outcome the same way it already does for l1/l2). "Defined" is l1
and l2 with no fresh work and `pool/l4` with no pendency. The l4 pipeline records
`{ round, l2, l1, effort }`.

## Invocation

```
@@agentPlannerL4 <lowerCamel>
@@agentPlannerL4 <lowerCamel> /fast
@@agentPlannerL4 <lowerCamel> /candidate
@@agentPlannerL4 <lowerCamel> /candidate pipeline/changes/<id>/revisions/<rev>/l4
@@agentPlannerL4 <lowerCamel> /adopt
@@agentPlannerL4 <lowerCamel> /apply
@@agentPlannerL4 <lowerCamel> /implemented
@@agentPlannerL4 <lowerCamel> /implemented /confirm
@@agentPlannerL4 <lowerCamel> /l4files
@@agentPlannerL4 <lowerCamel> /l4files /answers
```

**The chain with no screen, in order** (each step starts when the previous answered ok): (1) `@@agentNewReleasePrompt {"moduleName":"<m>","request":"…"}` (or, for Improve suggestions, `{"moduleName":"<m>","improve":["<id>",…]}`, see `agentNewReleasePrompt`) writes the edited version and leaves the change and a sealed revision; (2) `@@agentReviewSolution <m>` reviews the sealed, active revision (no model when the candidate is already edited) and writes the output revision, whose root it answers (`pipeline/changes/<change>/revisions/<review-…>/l4`); (3) `@@agentPlannerL4 <m> /candidate <that root>` calculates the effort on the output; (4) `@@agentPlannerL4 <m> /adopt` makes the output the active, result revision; (5) `@@agentPlannerL4 <m> /apply` applies it.

- `/adopt` is the adoption the screen does when the review run is ready (`solution/candidate/moduleAdopt.ts`), reading the result the review marked in the local candidate store instead of the central run. Same refusals (`l4.implementation_conflict`, `l4.implementation_not_ready`, `l4.result_stale`), plus `l4.adopt_no_active_change` and `l4.adopt_no_result`. When the reviewed input revision carries an Improve prompt seal, it also does what the screen does around the adoption (l4_p4_374, `solution/improve/commandRound.ts`): binds the Improve round before adopting (`adopt.improve_unbound` if refused) and writes the calculation receipt after (`adopt.improve_calculation`; a repeated `/adopt` writes only what is missing). Without that seal nothing else is written. It plans nothing. The answer is `adopted: {…}` or `refused: <why>`.

- `/apply` is the "Apply" button of the New Release screen without the screen (`solution/candidate/moduleApply.ts`): with the sealed, active revision of the module and a current effort that is not blocked, it seals the application and the layers, promotes the revision and accepts it, and completes the change when the effort has no L2/L1 phase left. Same refusals as the button, no way to force; it never plans, wipes the pool or runs an L2/L1 agent. When the active revision is the output of an Improve round that has a calculation and no verdict, it first records the verdict that the screen records with "Approve and apply": every suggestion of the round approved, origin `human`, the actor being who sent `/apply` (l4_p4_374, `solution/improve/commandVerdict.ts`); a round whose verdict rejects its suggestions refuses (`apply.improve_rejected`). Rejecting stays on the screen. Without an Improve round nothing changes. The answer is `applied: {…}` or `refused: <why>`. Applying also copies the version's `frontend.json`, `backend.json` and `tobe_*` to the module (one it lacks is removed); a version with none, when the module has any, is refused before anything is sealed (`l4.apply_plan_not_reviewed`), with the command that reviews the plan.

- `/implemented` closes an applied change that left commands of L2/L1 pending (`pendingCommands > 0` at `/apply`), as the screen does when the agents finish (`helpers/plImplemented.ts`). Without `/confirm` it only lists the pending commands. With `/confirm` it records each one as a phase done. On a record with `commandList: 2` (the live list) it first reads the pipeline file of every pending command (`solution/candidate/implementationReadiness.ts`) and **refuses**, writing nothing, when one does not say done: `refused: l4.implemented_not_ready: runAgents:<i> <agent> <command> is <repeat|failed>: <why>`. The phases it records then say `verified by the pipeline file`; only the commands no file proves afterwards (the `merged.runAgents` ones, such as `agentAddLanguage`) are still a declaration by the operator. An older record (no `commandList`) keeps the declaration (no task is observed; the report says so). It then compacts the application and completes the change, in the screen's order. Neither the screen nor this command removes `pool/l2/web/menu.json` any more (l4_p4_178): it is input of the next adjustment. It runs no agent: run the listed commands first. Until it completes, a new request is refused with `new-release.application_active` (the screen's message), by `entry10` and `write50`.

- Module must already exist in `l4/`. Canonical and manual roots need `pipeline.status: complete`.
  A sealed revision root (`pipeline/changes/<changeId>/revisions/<revisionId>/l4`) is gated by
  the revision manifest instead, and refused when `pipeline/releases/<baseId>/l4` is missing.
- `/candidate` alone points `moduleFolder` at `<mod>/tobe/plan` (`revision: null`). A relative path is
  joined under the module. Without the flag the canonical l4 is byte-identical.
- The pool is derived from l4: a new run wipes it and plans again. Pending messages do not refuse.
- `/estimate` as a flag is refused (`not available yet`) — there is nothing to opt into: every pool
  message this planner writes or reads is already tagged `mode: estimate`. There is no `/rebuild`.
- The planning loop only ever writes and reads `mode: estimate`. `mode: implement` is written
  elsewhere, by the newRelease accept once a run is `ready` — this planner never writes it.
- Unknown `pipeline.flowId` (not NS5 / review / this planner) is recorded, not refused.

## `/l4files`: the conversation over the four plan files

The module picks the path, not the option (`usesL4Files`): a module with any of the four plan files, or with
no `pool/l2/web/menu.json`, takes this conversation with or without `/l4files`. A module of the previous way
runs the four steps above and refuses `/l4files`; `/candidate` is always the previous way. What the text
above says of `entry10`, `pipeline.json` and `l5/config.json` is of the previous way only: the new one reads
nothing of `pipeline/` (it refuses while `pipeline/pipeline.json` exists), neither reads nor writes
`l5/config.json`, and refuses at the entry when one of the two planners is not in the project.

On this path none of `entry10`, `diff20`, `dispatch20` or `loop30` runs, and nothing of the old pool is
wiped at the start. One step (`steps/l4files/`) creates the planner steps and counts the rounds: L2 proposes the screens
(`tobe_frontend.json`), L1 answers each action (`tobe_backend.json`), and what stays open goes back, up to
three rounds. No model call here.

- A full run deletes the two `tobe_` files, the files of an earlier conversation and the two drafts before
  the first round. `/answers` deletes only what is of L1 and runs only its first round, over the
  `tobe_frontend.json` on disk.
- Refused with `/adopt`, `/apply`, `/seal`, `/implemented`, `/languages` and `/candidate`; `/answers` alone
  is refused. A full run over a module whose `frontend.json` has a screen is refused: it would be a revision. A conversation that did not fail leaves the four files: `frontend.json` and `backend.json` are written empty when missing, an empty one is removed before the first round and written back, and one with an item is never removed.
- A round of a side ends when its `round-<n>.json` exists, not when its step finishes. With every planner
  step finished and no file, the task fails naming the side and the round (also what happens with a planner
  that does not handle `l4Files`).
- At the end of a conversation that did not fail, every file of `pool/` of the module is removed (and the
  folder, where the program can remove one), so after a good run only the two `tobe_` files changed. What
  could not be removed is named in the message and the plan stands. With something that asks for an answer
  and has none in `backend.json` plus `tobe_backend.json`, `pool/` stays and the message and the
  `l4files-done` result name it. An action that changed, failed and has an old ready answer does not show.
- The messages and the rules are in `docs/flow.json` (`l4files`).

## The plan files (form 4.0, `solution/plan/`)

- `frontend.json` and `backend.json` are the definition: the screens (the order of `pages` is the menu, the
  `settings` screen last) and one operation for each screen action, event, arrival or process task.
- `tobe_frontend.json` and `tobe_backend.json` are what is still to be done: `tasks`
  (`page:<pageId>`, `menu`, `operation:<operationId>`, `table:<Entity>`, each `create`, `change` or `remove`,
  with `why` and, when it could not be done, `failed`) and `notes`, what the L4 does not say. An item of the
  definition with no task is ready. A `tobe_` always exists, also with nothing in it.
- `files.ts`: `writeClosedPlan` writes the four at the end of a conversation; `readPlanScreens` gives the
  screens of a round; `planFromScratchRefusal` says whether the module can be planned from scratch.
  `actors.ts`: `planActionActors`, who does an action, from its steps.
- `check.ts`: what code checks on a proposed plan. Who does an action comes from its steps; access and denied
  fields are checked against who does the action that brings the record.
- Until the conversation is rewritten (l4_p4_444 s3), `/l4files` above still writes its own marked `tobe_`
  files and does not call `writeClosedPlan`.

## What entry10 writes

If `l5/config.json` of the current project is missing `102020` or `102021` in
`workspaceDependencies`, they are appended (existing order kept) and
`projects[id] = { root: '../mls-<id>', type: 'lib' }` is filled when absent.
Tokens land on `pipeline.json` as `l5Adjusted` (e.g. `workspaceDependencies:+102021`).
When both ids are already there the file is not rewritten.

Wiped pool paths land on `pipeline.json` as `poolWiped`. Message traces use
`outcome: 'processed'` (the pool enum does not grow); reason: pool wiped: l4 changed.

## L4 table

| path | owner |
|---|---|
| `l4/<mod>/pipeline/pipeline.json` | NS5 run + planner `l5Adjusted`, `poolWiped`, `plOrchestration`, pool trace |
| `l4/<mod>/pool/{l1,l2,l4}/` | mailbox (`solution/pool.ts`) |
| `l5/config.json` | planner deps `102020` / `102021` |

Types of the pool live in `/_102035_/l2/solution/pool.ts`. `docs/flow.json` is the contract.
