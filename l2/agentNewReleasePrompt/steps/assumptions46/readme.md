# assumptions46 — the assumptions of the version, and what is still open

The last call of the reading, after `review45` and its repairs, before `write50`. Only on a module with
`assumptions`.

**Call.** The one of `assumptions74` (`solution/reviewReading.ts`: same prompt, schema, input and check), over the
version that will be written, with the findings sent back numbered under `## Items that were sent back`. One retry,
as in NS5, for a failed call or an answer with no `assumptions` list.

**Result.** The assumptions of the module are the ones of this answer. An item in `stillOpen` is a warning in the
report and in the answer; so is one whose repair was refused, and all of them when the repairs were dropped. The
other items sent back go only to the report (`review.sent`).

**Nothing refuses the request.** When the retry fails too, the step writes the version, keeps
the assumptions the module had, and every item sent back is a warning, since nothing confirmed it.
