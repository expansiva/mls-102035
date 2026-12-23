# review72 — reads the whole L4 against the request

One LLM call with tool `submitNs5Review` (`schemas/review.schema.json`, `modelType: reasoning`, no search),
between `integration70` and `onboarding75`, which waits for `review72-done`. Input (`contracts.ts`): the request, the block of `operation15`, and the journeys,
ontology, rules, processes, access and integration, each block headed by the ref that names it.

Writes `assumptions` on `module.defs.ts` (ids `a1`, `a2`, in the order of the last reading; an empty list
is written; the rest of the module file stays) and `pipeline/review72-draft.json` (`response`,
`assumptions`, `findings`).

Gate, by code: every item has at least one ref and every ref names something in the design; `stays` is one
of the refs or `request`, and `request` on a gap. An answer with any issue gives nothing: it goes back once
with the reasons and the answer. After the transport retry and that repair, the step approves with
`skipReason` and `module.defs.ts` is not written. A module file that cannot be read fails the step.

## Findings go back to their owner (`repair.ts`)

The first segment of each ref, `stays` left out, names the owner: `journeys20`, `workflows50`, the entity
call of `ontology30`, `rules40`, `access60`, `integration70`. A round runs the owners one after the other,
in that order, then review72 again; at most two rounds. While a round runs the step is `running` and there
is no `review72-done`. State: `pipeline/review72-repair-draft.json`.

An owner gets its current draft and, in `gateFeedback`, its findings: the text, the part that stays with
its content, and the change. The hooks run through `runNs5ReviewOwnerHook` (dispatch in
`agentNewSolution5.ts`): retries keep the findings and the round; when the owner ends, the next step is
scheduled; when it fails, the files go back to what they were before it, nothing is drained and its
findings are kept as rejected. `ontology30` has one call per entity and one finalize, with no further
round; the entity drafts are first copied from the files.

Plan ids: `<owner>-review<n>`, `<retry plan id>-review<n>`, `ontology30-entities-<19+n>`,
`ontology30-finalize-<19+n>`, `review72-review<n>`.

`finalize80` warns once for each finding left: the last reading and the rejected repairs.

## A repair never fails the module

- **Same round.** After a `journeys20` or `workflows50` repair, code runs the gates that exist over the
  whole L4: the entity gate of `ontology30`, I1 and I2 of the oracle on an entity (a cited transition the
  entity does not have is only there) and the two checks of `access60`. What fails now and did not before
  the rounds goes to the `ontology30` entity call or to `access60` in the same round, with the gate message.
- **Net.** Before the first round the whole L4 (every `.defs.ts`) and the findings of the first reading are
  kept in the repair state. When the rounds end, the oracle of `finalize80` runs: if it says something it
  did not say before, the kept set comes back whole, with the assumptions of the first reading, and
  `finalize80` warns once for each finding of that reading, with the reason. A reading after a round that
  fails for any reason does the same and the step ends skipped.
