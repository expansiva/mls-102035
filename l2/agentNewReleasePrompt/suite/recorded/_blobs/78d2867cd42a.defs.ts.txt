/// <mls fileReference="_102047_/l4/financeiro/journeys/estornarRecebimento.defs.ts" enhancement="_blank"/>

import type { Ns5JourneyArtifact, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const estornarRecebimentoJourney = {
  "schemaVersion": "2026-09-10-ns5-journey-v1",
  "journeyId": "estornarRecebimento",
  "business": {
    "actorRef": "caixa",
    "title": "Estornar recebimento",
    "goal": "Estornar um recebimento feito no mesmo dia, revertendo a baixa no título.",
    "entry": {
      "mode": "contextOrLookup"
    },
    "steps": [
      {
        "stepId": "localizarRecebimento",
        "kind": "locate",
        "entity": "Recebimento",
        "title": "Localizar recebimento",
        "description": "Encontrar o recebimento pelo pagador, data ou método."
      },
      {
        "stepId": "consultarRecebimento",
        "kind": "inspect",
        "entity": "Recebimento",
        "title": "Consultar recebimento",
        "description": "Ver o valor, o método e o título vinculado ao recebimento."
      },
      {
        "stepId": "estornar",
        "kind": "act",
        "entity": "Recebimento",
        "effect": "transition",
        "transitionRef": "estornar",
        "title": "Estornar recebimento",
        "description": "Reverter o recebimento do mesmo dia e restaurar o saldo do título."
      }
    ],
    "outcome": {
      "statement": "O recebimento foi estornado e o título voltou ao estado anterior.",
      "evidence": [
        "Recebimento marcado como estornado",
        "Saldo do título restaurado"
      ]
    }
  }
} as const satisfies Ns5Readonly<Ns5JourneyArtifact>;

export type EstornarRecebimentoJourneyType = typeof estornarRecebimentoJourney;

export default estornarRecebimentoJourney;
