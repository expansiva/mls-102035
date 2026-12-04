/// <mls fileReference="_102047_/l4/compras/ontology/SolicitacaoCompra.defs.ts" enhancement="_blank"/>

import type { Ns5OntologyEntityV3, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const comprasEntitySolicitacaoCompra = {
  "schemaVersion": "2026-09-17-ns5-ontology-v3.1",
  "moduleName": "compras",
  "entityId": "SolicitacaoCompra",
  "title": "Solicitação de compra",
  "description": "Solicitação de compra com produto, quantidade, justificativa e data necessária, enviada para autorização.",
  "displayField": "details.justificativa",
  "relationships": {
    "produto": {
      "relationshipId": "solicitacaoProduto",
      "to": "Produto",
      "via": "SolicitacaoCompra.produtoId",
      "cardinality": "N:1",
      "title": "Produto",
      "description": "O produto do catálogo que a solicitação pede.",
      "mode": "fk",
      "required": true
    },
    "opcoesFornecedor": {
      "relationshipId": "opcaoSolicitacao",
      "to": "OpcaoFornecedor",
      "via": "OpcaoFornecedor.solicitacaoId",
      "cardinality": "1:N",
      "title": "Opções de fornecedor",
      "description": "As opções de fornecedor e preço pesquisadas para a solicitação.",
      "mode": "fk",
      "direction": "to",
      "required": true
    },
    "pedidoCompra": {
      "relationshipId": "pedidoSolicitacao",
      "to": "PedidoCompra",
      "via": "PedidoCompra.solicitacaoId",
      "cardinality": "1:1",
      "title": "Pedido de compra",
      "description": "O pedido de compra gerado quando a solicitação foi autorizada.",
      "mode": "fk",
      "direction": "to",
      "required": true
    }
  },
  "capabilities": {
    "read.byId": "Lê uma solicitação quando o id já é conhecido, para abrir o detalhe a partir de uma lista ou do pedido gerado.",
    "locate.byColumn": "Lista solicitações filtradas por produto, situação e período, para a pesquisa do comprador e do gerente.",
    "count": "Conta as solicitações aguardando autorização, para o painel do gerente.",
    "listByForeignKey": "Lista as solicitações que apontam para um produto, para ver todas as compras daquele produto.",
    "create": "Cria uma nova solicitação quando o comprador a abre com produto, quantidade, justificativa e data necessária.",
    "update": "Altera uma solicitação ainda em rascunho, para o comprador corrigir ou completar os dados antes de enviar.",
    "transition": "Move a solicitação entre as situações pelas transições enviar, autorizar e rejeitar.",
    "transaction": "Grava a autorização da solicitação e a geração do pedido de compra numa mesma transação, para nunca autorizar sem gerar o pedido.",
    "read.mdmRecord": "Lê o registro de Produto apontado pela coluna produtoId, para mostrar o nome e o SKU na solicitação."
  },
  "rules": [
    "solicitacaoCompleta",
    "quantidadePositiva",
    "rejeicaoRequerMotivo",
    "autorizacaoRequerOpcao"
  ],
  "kind": "entity",
  "class": "core",
  "storage": {
    "target": "moduleDatabase",
    "table": "compras_solicitacaocompra",
    "kind": "relational"
  },
  "record": {
    "fields": {
      "id": {
        "type": "uuid",
        "required": true,
        "derived": true,
        "indexed": true,
        "title": "Id"
      },
      "version": {
        "type": "integer",
        "required": true,
        "derived": true
      },
      "produtoId": {
        "type": "record",
        "required": true,
        "indexed": true,
        "to": [
          "Produto"
        ],
        "title": "Produto",
        "description": "O produto do catálogo que a solicitação pede."
      },
      "status": {
        "type": "enum",
        "required": true,
        "indexed": true,
        "filledBy": "system",
        "values": [
          {
            "value": "draft",
            "title": "Rascunho"
          },
          {
            "value": "submitted",
            "title": "Enviada"
          },
          {
            "value": "authorized",
            "title": "Autorizada"
          },
          {
            "value": "rejected",
            "title": "Rejeitada"
          }
        ],
        "title": "Situação",
        "description": "Situação atual da solicitação, gravada pelo sistema ao mover pelas transições enviar, autorizar e rejeitar; a pessoa nunca a digita."
      },
      "dataNecessaria": {
        "type": "date",
        "required": true,
        "indexed": true,
        "title": "Data necessária",
        "description": "A data em que o produto precisa estar disponível; usada na pesquisa por período."
      },
      "details": {
        "type": "object",
        "required": true,
        "title": "Detalhes",
        "description": "Documento com os demais dados da solicitação.",
        "fields": {
          "quantidade": {
            "type": "number",
            "required": true,
            "title": "Quantidade",
            "description": "A quantidade do produto a ser comprada.",
            "min": 0
          },
          "justificativa": {
            "type": "text",
            "required": true,
            "title": "Justificativa",
            "description": "A justificativa para a compra."
          },
          "motivoRejeicao": {
            "type": "text",
            "title": "Motivo da rejeição",
            "description": "O motivo informado pelo gerente ao rejeitar a solicitação."
          }
        }
      }
    }
  },
  "lifecycleStates": [
    {
      "state": "draft",
      "reachedBy": "actor"
    },
    {
      "state": "submitted",
      "reachedBy": "actor"
    },
    {
      "state": "authorized",
      "reachedBy": "actor"
    },
    {
      "state": "rejected",
      "reachedBy": "actor"
    }
  ],
  "transitions": [
    {
      "transitionId": "enviar",
      "from": [
        "draft"
      ],
      "to": "submitted",
      "by": [
        "comprador"
      ],
      "description": "Enviar a solicitação; o sistema confere se está completa antes de prosseguir.",
      "ruleRefs": [
        "solicitacaoCompleta",
        "quantidadePositiva"
      ]
    },
    {
      "transitionId": "autorizar",
      "from": [
        "submitted"
      ],
      "to": "authorized",
      "by": [
        "gerenteCompras"
      ],
      "description": "Autorizar escolhendo uma opção pesquisada; o sistema gera o pedido de compra para o fornecedor escolhido.",
      "ruleRefs": [
        "autorizacaoRequerOpcao"
      ]
    },
    {
      "transitionId": "rejeitar",
      "from": [
        "submitted"
      ],
      "to": "rejected",
      "by": [
        "gerenteCompras"
      ],
      "description": "Rejeitar a solicitação informando o motivo.",
      "payload": [
        "details.motivoRejeicao"
      ],
      "ruleRefs": [
        "rejeicaoRequerMotivo"
      ]
    }
  ]
} as const satisfies Ns5Readonly<Ns5OntologyEntityV3>;

export type ComprasEntitySolicitacaoCompraType = typeof comprasEntitySolicitacaoCompra;

export default comprasEntitySolicitacaoCompra;
