# finalize80

## 2026-12-29 (l4_p4_480 s2)

- After the module is listed in `l5/project.json`, document codes of the module are appended to `sharedTypes`. A run that stops before finalize writes nothing. Keys already in the file stay.

## 2026-12-23 (l4_p4_439 s2, pasta)

- After deleting the files, removes the `pipeline/` folder where the program can (`localStor.removeDir`).

## 2026-12-23 (l4_p4_439 s2)

- A run that passed deletes `l4/<mod>/pipeline/` (`pipeline.json` last). The report warnings (code and text) go in the `finalize80-done` result. A failed run deletes nothing. A file that cannot be deleted leaves the module approved and is named in the step message.

## 2026-12-23 (l4_p4_426)

- The run summary copies `resumedFrom` from a pipeline that was resumed.

## 2026-12-23 (l4_p4_425 s1)

- I5 walks the same links as access60 (`anchorPath(…, 'any')`): an `own` grant through a link that may be empty passes. For an external actor it is an I5 warning naming the entity.

## 2026-12-22 (l4_p4_415 s3)

- The integration fit has two new states: `handled` (met, `whenMissing` answers) and `staleSource` (the `from` is not in the published record; its warning says the name and the record). The suggestion to add a field to the producer is gone.

## 2026-12-05 (l4_p4_284 s2)

- After the oracle, the integration fit adds a warning `NS5_FINALIZE_INTEGRATION_FIT` (check I11) per need of a sibling arrival that is not `ok`, and `integrationFit.json` is written in `pipeline/` next to `finalize-report.json`, only when there is a fit to keep (a sibling arrival, a consumer of an event of the module, or a file written before). Errors, `finalStatus` and the report of a module with no sibling relation are unchanged.

## 2026-12-04 (l4_p4_269 s2)

- The oracle input no longer carries `connectionSources` (the catalog source text had no reader after `EXTERNAL_FIELDS_NOT_CHECKED` left); the disk read and `externalCatalogConnectionIds` are gone. The oracle output is unchanged.

## 2026-12-03 (l4_p4_265 s3)

- An oracle failure records `codes` (the `code` of each report error, once each) in `steps.finalize80` next to `error`. The compile-blockers refusal records no `codes`.

## 2026-12-03 (l4_p4_265 s1)

- I3 `ENTITY_WITHOUT_GRANT` now reads `checkJourneyEntityGrants` (journeys and grants to rows, shared with access60); same issues, same code.

## 2026-12-03 (l4_p4_265 s0)

- `EXTERNAL_FIELDS_NOT_CHECKED` is gone (nothing checks external fields since l4_p4_262); `checkExternalEntities` takes `catalogConnectionIds` in place of `catalogs` with `operations`; the field ratchet no longer cites the removed I8.

## 2026-12-03 (l4_p4_262 s2b)

- Removed the I4 branch "Rule X is cited by no entity" (`NS5_RULE_CITED_BY_NO_ENTITY`; the `Unknown rule` branches stay), the I10 branch for a child table written only through an MDM role (`ENTITY_WITHOUT_WRITER`), the I14 own-entity-read check (`OWN_ENTITY_READ_BY_CALL`) and warning `EXTERNAL_FIELD_NOT_DELIVERED`, and check I13 (custom grant warning, `NS5_FINALIZE_I13`; `I13` leaves `NS5_ORACLE_CHECK_IDS`, the others are not renumbered); the New Release repair no longer routes the first two. Tests and readme lines for them are gone.

## 2026-12-03 (l4_p4_261 s1)

- I8 removed on 03/12 (decision 31 of rebuildAll): `checkI8`, its issue code `NS5_FINALIZE_I8_LOGIN_PERSON_WITHOUT_REGISTRATION` and its tests are gone; `I8` leaves `NS5_ORACLE_CHECK_IDS` (the report no longer carries an `I8` check). I9 onwards are not renumbered. The older lines below are history.

## 2026-11-20 (l4_p4_136 s1b)

- I4 on a v3 ontology: every non-platform rule in `rules.defs.ts` must be cited by some entity (`entity.rules` or `transitions[].ruleRefs`). Path `rules.<id>`, message `Rule X is cited by no entity. Cite the rule id in rules of the entity it governs; do not delete the rule`. v2 modules keep the old behaviour (uncited rule is not a defect).

## 2026-11-20 (l4_p4_131 s2)

