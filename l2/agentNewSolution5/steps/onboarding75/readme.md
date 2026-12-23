# onboarding75 — onboarding journeys over the finished module

One LLM call with tool `submitNs5Onboarding` (`modelType: reasoning`, no search). Reads the finished L4;
`helpers/ns5Onboarding.ts` lists the candidate records, builds the tool schema and assembles the journeys.
It runs after `review72` is approved, beside `assumptions74`.

Candidates, by code: every entity that is not external, not `inbound`, not recalculated (`ddm`: every
field `derived`) and has no `initialData`; each with the journey that already registers it and the records
with a required link to it. The model answers `gettingStarted.records`, the initial ones in the order of
registering, and `gettingStarted.leftOut` with the reason; every candidate is in exactly one of the two,
or the answer goes back with the reason. The mode stays by code: an `act` of creating only when no journey
registers the record, its `writer` is `crud` and an internal actor has access to it.

With an internal actor, `gettingStarted.people` becomes `journeys/gettingStartedPeople.defs.ts`, the first after
`aboutModule`, with one `explain` step: who gives each profile of the module (access is given in the
organization, outside the module). The input carries `## People who use the module`. With only external
actors there is no such journey.

Writes `journeys/aboutModule.defs.ts`, one `journeys/gettingStarted<EntityId>.defs.ts` per initial record,
the whole journey index (new lines at the end) and `pipeline/onboarding75-draft.json` (`response`,
`leftOut`, `journeys`). Before writing: the `journeys20` gate and the access check over every journey.
After the transport retry and one repair, a failed call or a rejected answer approves with `skipReason`
and writes no journey; so does a module that already has onboarding journeys. A module file that cannot
be read fails the step.
