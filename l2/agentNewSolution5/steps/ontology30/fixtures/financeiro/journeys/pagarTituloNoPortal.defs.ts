/// <mls fileReference="_102047_/l4/financeiro/journeys/pagarTituloNoPortal.defs.ts" enhancement="_blank"/>

import type { Ns5JourneyArtifact, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const pagarTituloNoPortalJourney = {
  "schemaVersion": "2026-09-10-ns5-journey-v1",
  "journeyId": "pagarTituloNoPortal",
  "business": {
    "actorRef": "pagador",
    "title": "Pagar título pelo portal",
    "goal": "Pagar com cartão o saldo em aberto de um título próprio no portal.",
    "icon": "credit-card",
    "entry": {
      "mode": "contextOrLookup"
    },
    "steps": [
      {
        "stepId": "localizarTituloAberto",
        "kind": "locate",
        "entity": "TituloReceber",
        "title": "Localizar meu título aberto",
        "description": "Abra o título em mãos ou localize-o entre seus próprios títulos com saldo em aberto no portal.",
        "icon": "search"
      },
      {
        "stepId": "conferirValorPagar",
        "kind": "inspect",
        "entity": "TituloReceber",
        "title": "Conferir valor a pagar",
        "description": "Confira a origem, o vencimento e o saldo em aberto do título antes de pagar.",
        "icon": "file-text"
      },
      {
        "stepId": "pagarComCartao",
        "kind": "act",
        "entity": "Recebimento",
        "effect": "create",
        "title": "Pagar título com cartão",
        "description": "Pague o saldo do título com cartão via Stripe para que o recebimento confirmado dê baixa no título.",
        "icon": "credit-card"
      },
      {
        "stepId": "conferirPagamento",
        "kind": "inspect",
        "entity": "Recebimento",
        "title": "Conferir resultado do pagamento",
        "description": "Consulte o resultado do pagamento e confira o recebimento vinculado ao título quando houver confirmação.",
        "icon": "circle-check"
      }
    ],
    "outcome": {
      "statement": "O pagamento com cartão confirmado quita o título próprio no portal.",
      "evidence": [
        "Recebimento com cartão confirmado e vinculado ao título do pagador.",
        "Título com saldo zerado após a confirmação do pagamento."
      ]
    }
  }
} as const satisfies Ns5Readonly<Ns5JourneyArtifact>;

export type PagarTituloNoPortalJourneyType = typeof pagarTituloNoPortalJourney;

export default pagarTituloNoPortalJourney;
