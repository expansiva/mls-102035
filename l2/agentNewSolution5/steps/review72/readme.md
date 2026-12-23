# review72 — reads the whole L4 against the request

Not in the chain yet: the id is a `Ns5StepId` outside `NS5_STEP_IDS`, and nothing imports the step.

One LLM call with tool `submitNs5Review` (`schemas/review.schema.json`, `modelType: reasoning`, no search),
after `integration70`. Input (`contracts.ts`): the request, the block of `operation15`, and the journeys,
ontology, rules, processes, access and integration, each block headed by the ref that names it.

Writes `assumptions` on `module.defs.ts` (ids `a1`, `a2`, in the order of the last reading; an empty list
is written; the rest of the module file stays) and `pipeline/review72-draft.json` (`response`,
`assumptions`, `findings`). `findings` change nothing here.

Gate, by code: every item has at least one ref and every ref names something in the design; `stays` is one
of the refs or `request`, and `request` on a gap. An answer with any issue gives nothing: it goes back once
with the reasons and the answer. After the transport retry and that repair, the step approves with
`skipReason` and `module.defs.ts` is not written. A module file that cannot be read fails the step.
