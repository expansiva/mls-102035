# solution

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
