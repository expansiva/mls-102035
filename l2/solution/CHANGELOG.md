# solution

## 2026-12-30 (l4_p4_503 s3)

- `writeDefs` reads the file in place, without requiring it, and writes `stampDefsCreatedAt`. An equal rewrite keeps that text. `writeSourceText` and `writeText` are unchanged.

## 2026-12-30 (l4_p4_503 s1)

- `withoutDefsCreatedAt` / `stampDefsCreatedAt` (`solution/helpers/defsCreatedAt.ts`) compare and stamp the creation line in memory, with `\n` or `\r\n`. Nothing writes it yet.

## 2026-12-30 (l4_p4_502, layer seal)

- `/apply` repeated after a stop was refused with `module-layers.seal_conflict`: the layer seal was read in locale order and written in code order. It is read in the order it is written.

## 2026-12-30 (l4_p4_502 s2)

- Defs of a layer are done when its `tobe_` has no task without `failed`. Absent is none; a file that cannot be read is an error with the path. A task still open repeats and names it. A run still open in the log refuses. The defs verdict answers no pendencies. `moduleLayerFinished`, `moduleLayerHalfDone`, `defsL2`, `defsL1` and `writtenAfter` are gone. Materialization is unchanged. The close reads each version's own `tobe_`. `emptyTobe` keeps a task with `failed` or deletes the file, and a leftover note goes to that layer's notebook. A creation can be closed while there is nothing in `releases/`: its layers come from the plan (screens: a page; server: an operation or a table), and a task without `failed` refuses it by name. A close that is not ready writes nothing under `releases/`.

## 2026-12-30 (l4_p4_497 s4)

- An accepted implementation stores `layers` (`all`, `listed` or `none`) from the effort `lists`. Absent `layers` is both `all`. With `layers`, that field says whether a layer has commands. The live list is defs of L2, defs of L1 (`/rebuild` when `all`, `/listed` when `listed`), code of L1, code of L2. A layer `none` has none. `/rebuild` and `/listed` repeat while any file sits in `l1/<m>/pipeline/`; without one, layer 1 answers. `moduleLayerFinished` looks only at `pipeline/agentDefsL<n>`. A `runAgents` phase does not wait for `agentMaterializeL2` when that phase is not in the list.

## 2026-12-29 (l4_p4_486 s1)

- A v3 field may carry `indexedIn`. The catalog line of a value type prints it among the marks (`indexedIn <target>`). A field without the mark prints the same line as before.

## 2026-12-29 (l4_p4_481 s2)

- `formatNs5PlatformCatalog` and `formatNs5PlatformStartingPoint` leave out `ContactChannel` and `HasContact`. They stay valid for a module that already uses them. The gate is unchanged.

## 2026-12-29 (l4_p4_481 s1)

- `adoptSharedTypes`: a role with `details.base.contacts` receives the three fields of the platform type `Contact`. `type` is an enum of every project contact code; a title already written stays, and a code without one stays the code. A missing `label` is filled in. A role without `contacts` is unchanged. An empty `contact` list counts as absent. The request section is written by `formatSharedTypes`, for the New Solution and the New Release.
- `fixtures/ontology30/agendaClinica-v3`: `Paciente` and `Profissional` store `contacts` as `of: "Contact"`, with those three fields and the four codes, and without `derived`. `Paciente` no longer declares `link.contact`, and `locate.byContact` no longer names a contact record.

## 2026-12-29 (l4_p4_480 s3)

- `applyL4Revision`: after the version is accepted, document codes of the applied L4 are merged into `l5/project.json`. A write that fails leaves the change applied and is reported on the result.

## 2026-12-29 (l4_p4_480 s1)

- `sharedTypes`: read, spell and merge the project document and contact codes in `l5/project.json`. A role's `docType` enum takes the list spelling. A code the format cannot hold stays as it came.

## 2026-12-29 (l4_p4_478 s5)

- `rules40`: reading a catalog returns the map of a cited id to the rule id that stayed. `ruleRefs` names only a rule that allows, refuses or calculates something in that move.

## 2026-12-29 (l4_p4_478 s6)

- The level-1 catalog no longer carries `docTypes`. The platform dropped that list.

## 2026-12-29 (l4_p4_478 s4)

- `Ns5OntologyFieldV3.precision`: optional decimal places on a module field. The platform field type is unchanged.
