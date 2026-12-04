/// <mls fileReference="_102047_/l4/compras/ontology/Recebimento.defs.ts" enhancement="_blank"/>

import type { Ns5OntologyEntityV3, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const comprasEntityRecebimento = {
  "schemaVersion": "2026-09-17-ns5-ontology-v3.1",
  "moduleName": "compras",
  "entityId": "Recebimento",
  "title": "Recebimento",
  "description": "Registro do recebimento total ou parcial de um pedido, que dá entrada no estoque dos produtos recebidos.",
  "displayField": "dataRecebimento",
  "relationships": {
    "pedido": {
      "relationshipId": "recebimentoPedido",
      "to": "PedidoCompra",
      "via": "Recebimento.pedidoId",
      "cardinality": "N:1",
      "title": "Pedido de compra",
      "description": "O pedido de compra recebido total ou parcialmente.",
      "mode": "fk",
      "required": true
    }
  },
  "capabilities": {
    "read.byId": "Ler um recebimento pelo id quando a tela já o tem.",
    "locate.byColumn": "Listar recebimentos filtrados por pedido de compra, data de recebimento ou tipo, ordenados e paginados.",
    "count": "Contar os recebimentos que um filtro encontra, ignorando a página.",
    "listByForeignKey": "Listar os recebimentos de um pedido de compra, para acompanhar as entregas parciais.",
    "create": "O almoxarife registra o recebimento total ou parcial de um pedido, dando entrada no estoque.",
    "update": "O almoxarife corrige um recebimento registrado, como a quantidade ou o tipo."
  },
  "rules": [
    "recebimentoQuantidadeValida",
    "recebimentoPedidoEmAberto"
  ],
  "kind": "entity",
  "class": "event",
  "storage": {
    "target": "moduleDatabase",
    "table": "compras_recebimento",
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
      "pedidoId": {
        "type": "record",
        "required": true,
        "indexed": true,
        "to": [
          "PedidoCompra"
        ],
        "title": "Pedido de compra",
        "description": "O pedido de compra que está sendo recebido, total ou parcialmente."
      },
      "dataRecebimento": {
        "type": "timestamp",
        "required": true,
        "indexed": true,
        "title": "Data do recebimento",
        "description": "Data e hora em que o almoxarife registrou a chegada do pedido."
      },
      "tipoRecebimento": {
        "type": "enum",
        "required": true,
        "indexed": true,
        "values": [
          {
            "value": "total",
            "title": "Total"
          },
          {
            "value": "parcial",
            "title": "Parcial"
          }
        ],
        "title": "Tipo de recebimento",
        "description": "Indica se este recebimento é total ou parcial."
      },
      "details": {
        "type": "object",
        "required": true,
        "title": "Detalhes do recebimento",
        "description": "A quantidade recebida e as observações do almoxarife.",
        "fields": {
          "quantidadeRecebida": {
            "type": "integer",
            "required": true,
            "title": "Quantidade recebida",
            "description": "Quantidade do produto recebida neste registro, que dá entrada no estoque.",
            "min": 1
          },
          "observacao": {
            "type": "text",
            "title": "Observação",
            "description": "Anotações do almoxarife sobre o recebimento."
          }
        }
      }
    }
  }
} as const satisfies Ns5Readonly<Ns5OntologyEntityV3>;

export type ComprasEntityRecebimentoType = typeof comprasEntityRecebimento;

export default comprasEntityRecebimento;
