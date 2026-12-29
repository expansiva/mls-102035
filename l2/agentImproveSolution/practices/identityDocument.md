<!-- mls fileReference="_102035_/l2/agentImproveSolution/practices/identityDocument.md" enhancement="_blank" -->
# control: identityDocument

## Idea
The number of a document that identifies a person or a company has its rules written
in the module. The platform keeps the number exactly as it receives it.

## When it fits
The module registers, changes or searches a person or a company by a document number,
and no rule says in which form the number is kept or when it is refused.

## When it does not fit
- The number is the module's own, such as an order, a contract or an item code.
- The module only shows the number and never receives it.

## What changes in the L4
One rule per decision, cited by the entity, for each type of document it accepts:
- Form: how the number is kept. The same form is used to register, change, search and
  find a repeated record. CPF: kept and compared as its 11 digits; the screen shows the
  usual punctuation. CNPJ: kept and compared as its 14 letters and digits, in capitals.
- Check, only for a type with a public rule. CPF: 11 digits, not all equal, with both
  check digits right; otherwise it is refused. CNPJ: 14 characters with both check digits
  right; otherwise it is refused.
- A type with no known rule, such as a passport, is not checked and is kept as typed,
  without spaces at the ends. No letter of any alphabet is removed.
The type of document comes from the list shared by the project. Each code has capital letters
without accent, digits and `_`, starting with a letter: the official acronym when there
is one (CPF, CNPJ, SSN, NIF), the English name when there is not (PASSPORT, NATIONAL_ID).
The country is a field of its own, never part of the code. Sample data follows the rules.

## Cost
People and companies are shared by every module of the organization. Two modules that
keep the same type in different forms do not recognize the same person: use the
sentences above as they are.
