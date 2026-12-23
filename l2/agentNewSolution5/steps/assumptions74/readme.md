# assumptions74 — what the design assumes, and what is still open

One LLM call with tool `submitNs5Assumptions` (`schemas/assumptions.schema.json`, `modelType: reasoning`,
effort `medium`, no search), after `review72-done`, beside `onboarding75`; `finalize80` waits for both.
Input: the input of `review72` read again from the repaired files, and `## Items that were sent back`,
numbered. Input, check, prompt and schema loading are in `solution/reviewReading.ts`, which `agentNewReleasePrompt`
`assumptions46` runs too.

Writes `assumptions` on `module.defs.ts` (ids `a1`, `a2`, in order; an empty list is written; the rest of
the file stays) and `pipeline/assumptions74-draft.json` (`response`, `assumptions`, `stillOpen`,
`normalizations`). `finalize80` warns for each `stillOpen` item.

A ref that names nothing is dropped by code (an assumption may keep none) and a number that is no item is
ignored. One retry in the step, for a failed call or an answer with no `assumptions` list. It never fails
the run: any failure, a compile error of the module file included (the file is put back), approves with
`skipReason`. Its state and the one of `onboarding75` are written one after the other (`writeNs5StepState`).
