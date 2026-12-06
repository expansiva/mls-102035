/// <mls fileReference="_102047_/l4/compras/ontology/ProdutoFornecedor.defs.ts" enhancement="_blank"/>

import type { Ns5OntologyEntityV3, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const comprasEntityProdutoFornecedor = {
  "schemaVersion": "2026-09-17-ns5-ontology-v3.1",
  "moduleName": "compras",
  "entityId": "ProdutoFornecedor",
  "title": "Produto do fornecedor",
  "description": "Produto que um fornecedor fornece, com o preço combinado.",
  "displayField": "produtoId",
  "relationships": {
    "fornecedor": {
      "relationshipId": "produtoFornecedorFornecedor",
      "to": "Fornecedor",
      "via": "ProdutoFornecedor.fornecedorId",
      "cardinality": "N:1",
      "title": "Fornecedor",
      "description": "O fornecedor que fornece o produto catalogado.",
      "mode": "fk",
      "required": true
    },
    "produto": {
      "relationshipId": "produtoFornecedorProduto",
      "to": "Produto",
      "via": "ProdutoFornecedor.produtoId",
      "cardinality": "N:1",
      "title": "Produto",
      "description": "O produto do catálogo que o fornecedor fornece pelo preço combinado.",
      "mode": "fk",
      "required": true
    }
  },
  "capabilities": {
    "read.byId": "Lê o cadastro de um produto do fornecedor quando o id já é conhecido; usado por qualquer tela que já tem o id.",
    "locate.byColumn": "Lista os produtos dos fornecedores filtrando por fornecedor ou por produto, ordenado e paginado; usado pelo comprador ao consultar o catálogo de preços.",
    "listByForeignKey": "Lista os produtos que um fornecedor fornece; a tela do fornecedor mostra esse catálogo e a pesquisa de opções lê os preços por produto.",
    "create": "Cadastra o produto fornecido e o preço combinado quando o comprador informa produto e preço.",
    "update": "Altera o preço combinado ou os dados do produto do fornecedor; usado pelo comprador ao renegociar preço.",
    "delete": "Remove o produto do catálogo do fornecedor; usado por um administrador.",
    "read.mdmRecord": "Lê o registro mestre do fornecedor e do produto apontados pelas chaves, para mostrar razão social, CNPJ, SKU e descrição.",
    "count": "Conta os produtos que um filtro encontra; usado no cabeçalho de listas do catálogo.",
    "uniqueKey": "Recusa um segundo cadastro do mesmo produto para o mesmo fornecedor; o motor aplica a chave única na gravação."
  },
  "rules": [
    "precoPositivo",
    "fornecedorProdutoUnico"
  ],
  "kind": "entity",
  "class": "supporting",
  "storage": {
    "target": "moduleDatabase",
    "table": "compras_produtofornecedor",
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
      "fornecedorId": {
        "type": "record",
        "required": true,
        "indexed": true,
        "to": [
          "Fornecedor"
        ],
        "title": "Fornecedor",
        "description": "O fornecedor que fornece o produto catalogado."
      },
      "produtoId": {
        "type": "record",
        "required": true,
        "indexed": true,
        "to": [
          "Produto"
        ],
        "title": "Produto",
        "description": "O produto do catálogo que o fornecedor fornece pelo preço combinado."
      },
      "precoCombinado": {
        "type": "money",
        "required": true,
        "indexed": true,
        "title": "Preço combinado",
        "description": "O preço unitário combinado com o fornecedor para este produto."
      },
      "details": {
        "type": "object",
        "required": true,
        "title": "Detalhes",
        "description": "Informações complementares do produto do fornecedor.",
        "fields": {
          "moeda": {
            "type": "enum",
            "values": [
              {
                "value": "BRL",
                "title": "Real (BRL)"
              },
              {
                "value": "USD",
                "title": "Dólar (USD)"
              },
              {
                "value": "EUR",
                "title": "Euro (EUR)"
              }
            ],
            "title": "Moeda",
            "description": "A moeda do preço combinado; quando não informada, considera-se Real (BRL)."
          },
          "observacao": {
            "type": "text",
            "title": "Observação",
            "description": "Anotações sobre o preço combinado ou condições de fornecimento."
          }
        }
      }
    }
  },
  "uniqueKeys": [
    [
      "fornecedorId",
      "produtoId"
    ]
  ]
} as const satisfies Ns5Readonly<Ns5OntologyEntityV3>;

export type ComprasEntityProdutoFornecedorType = typeof comprasEntityProdutoFornecedor;

export default comprasEntityProdutoFornecedor;
