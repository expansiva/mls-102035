# judge35 fixtures

- `candidates-12.json` — journeys / ontology transitions / processes of the twelve v4 modules
  (compras, manutencaoFrota, ordenServicio from `ns5_leva_v4_r2`; the rest from `ns5_leva_v4`).
  Input of `collectNs5JudgeCandidates`. Not a flow-v2 replay pack.
- `locacaoEquipamentos-before.json` — the locacao slice of that pack, before ns5_63 regenerates it.
  Includes the four index relationships (`contratoLocacaoEquipamentos` is the N:N the coverage
  hint/gate uses).
- `locacaoEquipamentos-after.json` — ns5_63 regenerated slice: Equipamento has no lifecycle,
  written `emManutencao` (boolean) and derived `situacaoAtual`, plus the module rules. Input of
  the written-switch collector (one candidate: `Equipamento.emManutencao`).
- `financeiro/` — the `financeiro` of the rebuildAll batch (mls-102047@3cbdfb78), input of
  `decideOpenIssue.test.ts` (l4_p4_265 s2b). `module.defs.ts`, `workflows.defs.ts` and `journeys/*` are literal
  copies. The batch stopped in ontology30 and left no ontology, so `ontology/*.defs.ts` and `pipeline.json`
  (`steps.ontology30.openIssues` with the `NS5_ONTOLOGY_DECIDE_NEEDS_BRANCH` of `Recebimento`) are the output of
  the real ontology30 finalize at its last own round on the drafts of `../../ontology30/fixtures/financeiro/`.
