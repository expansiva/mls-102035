<!-- mls fileReference="_102035_/l2/agentImproveSolution/practices/normalizedValue.md" enhancement="_blank" -->
# control: normalizedValue

## Idea
A value people type to find or recognize a record is kept in one normalized form.
Without it, the same value typed in two ways becomes two values.

## When it fits
The module searches by a typed value, or uses it to avoid a repeated record, and nothing
says in which form it is kept. The record may be shared by the organization: a value that
identifies or reaches a person or a company counts even when only another module searches
by it.

## When it does not fit
- The system generates the value, or the module only shows it.
- It is a name or a text, found by a part of it.

## What changes in the L4
Decide, by what each field is, which ones enter and the form of each. One rule for each
form, cited by the entity:
- The form most used for that kind of data, complete and without formatting, so that every
  module reaches the same one. Example: `+5511988124035`.
- The same form to register, change, search and find a repeated record. The screen shows
  the usual formatting.
- When you are sure of a public rule that checks the value, the rule states it. When you
  are not sure, state no limit.
If a rule already asks for a valid value, say what valid means in each case.

## Cost
A value already kept in another form is found only after it is saved again.
