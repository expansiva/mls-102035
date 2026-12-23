# access60

## 2026-12-23 (l4_p4_442 s4)

- `prompt.md` is again the text of `f928922b`. The gate that accepts a link that may be empty stays; the prompt no longer says what that link gives.

## 2026-12-23 (l4_p4_425 s3)

- A `summaryOnly` whose `allowedFields` cover every field and deny none becomes `fullRecord`, as `fieldsOnly` already did.

## 2026-12-23 (l4_p4_425 s1)

- `own` / `assigned` / `related` take a link that may be empty: `anchorPath(…, 'any')` prefers a path of mandatory links, the shortest, and else takes any link. A record with no key is not one of the person's. The default of `anchorPath` stays the mandatory walk (the `custom` check reads it). The mandatory key column of a child counts as a mandatory link (`ns5AccessKeyedRelationships`, over the `field` that `ns5OntologyEdges` now carries).
- Gate: an external actor with `own` through such a link is warning `NS5_ACCESS_OWN_OPTIONAL_LINK`, one per entity. It never asks for a repair.
- Prompt: what an `own` grant reaches when the link may be empty, and the scope `description` says how each entity reaches the person. The human prompt lists every relationship (`## Relationships (anchor walk)`), marking the ones that may be empty.

## 2026-12-23 (l4_p4_424 s1)

- Gate: `NS5_ACCESS_CUSTOM_HAS_ANCHOR` went from error to warning, and only when the actor's own `personEntity` is reachable by required relationships from every entity of the grant; the message names that person. It used to fire on any reachable person plus the actor cited in the prose, and asked for the first reachable person (the client, for a technician who sees "mine or unassigned"), which no answer could satisfy. The description is no longer read.

## 2026-12-08 (l4_p4_337)

- Gate (`accessEntity/contracts.ts`, run by finalize80, access60 and accessStat): an `act` step with `effect: 'create'` on E needs the actor to read, row by row (any exposure but `aggregateOnly`), each record P that E requires (the "one" side of a required `manyToOne` leaving E, or `oneToMany` arriving at E). It is exempt when P is the actor's own `personEntity`. An actor without the `personEntity` key (a file written before it) is unknown, so the rule stays off for it; with the key, empty or not, it runs. The old rule (the entity the step names) did not change: any grant, `aggregateOnly` included, still covers it. Same code `ENTITY_WITHOUT_GRANT`, one issue per actor and P, not repeated when the old rule already marked that pair.

## 2026-12-08 (l4_p4_336)

- Gate: `NS5_ACCESS_CUSTOM_HAS_ANCHOR` is emitted only when the actor of the grant has a non-empty `personEntity` (an actor with `''` or without the key stays `custom`). `NS5_ACCESS_OWN_WITHOUT_PERSON` now covers `own`, `assigned` and `related`, and its message adds that an actor that is not a person in the module keeps `personEntity ""` and takes `organization` or `custom`. Both changes go together: with only the second, the first would send the actor to `related` and the second would refuse it.

## 2026-12-03 (l4_p4_265 s3)

- A failure after the last repair records `codes` in `steps.access60` next to `error`: the gate's error codes plus `ENTITY_WITHOUT_GRANT` when the I3 found a missing grant. The message is unchanged. The compile failure records no `codes`.

## 2026-12-03 (l4_p4_265 s1)

- `agentNs5Access`: the I3 `ENTITY_WITHOUT_GRANT` (`checkJourneyEntityGrants`, the same call finalize80 makes) runs after the access gate; its messages join the gate's in the repair feedback, and a repair is scheduled when either has an issue (same `MAX_REPAIRS`). finalize80 keeps the I3 as a net.

## 2026-12-03 (l4_p4_261 s3)

- `prompt`: removed the sentence that on an aggregate entity `fullRecord` is used for `aggregateOnly`; the `aggregateOnly` definition stays.

## 2026-11-19 (l4_p4_126)

- `prompt`: the same sentence in every step that writes a journey, an entity, a field, a rule, a permission or a process: what an administrator gives to connect the module to a system outside the app is none of them; the platform keeps it and has the screen. Intent only, no gate. `integration70` declares it in `externalSystems.settings`; `module10` and `judge35` write none of those and do not carry it.

## 2026-10-02 (p4_21)

- p4_21: `gate.ts`, `contracts.ts` moved to `solution/gates/access60/` (pure normalize/validate, used outside the agent; `mls-base/skills/agentCodeIsPrivate.md`). The LLM tool (buildNs5AccessTool) stayed in the agent: it moved, body unchanged, to `agentNs5Access.ts`. Dated reexport left at the old path of `gate.ts` for consumers of another owner (newRelease, agentReviewSolution); delete it when they switch.

## 2026-09-29 (p4_20)

- The Studio compiler is the last gate: `access.defs.ts` are compiled after writing; errors go to the repair (same budget), never approved; `steps.access60.compile` records the result for finalize80.

## 2026-09-25 (ns5_69)

