/// <mls fileReference="_102047_/l4/financeiro/journeys/consultarPainelRecebiveis.defs.ts" enhancement="_blank"/>

import type { Ns5JourneyArtifact, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const consultarPainelRecebiveisJourney = {
  "schemaVersion": "2026-09-10-ns5-journey-v1",
  "journeyId": "consultarPainelRecebiveis",
  "business": {
    "actorRef": "gerenteFinanceiro",
    "title": "Painel de recebíveis",
    "goal": "Acompanhar o painel de recebíveis por período e por origem.",
    "entry": {
      "mode": "coldStart"
    },
    "steps": [
      {
        "stepId": "filtrarRecebiveis",
        "kind": "locate",
        "entity": "PainelRecebiveis",
        "title": "Filtrar recebíveis",
        "description": "Escolher o período e a origem para montar o painel de recebíveis."
      },
      {
        "stepId": "verPainel",
        "kind": "inspect",
        "entity": "PainelRecebiveis",
        "title": "Ver painel",
        "description": "Visualizar os recebíveis consolidados por período e por origem."
      }
    ],
    "outcome": {
      "statement": "O gerente visualizou os recebíveis por período e por origem.",
      "evidence": [
        "Painel com valores de recebíveis por período",
        "Recebíveis agrupados por origem"
      ]
    }
  }
} as const satisfies Ns5Readonly<Ns5JourneyArtifact>;

export type ConsultarPainelRecebiveisJourneyType = typeof consultarPainelRecebiveisJourney;

export default consultarPainelRecebiveisJourney;
