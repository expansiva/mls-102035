<!-- mls fileReference="_102035_/l2/agentImproveSolution/practices/generatedNumber.md" enhancement="_blank" -->
# control: generatedNumber

## Idea
A number the system creates and people read, quote or print has its format written in
the module.

## When it fits
A field is filled by the module, identifies the record to people, and nothing says what
the number looks like.

## When it does not fit
- The identifier is internal and nobody reads it.
- The number comes from outside, such as an invoice or a bank slip.

## What changes in the L4
One rule, cited by the entity, with the format and one example, such as `ABC-2026-0001`:
the prefix, whether it carries the year, whether it starts again each year, and how many
digits. The number never changes and is never used again. Sample data follows the format.

## Cost
The format is hard to change later: numbers already given stay as they are.
