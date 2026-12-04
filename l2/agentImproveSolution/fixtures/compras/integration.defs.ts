/// <mls fileReference="_102047_/l4/compras/integration.defs.ts" enhancement="_blank"/>

import type { Ns5IntegrationArtifact, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const comprasIntegration = {
  "schemaVersion": "2026-11-20-ns5-integration-v5",
  "moduleName": "compras",
  "inbound": [
    {
      "id": "produtoCriado",
      "kind": "event",
      "from": "organization",
      "event": "mdmCreated",
      "description": "Quando o catálogo da organização cria um produto, o módulo cria o registro de Produto correspondente.",
      "entityRefs": [],
      "entityEffects": [
        {
          "entityId": "Produto",
          "effects": [
            "create"
          ]
        }
      ]
    },
    {
      "id": "produtoAtualizado",
      "kind": "event",
      "from": "organization",
      "event": "mdmUpdated",
      "description": "Quando o catálogo da organização atualiza um produto, o módulo atualiza o registro de Produto.",
      "entityRefs": [],
      "entityEffects": [
        {
          "entityId": "Produto",
          "effects": [
            "update"
          ]
        }
      ]
    },
    {
      "id": "produtoInativado",
      "kind": "event",
      "from": "organization",
      "event": "mdmInactivated",
      "description": "Quando o catálogo da organização inativa um produto, o módulo marca o Produto como inativo.",
      "entityRefs": [],
      "entityEffects": [
        {
          "entityId": "Produto",
          "effects": [
            "update"
          ]
        }
      ]
    }
  ],
  "outbound": [
    {
      "id": "entradaEstoqueRegistrada",
      "kind": "event",
      "to": "controleEstoque",
      "event": "entradaEstoqueRegistrada",
      "on": "Recebimento.create",
      "description": "Publica o recebimento total ou parcial dos produtos para que o módulo de estoque registre a entrada no estoque dos produtos recebidos.",
      "entityRefs": [
        "Recebimento"
      ]
    }
  ],
  "plugins": [],
  "connections": [
    {
      "connectionId": "cm",
      "operationId": "runAiPrompt",
      "direction": "call",
      "usedBy": [
        "fluxoSolicitacaoCompra.pesquisarOpcoes"
      ],
      "description": "A IA lê a solicitação de compra e as compras, fornecedores, produtos e preços já registrados no módulo, pesquisa na web e devolve até três opções de fornecedor e preço; cada opção é guardada como estimativa na solicitação, sem autorizar nem comprar nada.",
      "entityRefs": [
        "OpcaoFornecedor"
      ],
      "effect": "create"
    },
    {
      "connectionId": "cm",
      "operationId": "notifyPerson",
      "direction": "call",
      "usedBy": [
        "acompanharEntregaPedido.lembrarAlmoxarifeEntrega"
      ],
      "description": "Lê os pedidos que ainda não chegaram e pede ao cm que lembre o almoxarife na data prevista de entrega e a cada dia de atraso.",
      "entityRefs": [
        "PedidoCompra"
      ],
      "effect": "read"
    }
  ]
} as const satisfies Ns5Readonly<Ns5IntegrationArtifact>;

export type ComprasIntegrationType = typeof comprasIntegration;

export default comprasIntegration;
