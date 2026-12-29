# solution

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
