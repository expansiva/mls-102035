# ontology30

## 2026-12-29 (l4_p4_478 s3)

- A module may store its own list on a platform `string`: the gate accepts `enum` with values, and `mergeWithPlatform` stores that field as `enum`. Any other type change stays refused. A platform `enum` value from outside the domain still returns to the platform list.

## 2026-12-29 (l4_p4_478 s2)

- An `object` that stores nothing (every leaf `derived`, groups included, or empty) loses `required`. Applies to a table's `details` and to the module namespace of a role. The role's own `details` and a `ddm` table stay required.
