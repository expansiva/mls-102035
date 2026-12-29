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
```

**The chain with no screen, in order** (each step starts when the previous answered ok): (1) `@@agentNewReleasePrompt {"moduleName":"<m>","request":"…"}` (or, for Improve suggestions, `{"moduleName":"<m>","improve":["<id>",…]}`, see `agentNewReleasePrompt`) writes the edited version and leaves the change and a sealed revision; (2) `@@agentReviewSolution <m>` reviews the sealed, active revision (no model when the candidate is already edited) and writes the output revision, whose root it answers (`pipeline/changes/<change>/revisions/<review-…>/l4`); (3) `@@agentPlannerL4 <m> /candidate <that root>` calculates the effort on the output; (4) `@@agentPlannerL4 <m> /adopt` makes the output the active, result revision; (5) `@@agentPlannerL4 <m> /apply` applies it.

- `/adopt` is the adoption the screen does when the review run is ready (`solution/candidate/moduleAdopt.ts`), reading the result the review marked in the local candidate store instead of the central run. Same refusals (`l4.implementation_conflict`, `l4.implementation_not_ready`, `l4.result_stale`), plus `l4.adopt_no_active_change` and `l4.adopt_no_result`. When the reviewed input revision carries an Improve prompt seal, it also does what the screen does around the adoption (l4_p4_374, `solution/improve/commandRound.ts`): binds the Improve round before adopting (`adopt.improve_unbound` if refused) and writes the calculation receipt after (`adopt.improve_calculation`; a repeated `/adopt` writes only what is missing). Without that seal nothing else is written. It plans nothing. The answer is `adopted: {…}` or `refused: <why>`.

- `/apply` is the "Apply" button of the New Release screen without the screen (`solution/candidate/moduleApply.ts`): with the sealed, active revision of the module and a current effort that is not blocked, it seals the application and the layers, promotes the revision and accepts it, and completes the change when the effort has no L2/L1 phase left. Same refusals as the button, no way to force; it never plans, wipes the pool or runs an L2/L1 agent. When the active revision is the output of an Improve round that has a calculation and no verdict, it first records the verdict that the screen records with "Approve and apply": every suggestion of the round approved, origin `human`, the actor being who sent `/apply` (l4_p4_374, `solution/improve/commandVerdict.ts`); a round whose verdict rejects its suggestions refuses (`apply.improve_rejected`). Rejecting stays on the screen. Without an Improve round nothing changes. The answer is `applied: {…}` or `refused: <why>`. Applying also copies the version's `frontend.json`, `backend.json` and `tobe_*` to the module (one it lacks is removed); a version with none, when the module has any, is refused before anything is sealed (`l4.apply_plan_not_reviewed`), with the command that reviews the plan.

- `/implemented` closes an applied change that left commands of L2/L1 pending (`pendingCommands > 0` at `/apply`), as the screen does when the agents finish (`helpers/plImplemented.ts`). Without `/confirm` it only lists the pending commands. With `/confirm` it records each one as a phase done. On a record with `commandList: 2` (the live list) it first reads the pipeline file of every pending command (`solution/candidate/implementationReadiness.ts`) and **refuses**, writing nothing, when one does not say done: `refused: l4.implemented_not_ready: runAgents:<i> <agent> <command> is <repeat|failed>: <why>`. The phases it records then say `verified by the pipeline file`; only the commands no file proves afterwards (the `merged.runAgents` ones, such as `agentAddLanguage`) are still a declaration by the operator. A phase of `agentDefsL2` or `agentDefsL1` whose agent has no live file under `l<layer>/<m>/pipeline/<agent>/` is done and **not verified**: the code cannot tell a finished run from one that never happened. With any file there, the receipt decides. A phase of `agentMaterializeL1` or `agentMaterializeL2` is answered by the code (`solution/candidate/closePendencies.ts`). **What is missing does not refuse the close; it stays pending.** It refuses when a live file is under `l<n>/<m>/pipeline/agentMaterializeL<n>/` or the layer log (`log_l2.json`, `log_l1.json`) has a run in `running` (it is generating or it stopped; the answer says what to run), when the layer has no defs, and when the question (`moduleGaps`, in `/_102021_/l2/helpers/moduleGaps.js` and `/_102020_/l2/helpers/moduleGaps.js`) fails or a log cannot be read (with the path). Otherwise the phase is done and not verified (complete code does not prove that a run happened after this application). What is missing and no `error` or `abend` line of the layer log or of `log.json` tells becomes an `error` line in `log.json` (`closeCheckL<n>`, `todo: generator`), replaced at each close. **Send `/implemented /confirm` only after the task of each materializer has ended without failure.** The question to the code does not see help or navigation that failed, nor a `.ts` that does not compile; the task is what says so, by ending in failure. The answer carries `pending` (the `error` and `abend` lines of the three logs) and `lines`; 0 is ready. The answer carries `changedDefs` (how many defs changed since the application) and `phasesWithoutReceipt` (phases recorded as a declaration); both are information and refuse nothing. An older record (no `commandList`) keeps the declaration (no task is observed; the report says so). It then compacts the application and completes the change, in the screen's order. Neither the screen nor this command removes `pool/l2/web/menu.json` any more (l4_p4_178): it is input of the next adjustment. It runs no agent: run the listed commands first. Until it completes, a new request is refused with `new-release.application_active` (the screen's message), by `entry10` and `write50`.

- **The close in `releases/`** (`solution/candidate/releaseArchive.ts`, module with the four plan files only). Once a
  version is confirmed and its Improve round closed (last act of `/implemented /confirm`, and of `/apply` with no
  command left), `l4/<m>/releases/release-<n>.json` receives the base, change, revision, request, who applied and
  confirmed, the items, the tasks and notes of the two `tobe_`, the suggestions that entered and the before (every L4
  `.defs.ts` and the four plan files, by their text). It is read back and compared; only then are the `tobe_` emptied
  and `pipeline/`, `pool/` and `tobe/` deleted (`tobe/integration/`, requests of other modules, stays). Something of
  `pool/` or `tobe/` that does not leave stops it before `pipeline/` (`stayed` and `repeat` in the answer). A failure, or a
  round that did not close, cleans nothing more (`releaseNotClosed`), and `/implemented /confirm` tries again. A task
  with `failed` stays in `tobe_` and the answer lists it.
  The release file also keeps a copy of the three logs (`logs`); the logs themselves stay in `l4/<m>/`, with what is
  still open. The answer of the close carries `pending` and `lines`.
  With no open change, the same command closes the creation (`origin: "creation"`, no before): each layer with tasks
  must have defs, no run in `running` in its log and no `pipeline/agentDefsL*` or
  `agentMaterializeL*`; what is missing stays pending, as above; a task with `failed` stays in `tobe_`; nothing is deleted. Without `/confirm` it only says what is missing or that it can close.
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
runs the four steps above and refuses `/l4files`, `/candidate` included. What the text
above says of `entry10`, `pipeline.json` and `l5/config.json` is of the previous way only: the new one reads
nothing of `pipeline/` (it refuses while `pipeline/pipeline.json` exists), neither reads nor writes
`l5/config.json`, and refuses at the entry when one of the two planners is not in the project.

On this path none of `entry10`, `diff20`, `dispatch20` or `loop30` runs. One step (`steps/l4files/`) creates the planner steps and counts the rounds, up to three: each side delivers its whole plan in `pool/…/round-<n>.json`, and nothing is written outside `pool/` until the end. Then the plan is checked and the four files are written together. What was not done is a task with `failed`.
- Refused: with `/adopt`, `/apply`, `/seal`, `/implemented` or `/languages`; `/answers` (gone); a module with a ready item (without `/candidate`).
- **A version** (`/candidate <revision root>` of a module with the four files, `steps/l4files/version.ts`): only a
  sealed revision with its base release and a module with the whole plan; neither the `pipeline.json` nor the
  from-scratch refusal applies. The version root receives the four files of the module, the `tobe_` without notes
  and without the tasks of a finished layer (a live file of `l2/<mod>/` or `l1/<mod>/` outside `pipeline/`, not
  `improve.defs.ts`, and no `pipeline/agentDefsL2|L1`; a task with `failed` stays), the `l4diff.json` of both boxes
  and `pool/l2/frontend20/changes-1.json`. L1 gets `pool/l1/answer20/input-1.json`
  (`{ round, changed, replies, removed, items }`, and `reached` when a new rule touches an action the screen left as it was), also with nothing changed. `candidate` is in the prompt of every
  planner step; offers open no round. At the end each item a change of the L4 reaches is a `change` with that reason,
  and a removal carries the `why` of the side that took it out. Only the conversation leaves `pool/`. A run that
  fails leaves none of the four in the version. The module is not written before `/apply`.
  Before anything, the `pool/l4/changeEffort.json` of an earlier run is deleted, so a run that dies leaves none and
  `/apply` refuses. A layer with files and its `pipeline/agentDefsL2|L1` still there is half done: refused by name.
- **Who a change reaches** (`solution/plan/touched.ts`, both planners): by the entity (entity, field, transition,
  rule, grant) or by the place (rule, grant, journey, step, process, integration). Two cases reach less. A grant
  reaches by the entity only what its actor does, the one before or the one now; an event, an arrival or a process
  has no actor and is reached as before; a table is not reached. An entity where the whole change is the phrase of a
  reading that already existed (`read.*`, `locate.*`, `listByForeignKey`, `listLinks`) reaches only who cites it, by
  the `from` or the `basis`. Anything else reaches by the entity: in doubt, the wider rule.
  An answer that is given the fields of its action (`planActionFields`: what it asks, what it orders, and on a `see`
  what the page shows of the entities its `from` brings) is reached by a field only through those, through a field
  the `basis` cites (not a capability or a transition) and through what it writes. A whole entity in `writes` still
  reaches any field of it. What it only reads does not. An answer without that list is reached as before.
  A version may also say, on screen round 1, each new rule and the actions it reaches (`newRules`). A screen that still has one of those actions is marked `added rule:<id>` even when no operation cites the rule. A new rule absent from that list says the screen review did not account for it.
  A version whose `tobe_backend` creates or removes an operation, a table or a register says, on the line that closes the review and again on `/apply`, that the whole server will be redone, and names those items. The apply still applies.
- **The effort of a version** (`solution/plan/effort.ts`, written at the end): the tasks of the two `tobe_` in the
  form of `validateChangeEffort`; screens (and the menu) under the `l2` master of `l5/project.json`, operations and
  tables under `l1`; `create`, `change` as `regenerateDefs`, `remove`; each task under the changes of the L4 that
  reach it, or under the first. A task with `failed` makes its answer `abend` with the reason, and `/apply` refuses;
  one that already had `failed` before the conversation and that no change reaches stays out of the effort.
  With no change of the L4 the effort is empty, `/apply` completes at once and the open tasks stay in `tobe_`.
- A round ends when its `round-<n>.json` exists. A failed step, a missing or broken round file or a failed check leaves the four files as they were and keeps `pool/`.
- After a good end `pool/` is removed, also with an action left unanswered (it is a task with `failed`). Only a failed side keeps it.
- The messages and the rules are in `docs/flow.json` (`l4files`).

## The plan files (form 4.0, `solution/plan/`)

- `frontend.json` and `backend.json` are the definition: the screens (the order of `pages` is the menu, the
  Settings screens last: `settings`, or one `settings<Actor>` for each actor with Settings) and one operation for each screen action, event, arrival or process task.
- `tobe_frontend.json` and `tobe_backend.json` are what is still to be done: `tasks`
  (`page:<pageId>`, `menu`, `operation:<operationId>`, `table:<Entity>`, each `create`, `change` or `remove`,
  with `why` and, when it could not be done, `failed`) and `notes`, what the L4 does not say. An item of the
  definition with no task is ready. A `tobe_` always exists, also with nothing in it.
- What code writes in `why` and `failed` is in the `userLanguage` of the module (one table, `PLAN_TEXTS` in
  `marks.ts`: `pt-BR` looks for `pt-br`, then `pt`; a language with no texts is English); what is already open
  stays as written. A `failed` that brings the words of the model (`cannot`, `canIf`) keeps them.
- The `failed` of an action with no answer comes from the `cause` of the backend side (`callFailed`, `noAnswer`,
  `repeated`, `refused`; `noAnswer` when it did not speak of the action), with the `codes` of the check at the
  end, in parentheses. Its `reason` is technical detail and is not written.
- `files.ts`: `writeClosedPlan` writes the four at the end of a conversation; `readPlanScreens` gives the
  screens of a round; `planFromScratchRefusal` says whether the module can be planned from scratch.
  `actors.ts`: `planActionActors`, who does an action, from its steps.
- `check.ts`: what code checks on a proposed plan. Who does an action comes from its steps; access and denied
  fields are checked against who does the action that brings the record. A `see` that searches by text
  (`locate.byText`, `locate.byName`) has in `informs` an item with no `field` whose `what` is that text.
  A `do` informs only what a person fills; one that creates a record may also inform its link to a record of a
  table of the module (`kind: "entity"`), also when marked `module`. On the backend side, a `see` answered `can` or `canIf`
  has in `reads` an entity its page shows and its `from` brings (its own, or the one its record points to) when it
  is of its own `from`, when no other `see` of the page brings it by its own `from`, or when the `displayField`
  of the listed entity links to it (`L4PLAN_READS_SHORT`): the record that owns a list may come from another one.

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
