# review72 — reads the whole L4 against the request and lists what is wrong

One LLM call with tool `submitNs5Review` (`schemas/review.schema.json`, `modelType: reasoning_max`, no
search), after `integration70`; `assumptions74` and `onboarding75` wait for `review72-done`. Input
(`solution/reviewReading.ts`, which `agentNewReleasePrompt` runs too; `contracts.ts` here plans the repairs): the request, the later requests of the module (`laterRequests`, under `## Later requests`, absent when there is none), the block of `operation15`, and the journeys, ontology, rules, processes,
access and integration, each block headed by the ref that names it.

Writes only `pipeline/review72-draft.json` (`response`, `findings`, `normalizations`, and `held` when there is one). A finding has
`refs` (the places involved) and `changeIn` (the ones that change). A `gap` counts an action the request
names, getting back to a record that stays open, and leaving a record opened by mistake. A record an event,
another module or the daily work creates, or that only keeps history, does not need the last of those
(l4_p4_442 s4b).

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
content as what stays, and the change. In the request of an `ontology30` entity, its own whole table is only
named (`Stays: ontology.<Entity>`): it is already in `## Current draft` (l4_p4_445). `journeys20` gets and writes only the journeys of `changeIn`, plus a
new one when something is missing; code keeps the others (`reviewJourneys` on the step prompt). The hooks
run through `runNs5ReviewOwnerHook` (dispatch in `agentNewSolution5.ts`): retries keep the findings; when
the owner ends, the next step is scheduled; when it fails, the files go back to what they were before it,
nothing is drained and its findings are kept as rejected. `ontology30` has one call per entity and one
finalize; the entity drafts are first copied from the files. Its finalize may rename a column to `status`
and rewrite `access` and `integration` where they cite it, so both and their drafts are kept with its files.

A ref of `changeIn` to a journey with `group` (a settings journey) goes to no step, since `journeys20`
does not get it. The finding, from the reading or from a check, is kept in `held` and is a warning of
`finalize80`; its other refs (a table, a grant) go to their owners as usual. A finding with no other ref
calls no one.

Plan ids: `<owner>-review1`, `<retry plan id>-review1`, `ontology30-entities-20`, `ontology30-finalize-20`.

## What `finalize80` would refuse (l4_p4_425)

The oracle of `finalize80` runs in code and each error becomes a finding of the same round, at the place that
can change it (`readNs5ReviewOracleFindings`): I1 the file of the ref; I2 and I9 the entity; I3 `journeys20`
(actor with no journey) or `access60` (actor or journey with no grant); I5 `access60`, or the entity for a
missing `mdmSubtype`; I10 by who can write, since `writer` is frozen by the plan: a record no act writes to
`journeys20` (the journeys that cite it, else a new one, with a text of its own), an arrival that is missing
to `integration70`, a catalog no internal actor keeps to `access60`; I12 `integration70`. A check that cannot
run does not stop the reading: its reason is `steps.review72.checksSkipped` and a warning of `finalize80`
(`NS5_FINALIZE_REVIEW_CHECKS_SKIPPED`). I4 (a rule the
catalog lacks) `rules40`, one finding for each rule, with its id and the entity and transition that cite it
(l4_p4_429); I7 and I14 go to no step. With no error nothing changes. A bare `journeys` ref asks
only for new journeys (`reviewJourneys: []`). When the reading gives no usable answer, the step records
`skipReason` and these findings still go to their owners. The net below is the same: an error that was there
before the round undoes nothing, and what is left is an error of `finalize80`.

`finalize80` warns once for each finding that went to no step, each one in `held`, each rejected repair and each item
`assumptions74` says is still open.

## A role nobody gives (l4_p4_433)

The same function adds one `gap` finding for each `kind: role` entity whose `ns5ResolveEntityWriter`, with what
is written outside the journeys, answers `none`, unless I10 already said so (a role with fields of the module).
Owner `journeys20`: the journeys that cite the role, else a new one; the role goes along as what stays. No check
of `finalize80` refuses for it.

## A repair never fails the module

- **Same round.** After a `journeys20`, `workflows50` or `ontology30` repair, a rule the ontology cites and the
  catalog lacks, new in the round, goes to `rules40` with its id, the entity and the transition (l4_p4_429).
- **Same round, entities and access.** After a `journeys20` or `workflows50` repair (after `ontology30`, the access only), code runs the gates that exist over the
  whole L4: the entity gate of `ontology30`, I1 and I2 of the oracle on an entity (a cited transition the
  entity does not have is only there) and the two checks of `access60`. What fails now and did not before
  the round goes to the `ontology30` entity call or to `access60` in the same round, with the gate message.
- **Net.** Before the round the whole L4 (every `.defs.ts`) is kept in the repair state. When the round
  ends, the oracle of `finalize80` runs: if it says something it did not say before, the kept set comes back
  whole and `finalize80` warns once for every finding, with the reason.
