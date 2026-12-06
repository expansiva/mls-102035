/// <mls fileReference="_102047_/l4/financeiro/journeys/consultarTitulosVencidos.defs.ts" enhancement="_blank"/>

import type { Ns5JourneyArtifact, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const consultarTitulosVencidosJourney = {
  "schemaVersion": "2026-09-10-ns5-journey-v1",
  "journeyId": "consultarTitulosVencidos",
  "business": {
    "actorRef": "gerenteFinanceiro",
    "title": "Títulos vencidos",
    "goal": "Consultar os títulos vencidos e acompanhar a inadimplência.",
    "entry": {
      "mode": "coldStart"
    },
    "steps": [
      {
        "stepId": "filtrarVencidos",
        "kind": "locate",
        "entity": "Titulo",
        "title": "Filtrar vencidos",
        "description": "Listar os títulos vencidos e ainda não quitados."
      },
      {
        "stepId": "consultarTitulo",
        "kind": "inspect",
        "entity": "Titulo",
        "title": "Consultar título",
        "description": "Ver o pagador, valor, dias de atraso e origem do título vencido."
      }
    ],
    "outcome": {
      "statement": "O gerente identificou os títulos vencidos e seus pagadores.",
      "evidence": [
        "Lista de títulos vencidos",
        "Dias de atraso e origem de cada título"
      ]
    }
  }
} as const satisfies Ns5Readonly<Ns5JourneyArtifact>;

export type ConsultarTitulosVencidosJourneyType = typeof consultarTitulosVencidosJourney;

export default consultarTitulosVencidosJourney;
