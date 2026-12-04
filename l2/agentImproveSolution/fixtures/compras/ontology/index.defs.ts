/// <mls fileReference="_102047_/l4/compras/ontology/index.defs.ts" enhancement="_blank"/>

import type { Ns5OntologyIndexV3, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const comprasOntologyIndex = {
  "schemaVersion": "2026-09-17-ns5-ontology-v3.1",
  "moduleName": "compras",
  "businessDomain": "Compras: cadastro de fornecedores e dos produtos que cada um fornece com preço combinado, solicitações de compra, pesquisa de opções de fornecedor e preço, pedidos de compra e recebimento com entrada no estoque.",
  "platformOntology": "/_102034_/l4/ontology/mdm.defs.ts",
  "moduleNamespace": {
    "key": "compras",
    "description": "Branch details.compras of the master records this module has a role on; only this module writes it."
  },
  "entities": [
    {
      "entityId": "Fornecedor",
      "kind": "role",
      "subtype": "Company"
    },
    {
      "entityId": "Produto",
      "kind": "role",
      "subtype": "Product"
    },
    {
      "entityId": "ProdutoFornecedor",
      "kind": "entity",
      "class": "supporting"
    },
    {
      "entityId": "SolicitacaoCompra",
      "kind": "entity",
      "class": "core"
    },
    {
      "entityId": "OpcaoFornecedor",
      "kind": "entity",
      "class": "supporting"
    },
    {
      "entityId": "PedidoCompra",
      "kind": "entity",
      "class": "core"
    },
    {
      "entityId": "Recebimento",
      "kind": "entity",
      "class": "event"
    },
    {
      "entityId": "PainelCompras",
      "kind": "entity",
      "class": "core"
    }
  ],
  "relationships": [
    {
      "relationshipId": "produtoFornecedorFornecedor",
      "from": "ProdutoFornecedor",
      "to": "Fornecedor",
      "type": "manyToOne",
      "required": true,
      "mode": "fk",
      "description": "O fornecedor que fornece o produto catalogado.",
      "field": "ProdutoFornecedor.fornecedorId"
    },
    {
      "relationshipId": "produtoFornecedorProduto",
      "from": "ProdutoFornecedor",
      "to": "Produto",
      "type": "manyToOne",
      "required": true,
      "mode": "fk",
      "description": "O produto do catálogo que o fornecedor fornece pelo preço combinado.",
      "field": "ProdutoFornecedor.produtoId"
    },
    {
      "relationshipId": "solicitacaoProduto",
      "from": "SolicitacaoCompra",
      "to": "Produto",
      "type": "manyToOne",
      "required": true,
      "mode": "fk",
      "description": "O produto do catálogo que a solicitação pede.",
      "field": "SolicitacaoCompra.produtoId"
    },
    {
      "relationshipId": "opcaoSolicitacao",
      "from": "OpcaoFornecedor",
      "to": "SolicitacaoCompra",
      "type": "manyToOne",
      "required": true,
      "mode": "fk",
      "description": "A solicitação para a qual a opção de fornecedor e preço foi pesquisada.",
      "field": "OpcaoFornecedor.solicitacaoId"
    },
    {
      "relationshipId": "opcaoFornecedor",
      "from": "OpcaoFornecedor",
      "to": "Fornecedor",
      "type": "manyToOne",
      "required": true,
      "mode": "fk",
      "description": "O fornecedor da opção de preço pesquisada.",
      "field": "OpcaoFornecedor.fornecedorId"
    },
    {
      "relationshipId": "pedidoSolicitacao",
      "from": "PedidoCompra",
      "to": "SolicitacaoCompra",
      "type": "oneToOne",
      "required": true,
      "mode": "fk",
      "description": "A solicitação autorizada que gerou o pedido de compra.",
      "field": "PedidoCompra.solicitacaoId"
    },
    {
      "relationshipId": "pedidoFornecedor",
      "from": "PedidoCompra",
      "to": "Fornecedor",
      "type": "manyToOne",
      "required": true,
      "mode": "fk",
      "description": "O fornecedor escolhido para o pedido.",
      "field": "PedidoCompra.fornecedorId"
    },
    {
      "relationshipId": "pedidoOpcao",
      "from": "PedidoCompra",
      "to": "OpcaoFornecedor",
      "type": "oneToOne",
      "required": true,
      "mode": "fk",
      "description": "A opção de fornecedor e preço escolhida na autorização.",
      "field": "PedidoCompra.opcaoId"
    },
    {
      "relationshipId": "pedidoProduto",
      "from": "PedidoCompra",
      "to": "Produto",
      "type": "manyToOne",
      "required": true,
      "mode": "fk",
      "description": "O produto do catálogo que o pedido compra.",
      "field": "PedidoCompra.produtoId"
    },
    {
      "relationshipId": "recebimentoPedido",
      "from": "Recebimento",
      "to": "PedidoCompra",
      "type": "manyToOne",
      "required": true,
      "mode": "fk",
      "description": "O pedido de compra recebido total ou parcialmente.",
      "field": "Recebimento.pedidoId"
    }
  ]
} as const satisfies Ns5Readonly<Ns5OntologyIndexV3>;

export type ComprasOntologyIndexType = typeof comprasOntologyIndex;

export default comprasOntologyIndex;
