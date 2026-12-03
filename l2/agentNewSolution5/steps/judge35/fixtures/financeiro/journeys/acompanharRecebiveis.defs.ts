/// <mls fileReference="_102047_/l4/financeiro/journeys/acompanharRecebiveis.defs.ts" enhancement="_blank"/>

import type { Ns5JourneyArtifact, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const acompanharRecebiveisJourney = {
  "schemaVersion": "2026-09-10-ns5-journey-v1",
  "journeyId": "acompanharRecebiveis",
  "business": {
    "actorRef": "gerenteFinanceiro",
    "title": "Acompanhar painel de recebíveis",
    "goal": "Acompanhar no painel os recebíveis da organização por período e por origem.",
    "icon": "chart-column",
    "entry": {
      "mode": "coldStart"
    },
    "steps": [
      {
        "stepId": "filtrarRecebiveis",
        "kind": "locate",
        "entity": "TituloReceber",
        "title": "Filtrar período e origem",
        "description": "Delimite os títulos a receber pelo período e pela origem da cobrança.",
        "icon": "filter"
      },
      {
        "stepId": "analisarPainel",
        "kind": "inspect",
        "entity": "TituloReceber",
        "title": "Analisar painel de recebíveis",
        "description": "Consulte os valores dos recebíveis no painel e compare as origens no período selecionado.",
        "icon": "chart-column"
      }
    ],
    "outcome": {
      "statement": "O gerente acompanha os recebíveis da organização no recorte escolhido.",
      "evidence": [
        "Período e origens consultados identificados no painel.",
        "Valores dos recebíveis apresentados por origem."
      ]
    }
  }
} as const satisfies Ns5Readonly<Ns5JourneyArtifact>;

export type AcompanharRecebiveisJourneyType = typeof acompanharRecebiveisJourney;

export default acompanharRecebiveisJourney;
