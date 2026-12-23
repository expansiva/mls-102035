/// <mls fileReference="_102035_/l2/solution/lowerCamelId.ts" enhancement="_blank"/>

// l4_p4_422 — an id out of lowerCamel is only form: the code writes what the gate would ask for. Pure, no import.

const MEMBER_ID = /^[a-z][A-Za-z0-9]*$/;

/** An id written with dots, underscores, hyphens or a capital first letter, joined as lowerCamel; else as written. */
export function ns5LowerCamelId(id: string): string {
  if (MEMBER_ID.test(id)) return id;
  const joined = id.split(/[.\-_\s]+/u).filter(Boolean)
    .map((part, index) => (index ? part[0].toUpperCase() + part.slice(1) : part[0].toLowerCase() + part.slice(1)))
    .join('');
  return MEMBER_ID.test(joined) ? joined : id;
}
