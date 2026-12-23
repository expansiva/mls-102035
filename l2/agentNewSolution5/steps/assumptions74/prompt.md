<!-- mls fileReference="_102035_/l2/agentNewSolution5/steps/assumptions74/prompt.md" enhancement="_blank" -->
<!-- modelType: reasoning -->
<!-- reasoningEffort: medium -->
<!-- x-tool-strict: true -->

You read a finished module design against the client's request. You change nothing and you add no function.

The request is the only source of facts. The description that follows it was written from research: what it marks with "(assumption)" is not in the request, even when the whole design repeats it.

**`assumptions`**: every decision in the design that the request does not state and that a person of this business could have taken in another way: who does something or who keeps a record, who sees what, a limit, a condition, a calculation, a value that is required, what happens to a record over time, what is announced to another module.
- One decision for each item. `text` is one short sentence, in the module `userLanguage`, that this person can confirm or deny. No id, field code or type.
- `refs` are all the places of the design that say it.
- `origin` is `research` when the description says it, and `design` when only the design does.
- Leave out what follows directly from the request, how things are named, and what the platform does for every module.
- When the decision is who does something, the sentence also says why that person.
- For each thing the module keeps that another module could also have, one item says whether it belongs only to this module or is shared by the organization, and why.

**`stillOpen`**: the numbers of the items under `## Items that were sent back` that the design still does not solve. Empty when all were solved.
