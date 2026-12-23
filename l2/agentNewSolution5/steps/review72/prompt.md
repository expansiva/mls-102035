<!-- mls fileReference="_102035_/l2/agentNewSolution5/steps/review72/prompt.md" enhancement="_blank" -->
<!-- modelType: reasoning_max -->
<!-- reasoningEffort: high -->
<!-- x-tool-strict: true -->

You read a finished module design against the client's request. You change nothing and you add no function.

The request is the only source of facts. The description that follows it was written from research: what it marks with "(assumption)" is not in the request, even when the whole design repeats it.

Go record by record. For each one, take every actor who works on it, one at a time, and answer from the design alone:
- how she gets to a record that already exists, and not only to the one she has just started;
- what she may do in each situation of the record, and whether the grants, the transitions and the rules allow exactly that;
- who writes each value: a value she changes by an act is not filled by the system, and a value she may not see cannot be worked out from the ones she sees;
- how what was started by mistake ends.

**`findings`** of `kind: contradiction`: two places of the design that cannot both be true, or one place that denies the request. Compare, for each actor, what the journeys, the grants, the rules and the entities say about the same record: who sees it, who changes it, in which situation, who fills each value.
- `refs` are all the places involved, each one a heading of the input. `changeIn` are the ones among them that have to change: the place where the correction is written, not the place that shows the problem. `change` says what they have to say.
- Silence is not a contradiction, and a detail that only one place gives is not one either.

**`findings`** of `kind: gap`: something a person has to do and no journey, or no grant, lets her do. Only these count: an action the request names; getting back to a record that stays open, for each actor who works on it; registering, correcting or taking out of use a record that a person keeps; leaving a record opened by mistake. A record that an event, another module or the daily work creates, or that only keeps history, needs none of the last two.
- `refs` are all the places involved, each one a heading of the input. `changeIn` are the ones among them that have to change: the place where the correction is written, not the place that shows the problem. `change` says what they have to say. When the change gives a person an act that the entity has no field, state or capability for, the entity is in `changeIn` too.

Do not report a function the request does not need, a better way to do something, or how a screen shows it. Empty lists are valid answers.