- `submitNs5Access` requires `actorPersons` (`actorRef` + `personEntity`, `''` allowed). The LLM
  still does not emit `actors`. access60 merges the map onto the pipeline actors before form
  cleanup and the gate, and writes `personEntity` on every actor. Missing actor → `''` and
  `personEntityMissing`; unknown `actorRef` is dropped.
- `own` / `assigned` whose actor has a personEntity anchors on that person (`anchorFromActor`).
  `related` is left alone. Schema stays `2026-09-12-ns5-access-v3`.
- Gate, only when the key is present: `NS5_ACCESS_PERSON_UNKNOWN`, `NS5_ACCESS_PERSON_NOT_PERSON`,
  `NS5_ACCESS_EXTERNAL_PERSON_REQUIRED`, `NS5_ACCESS_OWN_WITHOUT_PERSON`.

## 2026-09-16

- ns5_43 T3: the generator now feeds the gate what ns5_40 designed — a v3 entity arrives
  with `paths` (every node of `record.fields`), so `NS5_ACCESS_DISCLOSURE_PATH_UNKNOWN` and
  `NS5_ACCESS_DISCLOSURE_IDS_ONLY` apply to what `ontology30` produces and not only to
  hand-written fixtures. The prompt lists the paths instead of a flat field list.

## 2026-09-15 (ns5_40)

- Disclosure addresses the PATH of a record, not only `<Entity>.<fieldId>`: the entity root
  (`Consulta`), a column, a branch (`Paciente.details.person`) and a leaf
  (`Paciente.details.person.birthDate`) are all valid references. `resolvableFieldPaths`
  (`solution/ontologyPaths.ts`) enumerates them for both ontology forms; a v3 entity view carries them
  in `Ns5AccessEntityView.paths`, which replaces `fields`/`details` as the resolvable set.
- `NS5_ACCESS_DISCLOSURE_IDS_ONLY` (warning): a `fieldsOnly` grant that names an entity only by its
  identity while that entity resolves more than its identity. Measured 0 hits over the thirteen v2
  access fixtures (40 grants); the entity that resolves nothing but its id is exempt on purpose.
- `NS5_ACCESS_DISCLOSURE_PATH_UNKNOWN` (error): a reference that is no path of a v3 record.
  A v2 entity keeps answering `NS5_ACCESS_FIELD_UNKNOWN`.
- `derived` does not exclude a path from a disclosure: it is a write-side mark, and a disclosure reads.

## 2026-09-12

- CRUD grant uses `ns5ResolveEntityWriter` (`kind === 'crud'`), same resolution as ontology30 / I10.
- `custom` with a reachable `party: person` whose description cites the actor is
  `NS5_ACCESS_CUSTOM_HAS_ANCHOR` (repair: own/assigned/related + `anchorEntity`).
  `custom` with no Person in the module is warning `NS5_ACCESS_CUSTOM_WITHOUT_PERSON`.
- CRUD grant: `writer: 'crud'` (was `maintenance: 'crud'`). `writer: 'inbound'` does not need a crud grant.
- Artifact is actors + grants (`-access-v3`). `authorities` gone; the grant carries
  `title`/`description`. Gate: unique `grantId`, required `title`. ns5_12 form
  normalizations unchanged; they persist on `pipeline.json` `access60.normalizations[]`.

## 2026-09-11

- `NS5_ACCESS_CRUD_WITHOUT_INTERNAL_GRANT`: an entity with `maintenance: 'crud'`
  must appear in `entityRefs` of a grant whose actor is `internal`.
- Artifact is actors + authorities + grants (`-access-v2`). `profiles` gone;
  grants use `actorRef`. LLM does not emit actors. No `anonymous` (no fixture used it).
- System prompt prepends the MDM skill. `own` reaches the Person whose `mdm_tag`
  login row (namespace `login`) is the session e-mail; `docType`/`docId` is the
  national document and is not the own-anchor.
- Deterministic form cleanup after the LLM payload: `fieldsOnly` whose `allowedFields`
  cover every resolvable field of the grant entities and whose `deniedFields` is empty
  becomes `fullRecord` (lists dropped); `anchorEntity` is removed unless
  `dataScope.mode` is `own` / `assigned` / `related`. Both land on `draft.normalizations[]`.
  The gate then requires `fieldsOnly` / `summaryOnly` lists to be a proper restriction
  (`NS5_ACCESS_DISCLOSURE_FIELDS`). Live access of the three measured modules is the fixture.

## 2026-09-10

- First access step of agentNewSolution5: profiles, authorities and grants with structured
  disclosure (`allowedFields` / `deniedFields` as `Entity.field`) and a derivable person
  `anchorEntity` for `own` / `assigned` / `related`. Tool `submitNs5Access`, gate, repair <= 2,
  persist `access.defs.ts`. Path is `anchorPath()`, tested, not stored. A run then stops at
  `awaitingStep: finalize80`.

## 2026-11-25 (l4_p4_151)

- `prompt`: removed the sentence that forbade the access key of an outside system as data of the module; where the key lives is the module prompt's choice (owner, 2026-11-25).
