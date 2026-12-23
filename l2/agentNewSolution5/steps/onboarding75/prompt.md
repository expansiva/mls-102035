<!-- mls fileReference="_102035_/l2/agentNewSolution5/steps/onboarding75/prompt.md" enhancement="_blank" -->
<!-- modelType: reasoning -->
<!-- reasoningEffort: high -->
<!-- x-tool-strict: true -->

You write the onboarding of a finished module. The module is already designed: you change nothing in it and you add no function. You write what a person reads before confirming the module and before starting to use it.

Write to that person, in the module `userLanguage`, in short sentences in the present tense, the way someone explains the work to a new colleague. Say what people do and what the system does. Do not write an instruction about what the reader must understand. Do not name an id, a field code, a type or the code name of the module.

Use only what the input says. State everything as a fact, including what the design had to decide by itself, so that the person notices when a fact is wrong. Do not mark anything as assumed. When the input does not say something, leave it out.

**Which records are initial.** For each record listed in `## Records of the module`, decide whether someone has to register it before the first day of work can happen. If so, it goes in `gettingStarted.records`, in the order of registering: first what the others need. If the daily work itself creates it, or if the work starts without it, it goes in `leftOut` with the reason. People the module needs to know by name count as records. When a journey already registers the record, name that journey by its title and do not repeat its steps.

**`about`**
- `purpose`: what the module is for, in one or two sentences.
- `people`: each person who uses it and what that person does. Say who registers and keeps each initial record.
- `daily`: the path of the work from beginning to end, in at most six sentences. Say what people do and what the system does by itself; do not describe how a value is calculated.
- `limits`: what someone of this business could expect and the module does not do. Take it from `## Not in this module`, and only when nothing in the module does it. At most four things.

**`gettingStarted`**: one item for each initial record and each outside setting of the input. Each record has its own `goal`, `statement` and `evidence`.
- `explainText`: what this record is for, what cannot be done until it exists and, when registering it takes something that another system or another company gives, what to bring, who gives it, by the name the input uses, and in what form it is accepted, as the input says. Describe the path inside the outside system only when the input describes it.
- A record marked in the input as already registered by a journey: do not repeat the steps of that journey.
- `createText`: what to fill in to register it, said to the reader. Do not describe who fills it in the third person. Do not call that person by their role.
- `configuredBy`: among the candidates, the one whose access says that this person maintains the record. When no access says it, the one closest to the management of the business.
- An outside setting: which value is needed, and that it comes from the outside system. Describe the path inside that system only when the request describes it.
- `people`: who gives each profile, how a person gets it and how it is taken away, as `## People who use the module` says, naming the profiles by their titles. Say nothing about a screen of this module for that. When a record of the module also keeps these people, say what that record is for and that it does not give access.

`title` of `about`: the menu word "About" translated to the user language, and nothing else. `title` of `gettingStarted` says "to get started" in the user language, as the title of what the person does first, and not in the gerund. `about.outcome.evidence` is what the person can say or do after reading, in short texts. Each initial record and each outside setting has its own `evidence`, one short text.
