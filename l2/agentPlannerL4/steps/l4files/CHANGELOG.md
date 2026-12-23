# l4files

## 2026-12-22 (l4_p4_416 s3)

- Created: L2 → L1 and back with what is open, up to three rounds; `/answers` runs the first round of L1 alone.
- The end of a round is the side's `round-<n>.json`, not its step.
- A `see` of a connection whose page changes what it shows of the external entity is added to `changed`
  for L1, without failing L2, whose own comparison reads the entity from the `from` prefix.
