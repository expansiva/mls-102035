# review72 — reads the whole L4 against the request and lists what is wrong

One LLM call with tool `submitNs5Review` (`schemas/review.schema.json`, `modelType: reasoning_max`, no
search), after `integration70`; `assumptions74` and `onboarding75` wait for `review72-done`. Input
(`solution/reviewReading.ts`, which `agentNewReleasePrompt` runs too; `contracts.ts` here plans the repairs): the request, the later requests of the module (`laterRequests`, under `## Later requests`, absent when there is none), the block of `operation15`, and the journeys, ontology, rules, processes,
access and integration, each block headed by the ref that names it.

Writes only `pipeline/review72-draft.json` (`response`, `findings`, `normalizations`). A finding has
`refs` (the places involved) and `changeIn` (the ones that change).

No item of an answer sends the call back: code drops a ref that names nothing and records it, drops an item
with no text, and a finding with no valid `changeIn` or no `change` goes to no step (a warning). One retry
in the step, for a failed call or an answer with no `findings` list; then it approves with `skipReason`.
A module file that cannot be read before the call fails the step; nothing after the answer fails the run.

## Findings go back to their owner (`repair.ts`)

The first segment of each ref of `changeIn` names the owner: `journeys20`, `workflows50`, the entity call
of `ontology30`, `rules40`, `access60`, `integration70`. One round, the owners one after the other in that
order, and nothing reads the L4 again. While it runs the step is `running` and there is no `review72-done`.
State: `pipeline/review72-repair-draft.json`.

An owner gets its current draft and, in `gateFeedback`, its findings: the text, the other places with their
content as what stays, and the change. `journeys20` gets and writes only the journeys of `changeIn`, plus a
new one when something is missing; code keeps the others (`reviewJourneys` on the step prompt). The hooks
run through `runNs5ReviewOwnerHook` (dispatch in `agentNewSolution5.ts`): retries keep the findings; when
the owner ends, the next step is scheduled; when it fails, the files go back to what they were before it,
nothing is drained and its findings are kept as rejected. `ontology30` has one call per entity and one
finalize; the entity drafts are first copied from the files.

Plan ids: `<owner>-review1`, `<retry plan id>-review1`, `ontology30-entities-20`, `ontology30-finalize-20`.

`finalize80` warns once for each finding that went to no step, each rejected repair and each item
`assumptions74` says is still open.

## A repair never fails the module

- **Same round.** After a `journeys20` or `workflows50` repair, code runs the gates that exist over the
  whole L4: the entity gate of `ontology30`, I1 and I2 of the oracle on an entity (a cited transition the
  entity does not have is only there) and the two checks of `access60`. What fails now and did not before
  the round goes to the `ontology30` entity call or to `access60` in the same round, with the gate message.
- **Net.** Before the round the whole L4 (every `.defs.ts`) is kept in the repair state. When the round
  ends, the oracle of `finalize80` runs: if it says something it did not say before, the kept set comes back
  whole and `finalize80` warns once for every finding, with the reason.
