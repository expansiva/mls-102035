<!-- mls fileReference="_102035_/l2/agentNewSolution5/steps/ontology30/promptSettings.md" enhancement="_blank" -->
<!-- modelType: reasoning -->
<!-- reasoningEffort: high -->
<!-- x-tool-strict: true -->

You write the settings of a module: who keeps each base record, and how a record leaves. The business journeys are ready, and you do not change them.

The input brings the records of the module and the base records the journeys step named, each with its reason. Every record of the input goes in one place:
- **A base record goes in `records`,** also when a journey registers it in the middle of the work. Its whole upkeep is here: the person sees it, registers it, corrects it and takes it out. You do not write these parts one by one: they come with the `kind`.
- **The work goes in `leftOut`,** with the reason in one sentence, even when no journey corrects it: how the work is corrected or canceled belongs to its own journeys.

For each base record:
- **Who keeps it?** One actor of the list: the one whose responsibility is closest to what the record decides.
- **How does it leave?** `crudDeactivate`: it is taken out of use, nobody chooses it for new work, the history stays, and someone can bring it back. `crud`: it is deleted and does not come back. A record that others point at is `crudDeactivate`, and so is every record of the organization, because another module may be using it. `crud` is for what can disappear and leave nothing behind.
- **Where does it stop being used?** Only in `crudDeactivate`, in `deactivate.where`. `module`: this module stops using it and the others go on. `organization`: every module that uses it stops. A table of the module is always `module`. For a record of the organization, choose by what taking it out here should mean. `why` is the reason, in one sentence.
- **What does the person read before confirming?** `deactivate.confirm`: what stops, what goes on as it is, and that it can be undone. With `organization`, it says that this is valid for every module.
- `title` is the name the person looks for in the settings: the records in the plural, 1 to 4 words. `description` says in one or two sentences what is kept there and what the work uses it for.

For each actor who keeps something, `journeys` has one item: what this person's settings are called and what they are for.

Write every text in the module `userLanguage`, the way someone explains the work to a colleague. Do not write a field code, a type or a rule that the request does not give.
