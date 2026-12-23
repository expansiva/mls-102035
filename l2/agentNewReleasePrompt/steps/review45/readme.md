# review45 — reads the edited L4 against the request and lists what is wrong

Runs after `gate40`, only when `module.defs.ts` has `assumptions` (an empty list counts) and the edit changed a
file. Any other module goes from `gate40` to `write50` as before. The reading is two calls, this one and
`assumptions46`, both of `solution/reviewReading.ts`.

**Call.** The findings call of `review72`: its prompt, schema and check, over the edited L4, with the new request
already the last of `laterRequests`. This step adds, in code, the boolean `fromLatest` to each finding of the
schema and appends to the prompt what it means (`NRP_FROM_LATEST_PROMPT` in `contracts.ts`). One retry, as in NS5,
for a failed call or an answer with no `findings` list, with the reason under `## Deterministic repair required`.

**What counts.** A finding counts when one of its refs names an item that is new or has other content after this
request (a field named in the short form is compared as the field), or when `fromLatest` is true. The second
covers what a removal leaves behind: the removed item cannot be named and what stayed did not change. The others
were there before and go only to the report.

**Back to the edit, once.** The owners are the kinds of `changeIn`, in the order journeys, workflows, ontology,
rules, access, integration: `gate40` runs one repair call for each, with `text` and `change` as the reason and the
other refs, with their content, as what stays. Then `gate40` checks and `assumptions46` runs. **Nothing reads the
findings again.** A counted finding with no `changeIn` or no `change` goes to no repair: it is a warning.

**Nothing refuses the request.** When the retry fails too, it warns and goes on to
`assumptions46`. A repair that is refused leaves its kind as it was, and its findings are warnings whatever the
assumptions call says. If no repair is accepted, or the check cannot take them, the version that was read goes on
and every finding sent back is a warning.

**State.** `pipeline/newReleasePrompt-review.json`: `payload`, the version the next call reads, and `found`: the
version this step read (`read`), the findings `sent`, `unsent` and `older`, the `refused` kinds and the failures.
The gate cursor carries `review` (the kinds sent back, the ones still to run, the refused ones). The step prompts
carry no artifact.
