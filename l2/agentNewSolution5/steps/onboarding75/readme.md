# onboarding75 — the About journey of the finished module

One LLM call with tool `submitNs5Onboarding` (`modelType: reasoning`, no search). Reads the finished L4;
`helpers/ns5Onboarding.ts` builds the input and the tool schema and assembles the journey.
It runs after `review72` is approved, beside `assumptions74`.

The model writes `about` (purpose, people, daily, and limits when part 2 of the operation is present) and,
only when the integration has outside settings, one text per setting (`outside`). Who gives the access and
how it is removed is part of `about.people`, from `## People who use the module` of the input (absent with
only external actors). The records a module keeps are registered by the settings journeys of `ontology30`,
not here.

Writes `journeys/aboutModule.defs.ts` (`group: "about"`, `explain` steps only, the outside settings at the
end), the whole journey index (the new line at the end) and `pipeline/onboarding75-draft.json` (`response`,
`journeys`). The actor is the first internal one. Before writing: the `journeys20` gate and the access check
over every journey. After the transport retry and one repair, a failed call or a rejected answer approves
with `skipReason` and writes no journey; so does a module that already has `aboutModule`. A module file
that cannot be read fails the step.
