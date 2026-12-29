# ontology30

## 2026-12-29 (l4_p4_486 s1)

- `FIELD_V3_KEYS` accepts `indexedIn` on a v3 field. The platform field type is the one that declares it.

## 2026-12-29 (l4_p4_478 s4)

- `precision` is an optional integer from 0 to 18 on a v3 `number` or `money` field (`Ns5OntologyFieldV3`). `normalizeField` and `mergeWithPlatform` keep it only then; any other type or an invalid number drops it, with no error. Absent means not declared. The platform field type does not gain it.

## 2026-12-29 (l4_p4_478 s3)

- A module may store its own list on a platform `string`: the gate accepts `enum` with values, and `mergeWithPlatform` stores that field as `enum`. Any other type change stays refused. A platform `enum` value from outside the domain still returns to the platform list.

## 2026-12-29 (l4_p4_478 s2)

- An `object` that stores nothing (every leaf `derived`, groups included, or empty) loses `required`. Applies to a table's `details` and to the module namespace of a role. The role's own `details` and a `ddm` table stay required.
