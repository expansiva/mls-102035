# l4files — the conversation of the two planners over the four plan files

Deterministic. No LLM call. Runs for a module of the new way (`usesL4Files`), with or without `/l4files`; it is
not one of the four steps of the previous way.

## Input

A module in `l4/` without `pipeline/pipeline.json` and both planners in the project. A full run goes over a missing or empty `frontend.json` (one with a screen is refused); `/answers` needs `tobe_frontend.json`.

## Output

- `l4/<mod>/tobe_frontend.json` (written by L2) and `tobe_backend.json` (written by L1).
- `frontend.json` and `backend.json`: written empty at the end when missing. An empty one is removed before the first round and written back; one with an item is never removed.
- `pool/l1/answer20/input-<n>.json`, `pool/l2/frontend20/open-<n>.json` and `before-<n>.json`.
- `l4files-done`, with the rounds run, the `answerId` still open and the ones `unanswered`.
- With nothing unanswered the pool files above are gone at the end: `pool/` of the module is removed.

## Files

- `agentPlL4Files.ts`: the hooks; creates the planner steps and the wait steps.
- `conversation.ts`: the pool files, the entry refusals, what is open and what changed.
- `markedFiles.ts`: temporary (l4_p4_444 s1 to s3): the marked `tobe_` files this conversation still uses. The
  plan files of form 4.0, with their tasks, are in `solution/plan/`.
- The protocol is in `../../docs/flow.json` (`l4files`).

## Invariants and traps

- `round-<n>.json` ends a round, never the planner step: it may schedule corrections and complete first.
  Wait while any step of `agentPlannerL2` or `agentPlannerL1` is open.
- The planner step and its wait step are added before the current one completes, or the task closes.
- `planId` of the planners is fixed by them: `frontend20`, `frontend20-2`, `answer20`, `answer20-2`.
- Nothing of 102020 or 102021 is imported; the message types are in `solution/plan/types.ts`.
- L2 compares its own rounds with the same function (`changedPlanActions` + `planBroughtEntities`): a copy that
  reads the entity from the `from` prefix lists less than this step computes, and the task fails.
