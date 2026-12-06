/// <mls fileReference="_102047_/l4/compras/ontology/PedidoCompra.defs.ts" enhancement="_blank"/>

import type { Ns5OntologyEntityV3, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const comprasEntityPedidoCompra = {
  "schemaVersion": "2026-09-17-ns5-ontology-v3.1",
  "moduleName": "compras",
  "entityId": "PedidoCompra",
  "title": "Pedido de compra",
  "description": "Pedido de compra gerado para o fornecedor escolhido, com produto, quantidade e preço.",
  "displayField": "fornecedorId",
  "relationships": {
    "solicitacao": {
      "relationshipId": "pedidoSolicitacao",
      "to": "SolicitacaoCompra",
      "via": "PedidoCompra.solicitacaoId",
      "cardinality": "1:1",
      "title": "Solicitação de compra",
      "description": "A solicitação autorizada que gerou o pedido de compra.",
      "mode": "fk",
      "required": true
    },
    "fornecedor": {
      "relationshipId": "pedidoFornecedor",
      "to": "Fornecedor",
      "via": "PedidoCompra.fornecedorId",
      "cardinality": "N:1",
      "title": "Fornecedor",
      "description": "O fornecedor escolhido para o pedido.",
      "mode": "fk",
      "required": true
    },
    "opcao": {
      "relationshipId": "pedidoOpcao",
      "to": "OpcaoFornecedor",
      "via": "PedidoCompra.opcaoId",
      "cardinality": "1:1",
      "title": "Opção de fornecedor",
      "description": "A opção de fornecedor e preço escolhida na autorização.",
      "mode": "fk",
      "required": true
    },
    "produto": {
      "relationshipId": "pedidoProduto",
      "to": "Produto",
      "via": "PedidoCompra.produtoId",
      "cardinality": "N:1",
      "title": "Produto",
      "description": "O produto do catálogo que o pedido compra.",
      "mode": "fk",
      "required": true
    },
    "recebimentos": {
      "relationshipId": "recebimentoPedido",
      "to": "Recebimento",
      "via": "Recebimento.pedidoId",
      "cardinality": "1:N",
      "title": "Recebimentos",
      "description": "Os recebimentos registrados para este pedido de compra.",
      "mode": "fk",
      "direction": "to",
      "required": true
    }
  },
  "capabilities": {
    "read.byId": "Lê um pedido de compra quando o id já é conhecido; usado pelo almoxarife ao conferir o pedido e pelo comprador e gerente ao consultar um pedido encontrado na pesquisa.",
    "locate.byColumn": "Lista pedidos de compra filtrados por produto, fornecedor, número e período (data do pedido e data prevista de entrega), paginados e ordenados; usado na pesquisa de compras.",
    "count": "Conta os pedidos de compra que um filtro encontra; usado no painel para os totais de pedidos em aberto e atrasados.",
    "listByForeignKey": "Lista os pedidos de compra que apontam para um fornecedor, um produto ou uma solicitação; usado para ver o histórico de pedidos de um fornecedor e para o total comprado por fornecedor no mês.",
    "create": "Escreve um novo pedido de compra; usado pela geração automática do pedido quando a solicitação é autorizada.",
    "uniqueKey": "Recusa um segundo pedido com o mesmo número; o número vem da sequência numérica da plataforma.",
    "read.mdmRecord": "Lê o registro mestre do fornecedor e do produto apontados pelas chaves do pedido, para mostrar a razão social do fornecedor e o nome do produto.",
    "sequence.next": "Emite o número do pedido de compra na geração do pedido.",
    "compras.filtrarSituacao": "Filtra pedidos de compra pela situação calculada — em aberto, parcialmente recebido ou recebido — computada a partir dos recebimentos; usado na pesquisa por situação."
  },
  "rules": [
    "pedidoDeSolicitacaoAutorizada"
  ],
  "kind": "entity",
  "class": "core",
  "storage": {
    "target": "moduleDatabase",
    "table": "compras_pedidocompra",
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
      "solicitacaoId": {
        "type": "record",
        "required": true,
        "indexed": true,
        "filledBy": "system",
        "to": [
          "SolicitacaoCompra"
        ],
        "title": "Solicitação de compra",
        "description": "A solicitação autorizada que gerou este pedido de compra."
      },
      "fornecedorId": {
        "type": "record",
        "required": true,
        "indexed": true,
        "filledBy": "system",
        "to": [
          "Fornecedor"
        ],
        "title": "Fornecedor",
        "description": "O fornecedor escolhido para este pedido de compra."
      },
      "opcaoId": {
        "type": "record",
        "required": true,
        "indexed": true,
        "filledBy": "system",
        "to": [
          "OpcaoFornecedor"
        ],
        "title": "Opção de fornecedor",
        "description": "A opção de fornecedor e preço escolhida na autorização."
      },
      "produtoId": {
        "type": "record",
        "required": true,
        "indexed": true,
        "filledBy": "system",
        "to": [
          "Produto"
        ],
        "title": "Produto",
        "description": "O produto do catálogo que este pedido compra."
      },
      "numero": {
        "type": "string",
        "required": true,
        "indexed": true,
        "filledBy": "system",
        "title": "Número do pedido",
        "description": "Número do pedido de compra, emitido pela sequência numérica da plataforma e único entre os pedidos."
      },
      "dataPedido": {
        "type": "timestamp",
        "required": true,
        "indexed": true,
        "filledBy": "system",
        "title": "Data do pedido",
        "description": "Data e hora em que o pedido de compra foi gerado."
      },
      "dataPrevistaEntrega": {
        "type": "date",
        "required": true,
        "indexed": true,
        "filledBy": "system",
        "title": "Data prevista de entrega",
        "description": "Data prevista para a entrega, definida na geração do pedido; usada para o lembrete diário ao almoxarife e para apurar atraso."
      },
      "details": {
        "type": "object",
        "required": true,
        "filledBy": "system",
        "title": "Detalhes",
        "fields": {
          "quantidade": {
            "type": "integer",
            "required": true,
            "filledBy": "system",
            "title": "Quantidade",
            "description": "Quantidade do produto a comprar, trazida da solicitação de compra.",
            "min": 1
          },
          "precoUnitario": {
            "type": "money",
            "required": true,
            "filledBy": "system",
            "title": "Preço unitário",
            "description": "Preço unitário combinado, trazido da opção de fornecedor escolhida."
          },
          "moeda": {
            "type": "string",
            "required": true,
            "filledBy": "system",
            "title": "Moeda",
            "description": "Moeda do preço, trazida da opção de fornecedor escolhida (ex.: BRL)."
          },
          "situacao": {
            "type": "enum",
            "derived": true,
            "title": "Situação",
            "description": "Situação do pedido de compra: em aberto quando nenhum recebimento foi registrado; parcialmente recebido quando os recebimentos registrados somam menos que a quantidade; recebido quando a soma dos recebimentos alcança a quantidade.",
            "values": [
              {
                "value": "emAberto",
                "title": "Em aberto"
              },
              {
                "value": "parcialmenteRecebido",
                "title": "Parcialmente recebido"
              },
              {
                "value": "recebido",
                "title": "Recebido"
              }
            ]
          },
          "atrasado": {
            "type": "boolean",
            "derived": true,
            "title": "Atrasado",
            "description": "Verdadeiro quando o pedido ainda não foi recebido por completo e a data prevista de entrega é anterior a hoje."
          },
          "total": {
            "type": "money",
            "derived": true,
            "title": "Total",
            "description": "Valor total do pedido: a quantidade multiplicada pelo preço unitário."
          }
        }
      }
    }
  },
  "uniqueKeys": [
    [
      "numero"
    ]
  ]
} as const satisfies Ns5Readonly<Ns5OntologyEntityV3>;

export type ComprasEntityPedidoCompraType = typeof comprasEntityPedidoCompra;

export default comprasEntityPedidoCompra;
