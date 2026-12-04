/// <mls fileReference="_102047_/l4/compras/journeys/abrirSolicitacaoCompra.defs.ts" enhancement="_blank"/>

import type { Ns5JourneyArtifact, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const abrirSolicitacaoCompraJourney = {
  "schemaVersion": "2026-09-10-ns5-journey-v1",
  "journeyId": "abrirSolicitacaoCompra",
  "business": {
    "actorRef": "comprador",
    "title": "Abrir solicitação de compra",
    "goal": "Abrir e enviar uma solicitação de compra com produto, quantidade, justificativa e data necessária.",
    "entry": {
      "mode": "coldStart"
    },
    "steps": [
      {
        "stepId": "buscarProduto",
        "kind": "locate",
        "entity": "Produto",
        "title": "Buscar produto",
        "description": "Localizar o produto a ser comprado."
      },
      {
        "stepId": "abrirSolicitacao",
        "kind": "act",
        "entity": "SolicitacaoCompra",
        "effect": "create",
        "title": "Abrir solicitação",
        "description": "Preencher a solicitação com produto, quantidade, justificativa e data em que precisa."
      },
      {
        "stepId": "enviarSolicitacao",
        "kind": "act",
        "entity": "SolicitacaoCompra",
        "effect": "transition",
        "transitionRef": "enviar",
        "title": "Enviar solicitação",
        "description": "Enviar a solicitação; o sistema confere se está completa antes de prosseguir."
      }
    ],
    "outcome": {
      "statement": "Solicitação de compra enviada e validada pelo sistema.",
      "evidence": [
        "Solicitação de compra criada",
        "Solicitação enviada para autorização"
      ]
    }
  }
} as const satisfies Ns5Readonly<Ns5JourneyArtifact>;

export type AbrirSolicitacaoCompraJourneyType = typeof abrirSolicitacaoCompraJourney;

export default abrirSolicitacaoCompraJourney;
