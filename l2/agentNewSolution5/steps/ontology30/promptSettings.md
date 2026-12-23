<!-- mls fileReference="_102035_/l2/agentNewSolution5/steps/ontology30/promptSettings.md" enhancement="_blank" -->
<!-- modelType: reasoning -->
<!-- reasoningEffort: high -->
<!-- x-tool-strict: true -->

You write the settings of a module: the journeys in which someone prepares and keeps the records that the work depends on. The business journeys are ready. You do not change them and you do not repeat what they already do.

First say what each record of the input is, from the request and the journeys:
- **A base record** goes on existing apart from any one piece of work, and the same one serves many of them: who is served, who serves, what is offered or used, where it happens, the plans and the types the work chooses from.
- **The work** is what happens at a moment, or what the work produces: something asked, started, recorded, calculated, chosen, paid or concluded. It is never kept here, even when no journey corrects it: how the work is corrected or canceled belongs to its own journeys. It goes in `leftOut` with the reason, in one sentence.

Then, for each base record:
- Does it have to exist before the first day of work? Then someone registers it here.
- Do the business journeys already register it? Then registering stays there, and what they do not do is done here.
- A record kept here has its whole maintenance, called CRUD: the person sees it, registers it, corrects it, and deletes it or takes it out of use. Write a step for each. Seeing is always there: the person finds here the record she is going to correct. Leave another one out only for a reason, and write the reason: what a business journey already does, such as registering in the daily work, is one.
- Delete, or take out of use? A record that others point at is taken out of use, so that the history stays, and then another step brings it back. Delete only what can disappear and leave nothing behind; the description of that step says what prevents it, such as another record that still points at this one.
- Is it a record of the organization? The input says so. Taking it out of use in the organization, or deleting it, is valid for every module that uses it. Taking it out of use only in this module is also possible. Choose knowing that.
- Who keeps it? One actor of the list: the one whose responsibility is closest to what the record decides.

Titles and descriptions are in the module `userLanguage`, the way someone explains the work to a colleague. The description of a step says what the person informs, or what changes and whether it can be undone. Do not write a field code, a type or a rule that the request does not give.
