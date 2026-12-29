<!-- mls fileReference="_102035_/l2/agentImproveSolution/practices/reversalLimit.md" enhancement="_blank" -->
# control: reversalLimit

## Idea
An entry that undoes another one is tied to it: it is of the opposite type and never
undoes more than the original.

## When it fits
The module corrects a recorded entry with a new one, such as a reversal, a refund or a
return, and no rule limits the type or the amount of the new entry.

## When it does not fit
- The original entry is changed or cancelled in place, with no new entry.
- The new entry stands alone and undoes nothing.

## What changes in the L4
One rule per decision, cited by the entity of the entries:
- The reversal names the entry it undoes and is of the opposite type.
- The sum of the reversals of one entry never goes above the original amount.
- A reversal is not reversed; a new entry is recorded instead.

## Cost
Someone who reversed the wrong entry has to record the right one again.
