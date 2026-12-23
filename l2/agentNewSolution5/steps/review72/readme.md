# review72 — reads the whole L4 against the request

Not in the chain yet: the id is a `Ns5StepId` outside `NS5_STEP_IDS`, and nothing imports the step.

One LLM call with tool `submitNs5Review` (`schemas/review.schema.json`, `modelType: reasoning`, no search),
after `integration70`. Input (`contracts.ts`): the request, the block of `operation15`, and the journeys,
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
