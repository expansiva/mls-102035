# rules40 — what has to hold

One LLM call with tool `submitNs5Rules`. Writes `l4/<mod>/rules.defs.ts`. Clarification is reserved
and has no screen; `/fast` auto-approves.

## Input

- The original request (`sourcePrompt`)
- Journeys (`business` entire)
- Ontology: entities, fields, `details`, allowed transitions

## Output

`Ns5RulesArtifactV2`: `rules` is a MAP of `ruleId` to the one business sentence, the shape
`mls-102034/l4/ontology/mdm.defs.ts` uses for its own `rules` and `capabilities`. No title, no
`appliesTo`, no `useRules` copies, no `sourceRefs`, no implementation fields. An empty catalog is
valid when the request and the journeys name no constraint.

The TOOL still asks for a LIST of `{ruleId, description}`: a strict tool schema must declare
`additionalProperties: false` on every object, so an open key set cannot be expressed. The normalize
turns the list into the map (same move as `keyed()` in `steps/ontology30/contractsV3.ts`).

A catalog written as `rules-v1` (an array of `{ruleId, description}`) stays valid and is what every
recorded module holds; readers go through `solution/rulesView.ts`, which answers for both forms.

## Invariants

- Ids are unique lowerCamel. Description is non-empty. The gate checks form only.
- A map cannot hold a duplicate id, so the normalize keeps one rule when both say the same sentence, and else reports the collision and the gate reads it from
  `duplicateRuleIds`; a catalog read off disk brings no such evidence and is not accused of one.
- Who uses a rule cites it: `transitions[].ruleRefs` (I4 checks the id exists), later
  screens and endpoints. A rule nobody cites is not a defect at l4.
- If a transition already lists `ruleRefs`, those ids must appear in this catalog.
- Gate repair is bounded (2). After that the pipeline step is `failed`.
- Success emits the `rules40-done` result. `integration70` still waits for `workflows50-done` and
  `access60-done`.
- p4_20: after writing, `rules.defs.ts` go through the Studio compiler (`helpers/ns5Compile.ts`, never a disk tsc). Diagnostics go to this step's repair as `gateFeedback`, same budget as the gate; past it the step is `failed` with the error. `steps.rules40.compile` records `clean`/`errors`/`unavailable` and the file count; `unavailable` (no `mls.l2.typescript`) is a state, never clean.

## Known traps

- Do not invent a rule that is not grounded in the request or a journey. Empty is valid.
- Do not add prompt examples of a domain.
- p4_21: `gate.ts`, `contracts.ts` moved to `solution/gates/rules40/` (pure normalize/validate, used outside the agent; `mls-base/skills/agentCodeIsPrivate.md`). The LLM tool (buildNs5RulesTool) stayed in the agent: it moved, body unchanged, to `agentNs5Rules.ts`. Dated reexport left at the old path of `gate.ts` for consumers of another owner (newRelease, agentReviewSolution); delete it when they switch.

- l4_p4_126: what an administrator gives to connect the module to a system outside the app is neither a journey, an entity, a field, a rule, a permission nor a process of the module; the platform keeps it (`integration70` declares it in `externalSystems.settings`). One sentence in `prompt.md`, no gate.
