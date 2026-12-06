/// <mls fileReference="_102047_/l4/financeiro/journeys/emitirExtrato.defs.ts" enhancement="_blank"/>

import type { Ns5JourneyArtifact, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const emitirExtratoJourney = {
  "schemaVersion": "2026-09-10-ns5-journey-v1",
  "journeyId": "emitirExtrato",
  "business": {
    "actorRef": "gerenteFinanceiro",
    "title": "Emitir extrato",
    "goal": "Emitir o extrato de um pagador com seus títulos e recebimentos.",
    "entry": {
      "mode": "coldStart"
    },
    "steps": [
      {
        "stepId": "escolherPagador",
        "kind": "locate",
        "entity": "Pagador",
        "title": "Escolher pagador",
        "description": "Encontrar o pagador por nome ou documento."
      },
      {
        "stepId": "verExtrato",
        "kind": "inspect",
        "entity": "Extrato",
        "title": "Ver extrato",
        "description": "Visualizar e exportar o extrato do pagador com seus títulos e recebimentos."
      }
    ],
    "outcome": {
      "statement": "O extrato do pagador foi emitido com seus títulos e recebimentos.",
      "evidence": [
        "Extrato com títulos e recebimentos do pagador",
        "Extrato exportável"
      ]
    }
  }
} as const satisfies Ns5Readonly<Ns5JourneyArtifact>;

export type EmitirExtratoJourneyType = typeof emitirExtratoJourney;

export default emitirExtratoJourney;
