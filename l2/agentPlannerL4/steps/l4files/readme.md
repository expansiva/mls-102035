# l4files — the conversation of the two planners over the four plan files

Deterministic. No LLM call. Runs for a module of the new way (`usesL4Files`), with or without `/l4files`, over the
module or over a sealed version (`/candidate`); it is not one of the four steps of the previous way.

## Input

A module in `l4/` without `pipeline/pipeline.json`, both planners in the project, and nothing of the plan done
(`planFromScratchRefusal`: no definition, or every item of it with an open `create` task).

With `/candidate`: a sealed revision root with its base release, and a module with both definitions (`version.ts`). A `tobe_` that is absent has no task.

## Output

- At the end only: `l4/<mod>/frontend_web.json`, `backend.json`, `tobe_frontend_web.json` and `tobe_backend.json`, written
  by `writeClosedPlan` of `solution/plan/files.ts`. During the rounds nothing leaves `pool/`.
- Between rounds, in `pool/`: `l2/frontend20/open-<n>.json` and `l1/answer20/input-<n>.json`.
- `l4files-done`: the rounds run, the number of `tasks`, the ones with `failed`, the `unanswered` `answerId` and
  the `notes` by subject.
- In a version with a change of the L4, after the close: a step of `agentEffortL2`, then `agentEffortL1`, then the join (`joinPlEffortLists`). Both lists become the tasks the same way, and `server` is a task of `tobe_backend.json`. The tasks of each layer are the items of its list, plus the closing tasks with `failed` it does not have. A list of a run that died is deleted before the first round. Then `pool/l4/changeEffort.json` carries `lists`, and the test file and the two `effortList.json` go.
- In a version with no change, `pool/l4/changeEffort.json` from the tasks (`writePlVersionEffort`, `solution/plan/effort.ts`).
  Every task sits under the first change.
- `pool/` of the module is removed at every good end, also with an action left unanswered (a task with `failed`). Only a failed side keeps it.

## Files

- `agentPlL4Files.ts`: the hooks; creates the planner steps and the wait steps.
- `conversation.ts`: the pool files, the entry refusals, what is open and what changed.
- `version.ts`: the review of a version: entry refusal, what the root receives before round 1, cleanup on failure.
- `finish.ts`: reads the last round of each side, checks the plan and hands it to `writeClosedPlan`. Each
  `unanswered` row of L1 goes whole (`answerId`, `cause`, `codes`, `reason`); `failed` is written from `cause`.
- The protocol is in `../../docs/flow.json` (`l4files`).

## Invariants and traps

- In a version the root is set from the task memory (`candidate`) in every hook, and the four copies are removed
  when a hook fails: `/apply` would take them as a reviewed plan.
- In a version the earlier `changeEffort.json` is deleted first: it is what holds `/apply` after a run that died.
- A version is refused when a layer still has a task without `failed`, and the answer names those tasks.
- In a version `l4diff.json` of `pool/` stays after a good end.
- `round-<n>.json` ends a round, never the planner step: it may schedule corrections and complete first.
  Wait while any step of `agentPlannerL2` or `agentPlannerL1` is open.
- The planner step and its wait step are added before the current one completes, or the task closes.
- `planId` of the planners is fixed by them: `frontend20`, `frontend20-2`, `answer20`, `answer20-2`.
- Nothing of 102020 or 102021 is imported; the message types are in `solution/plan/types.ts`.
- `finish.ts` leaves `actors` absent, never empty, when the steps bring nobody: empty means no grant reaches it.
- L2 compares its own rounds with the same function (`changedPlanActions` + `planBroughtEntities`): a copy that
  reads the entity from the `from` prefix lists less than this step computes, and the task fails.
- A round that fails (step failed, no `round-<n>.json`, a file that is not whole) or a plan that does not pass
  the check at the end writes nothing: the four stay as they were and `pool/` stays.
- What has no answer opens no round by itself. When L2 comes back having changed nothing and the L1 round before
  left something in `unanswered`, L1 is called anyway.
- A wait step may run before its planner (the host may arm it at creation): it only waits again.
- Plan files of the 3.7 form are not read: the entry fails naming the file.
