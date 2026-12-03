/// <mls fileReference="_102047_/l4/financeiro/journeys/receberTitulo.defs.ts" enhancement="_blank"/>

import type { Ns5JourneyArtifact, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const receberTituloJourney = {
  "schemaVersion": "2026-09-10-ns5-journey-v1",
  "journeyId": "receberTitulo",
  "business": {
    "actorRef": "caixa",
    "title": "Receber pagamento de título",
    "goal": "Receber em dinheiro, Pix ou cartão o valor total ou parcial de um título a receber.",
    "icon": "wallet",
    "entry": {
      "mode": "contextOrLookup"
    },
    "steps": [
      {
        "stepId": "localizarTitulo",
        "kind": "locate",
        "entity": "TituloReceber",
        "title": "Localizar título a receber",
        "description": "Abra o título em mãos ou localize-o pelo pagador ou pela origem.",
        "icon": "search"
      },
      {
        "stepId": "conferirSaldo",
        "kind": "inspect",
        "entity": "TituloReceber",
        "title": "Conferir saldo do título",
        "description": "Confira o pagador, o valor, o vencimento, a origem e o saldo em aberto antes de receber.",
        "icon": "file-text"
      },
      {
        "stepId": "escolherFormaPagamento",
        "kind": "decide",
        "entity": "Recebimento",
        "title": "Escolher forma de pagamento",
        "description": "Escolha entre dinheiro, Pix e cartão conforme a forma de pagamento apresentada pelo pagador.",
        "icon": "list"
      },
      {
        "stepId": "receberDinheiro",
        "kind": "act",
        "entity": "Recebimento",
        "effect": "create",
        "title": "Receber em dinheiro",
        "description": "Registre o valor total ou parcial recebido em dinheiro para baixar o valor correspondente no título.",
        "icon": "banknote",
        "decisionRef": "escolherFormaPagamento"
      },
      {
        "stepId": "receberPix",
        "kind": "act",
        "entity": "Recebimento",
        "effect": "create",
        "title": "Receber por Pix",
        "description": "Registre o valor total ou parcial recebido por Pix para baixar o valor correspondente no título.",
        "icon": "qr-code",
        "decisionRef": "escolherFormaPagamento"
      },
      {
        "stepId": "receberCartao",
        "kind": "act",
        "entity": "Recebimento",
        "effect": "create",
        "title": "Receber com cartão",
        "description": "Receba o valor total ou parcial com cartão via Stripe, baixando o valor correspondente no título após a confirmação do pagamento.",
        "icon": "credit-card",
        "decisionRef": "escolherFormaPagamento"
      },
      {
        "stepId": "conferirBaixa",
        "kind": "inspect",
        "entity": "TituloReceber",
        "title": "Conferir resultado da baixa",
        "description": "Confira se o pagamento confirmado quitou o título ou deixou saldo em aberto.",
        "icon": "receipt"
      }
    ],
    "outcome": {
      "statement": "O pagamento confirmado dá baixa total ou parcial no título.",
      "evidence": [
        "Recebimento confirmado vinculado ao título, com valor e forma de pagamento.",
        "Saldo em aberto reduzido pelo valor recebido ou zerado na quitação."
      ]
    }
  }
} as const satisfies Ns5Readonly<Ns5JourneyArtifact>;

export type ReceberTituloJourneyType = typeof receberTituloJourney;

export default receberTituloJourney;
