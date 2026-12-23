# operation15 — how the request works

One LLM call with tool `submitNs5Operation` (`modelType: agent_high`, web search). Writes
`pipeline/operation15-draft.json` and `pipeline/operation.md`. No `actors` key. After the transport
retry and the form repairs (at most 2), a failed call or an empty part 1 approves with `skipReason`,
writes the reason in `operation.md` and does not leave a valid draft. An empty source list approves
with a warning.

On approval it also writes `research` into `module.defs.ts` (part 1, part 2 and sources, whole) and
compiles the file; a skipped step writes no field.