- I10 mounts `ns5WrittenOutsideJourneys` once and passes it to the resolver; I8 uses the same map for arrival `.has` and still calls the resolver without `outside`.

## 2026-11-20 (l4_p4_129 s1)

- I8 and I10 build the writer plan with `ns5WriterPlanOfOntology` / `ns5WriterViewOfEntity` from `solution/entityWriter.ts`. The checks themselves are unchanged.

## 2026-11-18 (l4_p4_110)

- I1: on an `external` entity, an `act` or `inspect` step needs a `call` row of `integration.connections` whose `usedBy` is `journeyId.stepId`; the step's own effect and the call's `entityRefs`/`effect` are not what ties the two. I10 also counts a record written by a process stage or a `serve` row.

## 2026-10-02 (p4_21)

- p4_21: `gate.ts`, `contracts.ts` moved to `solution/gates/finalize80/` (pure normalize/validate, used outside the agent; `mls-base/skills/agentCodeIsPrivate.md`). Dated reexport left at the old path of `gate.ts`, `contracts.ts` for consumers of another owner (newRelease, agentReviewSolution); delete it when they switch.

## 2026-09-29 (p4_20)

- The oracle runs only when every step that writes a `.defs.ts` recorded `compile.status: clean` (`ns5CompileBlockers`); `unavailable` or a missing record fails finalize80 before the oracle. The run summary carries `counts.compile` (status and file count per step).

## 2026-09-18 (ns5_53)

- I8 gains a fifth form of registration (e): the login person is registered when her entity resolves
  to `writer: 'inbound'` and some `integration.inbound[].writes` names it — the same pair of
  predicates I10 already applies to an inbound entity. A person who arrives with the event that
  created her record (the financeiro payer, born in another module) was being accused of having no
  registration. An inbound whose `writes` does not name her still fails I8, and I10 still fails the
  missing `writes`.

## 2026-09-17 (ns5_49)

- `by: []` is what "no person moves this" looks like since ns5_47's `systemByCollapsed`; the
  `'system'`/`'time'` strings only reach the oracle from a v1/v2 artifact. Two checks were reading the
  strings alone and were therefore unreachable on a v3 module:
  - `taskTransitionByAllows` now lets a `mechanical`/`llm` stage apply a `by: []` transition (it was
    reporting a false I2 error);
  - I6's `NS5_FINALIZE_I6_SYSTEM_TRANSITION_UNOWNED` now warns on a `by: []` transition that no stage
    and no `trigger.event` owns (it was warning about nothing).
- `actorMatches` is unchanged on purpose: a journey `act` on a `by: []` transition is still an I2
  error, because a person does not fire a process transition.

## 2026-09-16

- ns5_43 T5: I1 resolves an `affects`/`entity` path against `record.fields` / `details`;
  I9 measures `uniqueKeys` against the stored columns (v3: the top-level fields, not the
  document); I8 and I10 read a v3 `role` as the papel over an MDM record that v2 called
  `kind: 'mdm'`; I13 unchanged. No new check — the eleven v2 modules replay unchanged.

## 2026-09-12

- I8/I10 use `ns5ResolveEntityWriter`: derived `parent`/`attach` count (attach by the public create act is self-registration).
- I2 structural signal: `requiresTransitions` is `effect: 'transition'`, not a second `act`.
  `create`/`update` still do not fail I2.

- I13 (warning): remaining `custom` grants, one per grant; count is `checks.I13.warningCount`
  (backend does not apply `custom`).
- I10/I8: `writer: 'crud' | 'inbound'` replaces `maintenance: 'crud'`. I11 (warning)
  `NS5_FINALIZE_I11_INBOUND_PENDING_IN_SIBLING` queues
  `l4/<sibling|/organization>/tobe/integration/<requestedBy>--<eventId>.defs.ts`.
  I12 (error): `outbound.on` exists; `plugins.usedBy` exists; platform events are in the catalog.
  Registry module block stores `entities` and outbound `events`.
- I6: a journey `handoff` is covered by a human `journeyRef` (not a screen `stepRef`).
  A `by: system`/`time` transition that is neither `effect: transition` of a
  `mechanical`/`llm` stage nor `trigger.event` warns
  `NS5_FINALIZE_I6_SYSTEM_TRANSITION_UNOWNED` (warning, does not fail).
- I2 also checks `transitionRef` on workflow `mechanical`/`llm` stages (same citation
  + SCC reachability as `act`). I1 cites `trigger.event`, `entityRef`, `transitionRef`,
  `journeyDecisions`.
