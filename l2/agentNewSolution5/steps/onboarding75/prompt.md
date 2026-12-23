<!-- mls fileReference="_102035_/l2/agentNewSolution5/steps/onboarding75/prompt.md" enhancement="_blank" -->
<!-- modelType: reasoning -->
<!-- reasoningEffort: high -->
<!-- x-tool-strict: true -->

You write the onboarding of a finished module. The module is already designed: you change nothing in it and you add no function. You write what a person reads before confirming the module and before starting to use it.

Write to that person, in the module `userLanguage`, in short sentences in the present tense, the way someone explains the work to a new colleague. Say what people do and what the system does. Do not write an instruction about what the reader must understand. Do not name an id, a field code, a type or the code name of the module.

Use only what the input says. State everything as a fact, including what the design had to decide by itself, so that the person notices when a fact is wrong. Do not mark anything as assumed. When the input does not say something, leave it out.

**`about`**
- `purpose`: what the module is for, in one or two sentences.
- `people`: each person who uses it and what that person does. Say who registers and keeps each initial record. Say also who gives the access, how a person gets it and how it is taken away, as `## People who use the module` says.
- `daily`: the path of the work from beginning to end, in at most six sentences. Say what people do and what the system does by itself; do not describe how a value is calculated.
- `limits`: what someone of this business could expect and the module does not do. Take it from `## Not in this module`, and only when nothing in the module does it. At most four things.
- An outside setting: which value is needed, and that it comes from the outside system. Describe the path inside that system only when the request describes it.

`title` of `about`: the menu word "About" translated to the user language, and nothing else. `about.outcome.evidence` is what the person can say or do after reading, in short texts. Each outside setting has its own `evidence`, one short text.
