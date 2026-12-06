/// <mls fileReference="_102047_/l4/compras/journeys/pesquisarComprasComprador.defs.ts" enhancement="_blank"/>

import type { Ns5JourneyArtifact, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const pesquisarComprasCompradorJourney = {
  "schemaVersion": "2026-09-10-ns5-journey-v1",
  "journeyId": "pesquisarComprasComprador",
  "business": {
    "actorRef": "comprador",
    "title": "Pesquisar compras",
    "goal": "Pesquisar solicitações e pedidos por produto, fornecedor, situação e período.",
    "entry": {
      "mode": "coldStart"
    },
    "steps": [
      {
        "stepId": "pesquisarSolicitacoes",
        "kind": "locate",
        "entity": "SolicitacaoCompra",
        "title": "Pesquisar solicitações",
        "description": "Buscar solicitações de compra por produto, fornecedor, situação e período."
      },
      {
        "stepId": "verSolicitacao",
        "kind": "inspect",
        "entity": "SolicitacaoCompra",
        "title": "Ver solicitação",
        "description": "Consultar os dados de uma solicitação encontrada."
      },
      {
        "stepId": "pesquisarPedidos",
        "kind": "locate",
        "entity": "PedidoCompra",
        "title": "Pesquisar pedidos",
        "description": "Buscar pedidos de compra por produto, fornecedor, situação e período."
      },
      {
        "stepId": "verPedido",
        "kind": "inspect",
        "entity": "PedidoCompra",
        "title": "Ver pedido",
        "description": "Consultar os dados de um pedido encontrado. A situação e o atraso do pedido vêm dos recebimentos registrados."
      }
    ],
    "outcome": {
      "statement": "Solicitações e pedidos localizados e consultados pelos filtros desejados.",
      "evidence": [
        "Lista de solicitações e pedidos filtrados",
        "Detalhes de solicitações e pedidos consultados"
      ]
    }
  }
} as const satisfies Ns5Readonly<Ns5JourneyArtifact>;

export type PesquisarComprasCompradorJourneyType = typeof pesquisarComprasCompradorJourney;

export default pesquisarComprasCompradorJourney;
