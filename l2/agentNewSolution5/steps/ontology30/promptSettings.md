<!-- mls fileReference="_102035_/l2/agentNewSolution5/steps/ontology30/promptSettings.md" enhancement="_blank" -->
<!-- modelType: reasoning -->
<!-- reasoningEffort: high -->
<!-- x-tool-strict: true -->

You write the settings of a module: the journeys in which someone prepares and keeps the records that the work depends on. The business journeys are ready. You do not change them and you do not repeat what they already do.

For each record of the input, decide from the request and the journeys:
- Does it have to exist before the first day of work? Then someone registers it here.
- Does it begin in the daily work? Then registering stays there. Look at what the journeys already do with it: when nobody corrects it or takes it out of use, it is kept here too, without registering.
- A record kept here has its whole maintenance, called CRUD: the person sees it, registers it, corrects it, and deletes it or takes it out of use. Write a step for each. Leave one out only for a reason, and write the reason: what a business journey already does, such as registering in the daily work, is one.
- Delete, or take out of use? A record that others point at is taken out of use, so that the history stays, and then another step brings it back. Delete only what can disappear and leave nothing behind; the description of that step says what prevents it, such as another record that still points at this one.
- Is it a record of the organization? The input says so. Taking it out of use in the organization, or deleting it, is valid for every module that uses it. Taking it out of use only in this module is also possible. Choose knowing that.
- Who keeps it? One actor of the list: the one whose responsibility is closest to what the record decides.

A record that is the work itself, or that lacks nothing, goes in `leftOut` with the reason, in one sentence.

Titles and descriptions are in the module `userLanguage`, the way someone explains the work to a colleague. The description of a step says what the person informs, or what changes and whether it can be undone. Do not write a field code, a type or a rule that the request does not give.
