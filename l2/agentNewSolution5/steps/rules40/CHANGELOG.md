# rules40

## 2026-12-29 (l4_p4_478 s5)

- Two cited ids that state the same decision become one rule. The other id goes in `replaces` and is written back onto the entities and onto `citedRules`. A `replaces` entry that was not cited, that names a platform rule, that names a rule this answer also keeps, or that loops, is ignored.
- The request lists each cited id with the entity and the transition that cite it.
- The id swap no longer adds `transitions: []` to a role or a table without states.

## 2026-12-28 (l4_p4_475 s1)

- `prompt`: a description states one decision. Two decisions are two rules. An exception is a rule of its own, and its sentence names the `ruleId` it is an exception to.

## 2026-12-23 (l4_p4_442 s4)

- `prompt.md` is again the text of `f928922b`. The code that cites a rule on the entity whose writing it refuses stays.

## 2026-12-23 (l4_p4_427, items 8 and 9)

- The entity of `governs` always cites the rule; the citation the ontology had on another one stays.
- `prompt`: a rule belongs to the entity whose writing it refuses; the sentence on taking a record out of use is its own paragraph.

## 2026-12-23 (l4_p4_427)

- `prompt`: a rule that compares a kept value with a calculated one says at which acts it is checked.

## 2026-12-23 (l4_p4_425 s3)

- A `ruleId` written twice with the same sentence is one rule (`repeatedRuleDropped`); with another sentence it is still `NS5_RULES_ID_DUPLICATE`.

## 2026-12-22 (l4_p4_420 s2)

- `prompt`: a journey that takes a record out of use asks for one rule on what can no longer be done with it and one on whether it can be taken out of use while something open depends on it.

## 2026-12-03 (l4_p4_265 s3)

- A step that fails on a gate after the last repair records `codes` (the codes of the error issues that rejected it, once each) in its `pipeline.json` state next to `error`; the message is unchanged. The compile failure and any failure with no check behind it record no `codes`.

## 2026-11-20 (l4_p4_136 s1a)

- Each tool item carries a required `entityId` (the entity the rule governs). `normalizeNs5RulesPayload`
  returns `governs`; the gate `NS5_RULES_ENTITY` refuses an uncited rule whose `entityId` is missing or
  not in the ontology (absent context = no check). After the gate, the step appends the id onto that
  v3 entity's `rules` and rewrites only those files. `rules.defs.ts` stays the map of id → sentence.

## 2026-11-19 (l4_p4_126)

- `prompt`: the same sentence in every step that writes a journey, an entity, a field, a rule, a permission or a process: what an administrator gives to connect the module to a system outside the app is none of them; the platform keeps it and has the screen. Intent only, no gate. `integration70` declares it in `externalSystems.settings`; `module10` and `judge35` write none of those and do not carry it.


## 2026-10-02 (p4_21)

- p4_21: `gate.ts`, `contracts.ts` moved to `solution/gates/rules40/` (pure normalize/validate, used outside the agent; `mls-base/skills/agentCodeIsPrivate.md`). The LLM tool (buildNs5RulesTool) stayed in the agent: it moved, body unchanged, to `agentNs5Rules.ts`. Dated reexport left at the old path of `gate.ts` for consumers of another owner (newRelease, agentReviewSolution); delete it when they switch.

## 2026-09-29 (p4_20)

- The Studio compiler is the last gate: `rules.defs.ts` are compiled after writing; errors go to the repair (same budget), never approved; `steps.rules40.compile` records the result for finalize80.

## 2026-09-21 (ns5_67)

- Platform rules (`mdm.rules`, same import ontology30 uses) are not restated. `citedRules` is
  partitioned before the prompt: catalog ids go as data labeled "platform rules already defined by
  the platform — cite them, never restate or rename them"; only the rest are produced. `prompt.md`
  gained that one label line. A payload id that matches a catalog id without case and without
  hyphens/underscores is discarded with `normalizations[] { kind: 'platformRuleNotRestated' }`.
  Case between module ids stays ns5_56 (`citedIdSpellingAdopted`). Measured on
  `mensalidadesAcademia`: kebab `rule-foreign-namespace-refused` was rewritten as
  `ruleForeignNamespaceRefused`.

## 2026-09-18 (ns5_56)

- A ruleId this step receives CITED (`pipeline.ontology30.citedRules`) belongs to whoever cited it:
  when the payload returns the same id with a different CASE, `normalizeNs5RulesPayload` adopts the
  cited spelling and records `normalizations[] { kind: 'citedIdSpellingAdopted' }` (copied into
  `pipeline.rules40.normalizations`). Only case — a genuinely different id stays untouched and remains
  an I4 error. Measured on `compras`: cited `pedidoDeveTerFornecedorEItens`, written back `…Eitens`,
  and finalize80 I4 compares exact strings.

## 2026-09-16 (ns5_45)

- The artifact is `rules-v2` (`2026-09-16-ns5-rules-v2`): `rules` is a MAP of `ruleId` to the one
  business sentence, aligned with `mls-102034/l4/ontology/mdm.defs.ts`. `rules-v1` (the array) stays
  valid and is what the thirteen recorded modules hold; `solution/rulesView.ts` is the one reading for
  both forms and `Ns5RulesAny` the union. The tool keeps asking for a list — an open key set is not
  expressible in a strict tool schema — and the normalize converts. The gate now validates the map and
  takes the duplicate ids from the normalize, since the map itself cannot carry a collision.
- The repair prompt shows the saved draft as a LIST (`ns5RulesToolPayload`), not verbatim: what is on
  disk is now the artifact (a map, with a `schemaVersion` the strict tool schema does not accept) and
  the model is asked to submit that draft back.

## 2026-09-16

- ns5_43 T2: the prompt carries `pipeline.ontology30.citedRules[]` under "rules the
  ontology cited; keep these ids", merged with the `ruleRefs` of the transitions.
  A v3 entity prints its record as paths; finalize80 I4 still confirms the ids resolve.

## 2026-09-11

- Catalog is `{ruleId, description}` only. `title` and `appliesTo` removed (they had
  no reader outside this gate). Gate: unique lowerCamel ids, non-empty description,
  nothing else. Time-without-citing-rule left with appliesTo. Consumers cite
  `ruleId` (`transitions[].ruleRefs`, later screens/endpoints).

## 2026-09-10

- First rules step of agentNewSolution5: prose catalog with `ruleId` + `appliesTo` references
  (entities, fields including `details.<name>`, transitions, journeys). Tool `submitNs5Rules`,
  gate, repair <= 2, persist `rules.defs.ts`. Time transitions without a citing rule fail
  `NS5_RULES_TIME_WITHOUT_RULE`. A run then stops at `awaitingStep: workflows50`.

## 2026-11-25 (l4_p4_151)

- `prompt`: removed the sentence that forbade the access key of an outside system as data of the module; where the key lives is the module prompt's choice (owner, 2026-11-25).
