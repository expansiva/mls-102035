# onboarding75 — onboarding journeys over the finished module

One LLM call with tool `submitNs5Onboarding` (`modelType: reasoning`, no search). Reads the finished L4;
`helpers/ns5Onboarding.ts` picks the initial records, builds the tool schema and assembles the journeys.
Writes `journeys/aboutModule.defs.ts`, one `journeys/gettingStarted<EntityId>.defs.ts` per record, the
whole journey index (new lines at the end) and `pipeline/onboarding75-draft.json`. Before writing: the
`journeys20` gate and the access check over every journey. After the transport retry and one repair, a
failed call or a rejected answer approves with `skipReason` and writes no journey; so does a module that
already has onboarding journeys. A module file that cannot be read fails the step.
