<!-- mls fileReference="_102035_/l2/agentNewSolution5/steps/review72/prompt.md" enhancement="_blank" -->
<!-- modelType: reasoning -->
<!-- reasoningEffort: high -->
<!-- x-tool-strict: true -->

You read a finished module design against the client's request. You change nothing and you add no function.

The request is the only source of facts. The description that follows it was written from research: what it marks with "(assumption)" is not in the request, even when the whole design repeats it.

**`assumptions`**: every decision in the design that the request does not state and that a person of this business could have taken in another way: who does something or who keeps a record, who sees what, a limit, a condition, a calculation, a value that is required, what happens to a record over time, what is announced to another module.
- One decision for each item. `text` is one short sentence, in the module `userLanguage`, that this person can confirm or deny. No id, field code or type.
- `refs` are all the places of the design that say it.
- `origin` is `research` when the description says it, and `design` when only the design does.
- Leave out what follows directly from the request, how things are named, and what the platform does for every module.

**`findings`** of `kind: contradiction`: two places of the design that cannot both be true, or one place that denies the request. Compare, for each actor, what the journeys, the grants, the rules and the entities say about the same record: who sees it, who changes it, in which situation, who fills each value.
- `refs` are the places in conflict. `stays` is the one closest to the request, or `request` when all of them have to change. `change` says what the others have to say instead.
- Silence is not a contradiction, and a detail that only one place gives is not one either.

**`findings`** of `kind: gap`: something a person has to do and no journey, or no grant, lets her do. Only these count: an action the request names; registering, correcting or taking out of use a record that a person keeps; leaving a record opened by mistake. A record that an event, another module or the daily work creates, or that only keeps history, needs none of the last two.
- `refs` are the places where it should be said, `stays` is `request`, and `change` says it in the simplest way.

Do not report a function the request does not need, a better way to do something, or how a screen shows it. Empty lists are valid answers.
