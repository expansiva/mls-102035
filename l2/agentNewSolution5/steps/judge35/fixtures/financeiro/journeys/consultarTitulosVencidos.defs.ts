/// <mls fileReference="_102047_/l4/financeiro/journeys/consultarTitulosVencidos.defs.ts" enhancement="_blank"/>

import type { Ns5JourneyArtifact, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const consultarTitulosVencidosJourney = {
  "schemaVersion": "2026-09-10-ns5-journey-v1",
  "journeyId": "consultarTitulosVencidos",
  "business": {
    "actorRef": "gerenteFinanceiro",
    "title": "Consultar títulos vencidos",
    "goal": "Identificar os títulos que continuam com saldo em aberto após o vencimento.",
    "icon": "calendar-clock",
    "entry": {
      "mode": "coldStart"
    },
    "steps": [
      {
        "stepId": "conferirAtrasos",
        "kind": "inspect",
        "entity": "TituloReceber",
        "title": "Conferir títulos em atraso",
        "description": "Consulte diretamente a lista de títulos vencidos com saldo em aberto e confira o pagador, a origem, o vencimento e o saldo de cada título.",
        "icon": "file-text"
      }
    ],
    "outcome": {
      "statement": "O gerente identifica quais títulos estão em atraso e quanto falta receber.",
      "evidence": [
        "Lista de títulos com vencimento ultrapassado e saldo em aberto.",
        "Pagador, origem, vencimento e saldo identificados em cada título listado."
      ]
    }
  }
} as const satisfies Ns5Readonly<Ns5JourneyArtifact>;

export type ConsultarTitulosVencidosJourneyType = typeof consultarTitulosVencidosJourney;

export default consultarTitulosVencidosJourney;
