/// <mls fileReference="_102047_/l4/financeiro/journeys/estornarRecebimentoDoDia.defs.ts" enhancement="_blank"/>

import type { Ns5JourneyArtifact, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const estornarRecebimentoDoDiaJourney = {
  "schemaVersion": "2026-09-10-ns5-journey-v1",
  "journeyId": "estornarRecebimentoDoDia",
  "business": {
    "actorRef": "caixa",
    "title": "Estornar recebimento do dia",
    "goal": "Desfazer um recebimento registrado no mesmo dia e recompor o saldo do título.",
    "icon": "undo-2",
    "entry": {
      "mode": "contextOrLookup"
    },
    "steps": [
      {
        "stepId": "localizarRecebimento",
        "kind": "locate",
        "entity": "Recebimento",
        "title": "Localizar recebimento do dia",
        "description": "Abra o recebimento em mãos ou localize-o entre os recebimentos do dia.",
        "icon": "search"
      },
      {
        "stepId": "conferirRecebimento",
        "kind": "inspect",
        "entity": "Recebimento",
        "title": "Conferir dados do recebimento",
        "description": "Confira a data, o valor, a forma de pagamento e o título vinculado antes de estornar.",
        "icon": "receipt"
      },
      {
        "stepId": "estornarRecebimento",
        "kind": "act",
        "entity": "Recebimento",
        "effect": "transition",
        "transitionRef": "estornar",
        "title": "Estornar recebimento do dia",
        "description": "Estorne o recebimento no mesmo dia em que foi registrado para recompor o saldo do título pelo valor estornado.",
        "icon": "undo-2"
      }
    ],
    "outcome": {
      "statement": "O recebimento do dia é estornado sem perder seu vínculo com o título.",
      "evidence": [
        "Recebimento identificado como estornado.",
        "Saldo do título recomposto pelo valor estornado."
      ]
    }
  }
} as const satisfies Ns5Readonly<Ns5JourneyArtifact>;

export type EstornarRecebimentoDoDiaJourneyType = typeof estornarRecebimentoDoDiaJourney;

export default estornarRecebimentoDoDiaJourney;