- I1 no longer checks `authorityRef` (the grant is the capability; `authorities[]` removed).
- I2 is citation + reachability: an `act` with `effect: 'transition'` needs that
  `transitionRef`, actor in `by`, and `from` intersecting states reachable from source-SCC
  births (`NS5_FINALIZE_I2_ACT_WITHOUT_TRANSITION`). `create` is not an error; `update`
  with a declared actor transition is `NS5_FINALIZE_I2_POSSIBLE_MISSING_TRANSITION_REF`
  (warning). Carry-over between journeys is gone.
- I8: a login person is also registered by `maintenance: 'crud'` with an internal-actor grant, or by an `act` of her own external actor (self-registration). Clinic `Profissional` and event `Participant` pass; no crud and no self-write fails.
- I8: an internal-actor write on the login person is `act` entity or `affects` (same writer predicate as I10). Frozen `ordenServicio5` and live `matricularAluno` (`affects: [Aluno]`) pass; empty `affects` fails.

## 2026-09-11

- I10: same writer predicates as ontology30 / access60 (`NS5_FINALIZE_I10`) —
  written entity is an `act` `entity` or `affects`, or `maintenance: 'crud'`;
  crud has an internal-actor grant. Conflicting crud is dropped by ontology30
  normalize.
- I9: each `uniqueKeys` fieldId exists on the entity (`NS5_FINALIZE_I9`). A uniqueness
  claim that lives only in rule prose is not checkable — I9 is the inverse.
- I3: every `access.actors` row has ≥1 journey and ≥1 grant. I1 cites `grant.actorRef`.
  Registry reads actors from access.
- I8: an `own`/`related` grant whose `anchorEntity` is `party: person` needs an
  internal-actor `act` on that entity (not `affects`). Code
  `NS5_FINALIZE_I8_LOGIN_PERSON_WITHOUT_REGISTRATION`. Fixture: live
  `matricularAlunoEmPlano` (`locate` Aluno) fails; `act` Aluno passes.
- I1 accepts a journey `entity`/`affects` that names an id ontology30 lifted into
  `module.details` (`pipeline.json` `ontology30.liftedAggregateEntities` and
  `module.details` still has keys). An unknown id that was not lifted stays an error.
  Fixture: live `acompanharIndicadoresDaAcademia` / `PainelGerencial`.
- I4 is integrity of cited `ruleRefs`: a `transitions[].ruleRefs` id must exist in
  `rules.defs.ts` (error). On v2, an uncited rule is not a defect at l4. I2 does not apply to a
  locate→inspect journey; fixture `consultarMisOrdenes` no longer has the fabricated `act`.
- I2 walks journeys in index order and tracks reachable origin states per entity
  (birth on first create; `any` if first seen via locate/inspect). An `act` on an
  already-provided entity that has lifecycle needs a transition with `by` of the
  journey actor and `from` intersecting reachable states; none ⇒
  `NS5_FINALIZE_I2_ACT_WITHOUT_TRANSITION` naming the step and entity. Live
  `consultarMisOrdenes` (`act` "registrar la consulta") is the failing fixture.
  Further `act`s on the same entity in the same journey are covered by the first
  match. Append-only entities without lifecycle may be written again after locate.
- I7: disk files in `journeys/` and `ontology/` must equal the index plus `index.defs.ts`.
  Difference is `NS5_FINALIZE_I7_ORPHAN_FILE` with the orphan list. Fixture: live
  `comandaRestaurante5` disk before reconcile (19 journeys / index 4) fails; after, passes.
- I2 structural signal (`requiresTransitions` / `requiresBranching`, branching origin) is
  imported from ontology30 (`collectNs5LifecycleSignal`, `ns5LifecycleHasBranchingOrigin`).
  The reachable-origin check (ns5_12) adds `NS5_FINALIZE_I2_ACT_WITHOUT_TRANSITION`.

## 2026-09-10

- First finalize step of agentNewSolution5. Deterministic oracle I1–I6, organization registry
  upsert (`mdmSubtype <- <mod>.<Entity>`), l5 config/project via E10 publishable helpers,
  `pipeline.status: complete`, `runNN_newsolution5.json`. Never dispatches CB/CF. I2 decide is
  kept strict against empty lifecycle (known ontology30 finding, not a finalize80 defect).
