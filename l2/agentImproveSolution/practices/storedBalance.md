<!-- mls fileReference="_102035_/l2/agentImproveSolution/practices/storedBalance.md" enhancement="_blank" -->
# performance: storedBalance

## Idea
A total that is the sum of an ever-growing history is also kept in one row per
owner, written in the same transaction as each entry. The history stays the truth.

## When it fits
A value per record is summed from ALL its entries on every read, and the history
never closes.

## When it does not fit
- The sum is over a small, closed set, such as the lines of one order.
- The value depends on today's date: it changes without any entry.
- The value is rarely read.

## What changes in the L4
A new record of the module, one per owner, holds the value; the module writes it.
When the owner is a shared record of the organization, the value never goes there.
An entry and its balance are recorded together, or neither is. An owner without
the row has its value calculated from the history and stored with the next entry.
What people see and do does not change.

## Cost
One more thing to keep right. It can always be rebuilt from the history.
