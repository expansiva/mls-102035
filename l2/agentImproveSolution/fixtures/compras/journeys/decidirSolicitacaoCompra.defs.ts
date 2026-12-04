/// <mls fileReference="_102047_/l4/compras/journeys/decidirSolicitacaoCompra.defs.ts" enhancement="_blank"/>

import type { Ns5JourneyArtifact, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const decidirSolicitacaoCompraJourney = {
  "schemaVersion": "2026-09-10-ns5-journey-v1",
  "journeyId": "decidirSolicitacaoCompra",
  "business": {
    "actorRef": "gerenteCompras",
    "title": "Autorizar solicitação de compra",
    "goal": "Analisar a solicitação com as opções pesquisadas e autorizar escolhendo uma opção, ou rejeitar com motivo.",
    "entry": {
      "mode": "contextOrLookup"
    },
    "steps": [
      {
        "stepId": "buscarSolicitacoes",
        "kind": "locate",
        "entity": "SolicitacaoCompra",
        "title": "Buscar solicitações",
        "description": "Localizar as solicitações de compra aguardando autorização."
      },
      {
        "stepId": "analisarSolicitacao",
        "kind": "inspect",
        "entity": "SolicitacaoCompra",
        "title": "Analisar solicitação",
        "description": "Ver a solicitação com as opções de fornecedor e preço pesquisadas."
      },
      {
        "stepId": "decidirSolicitacao",
        "kind": "decide",
        "entity": "SolicitacaoCompra",
        "title": "Decidir solicitação",
        "description": "Escolher autorizar selecionando uma opção pesquisada, ou rejeitar informando o motivo."
      },
      {
        "stepId": "autorizarSolicitacao",
        "kind": "act",
        "entity": "SolicitacaoCompra",
        "effect": "transition",
        "transitionRef": "autorizar",
        "title": "Autorizar solicitação",
        "description": "Autorizar escolhendo uma opção; o sistema gera o pedido de compra para o fornecedor escolhido.",
        "decisionRef": "decidirSolicitacao"
      },
      {
        "stepId": "rejeitarSolicitacao",
        "kind": "act",
        "entity": "SolicitacaoCompra",
        "effect": "transition",
        "transitionRef": "rejeitar",
        "title": "Rejeitar solicitação",
        "description": "Rejeitar a solicitação informando o motivo.",
        "decisionRef": "decidirSolicitacao"
      }
    ],
    "outcome": {
      "statement": "Solicitação autorizada com uma opção escolhida, ou rejeitada com motivo.",
      "evidence": [
        "Pedido de compra gerado para o fornecedor escolhido quando autorizada",
        "Motivo de rejeição registrado quando rejeitada"
      ]
    }
  }
} as const satisfies Ns5Readonly<Ns5JourneyArtifact>;

export type DecidirSolicitacaoCompraJourneyType = typeof decidirSolicitacaoCompraJourney;

export default decidirSolicitacaoCompraJourney;
