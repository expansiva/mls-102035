/// <mls fileReference="_102047_/l4/compras/ontology/Produto.defs.ts" enhancement="_blank"/>

import type { Ns5OntologyEntityV3, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const comprasEntityProduto = {
  "schemaVersion": "2026-09-17-ns5-ontology-v3.1",
  "moduleName": "compras",
  "entityId": "Produto",
  "title": "Produto",
  "description": "Produto do catálogo compartilhado que a organização compra; os dados do produto são mantidos pelo módulo de estoque e apenas referenciados aqui.",
  "displayField": "details.identification.name",
  "relationships": {
    "produtosFornecedores": {
      "relationshipId": "produtoFornecedorProduto",
      "to": "ProdutoFornecedor",
      "via": "ProdutoFornecedor.produtoId",
      "cardinality": "1:N",
      "title": "Fornecedores que fornecem este produto",
      "description": "Os fornecedores que fornecem este produto pelo preço combinado, registrados em ProdutoFornecedor.",
      "mode": "fk",
      "direction": "to",
      "required": true
    },
    "solicitacoesDoProduto": {
      "relationshipId": "solicitacaoProduto",
      "to": "SolicitacaoCompra",
      "via": "SolicitacaoCompra.produtoId",
      "cardinality": "1:N",
      "title": "Solicitações que pedem este produto",
      "description": "As solicitações de compra que pedem este produto.",
      "mode": "fk",
      "direction": "to",
      "required": true
    },
    "pedidosDoProduto": {
      "relationshipId": "pedidoProduto",
      "to": "PedidoCompra",
      "via": "PedidoCompra.produtoId",
      "cardinality": "1:N",
      "title": "Pedidos que compram este produto",
      "description": "Os pedidos de compra que compram este produto.",
      "mode": "fk",
      "direction": "to",
      "required": true
    }
  },
  "capabilities": {
    "read.byId": "Lê o produto pelo id já conhecido, para preencher as listas de solicitações, pedidos e produtos de fornecedores que apontam para ele.",
    "locate.byName": "Encontra produtos cujo nome contém o texto digitado; o comprador usa para localizar o produto a comprar ao abrir uma solicitação e ao cadastrar o produto que um fornecedor fornece."
  },
  "rules": [
    "rule-foreign-namespace-refused",
    "rule-identity-never-in-namespace"
  ],
  "writer": "inbound",
  "kind": "role",
  "subtype": "Product",
  "roleTag": "compras.Produto",
  "source": "/_102034_/l4/ontology/mdm.defs.ts",
  "record": {
    "fields": {
      "id": {
        "type": "uuid",
        "required": true,
        "indexed": true,
        "derived": true,
        "description": "mdmId; stable through promotion and merge."
      },
      "version": {
        "type": "integer",
        "required": true,
        "derived": true,
        "writePrecondition": true,
        "description": "Bumped by the engine on every write; optimistic concurrency."
      },
      "details": {
        "type": "object",
        "required": true,
        "description": "The JSONB document, as a map of groups (see groups).",
        "fields": {
          "identification": {
            "type": "object",
            "owner": "platform",
            "fields": {
              "subtype": {
                "type": "enum",
                "required": true,
                "indexed": true,
                "derived": true,
                "values": [
                  {
                    "value": "Product",
                    "title": "Produto"
                  }
                ],
                "description": "Sempre Product; identifica este registro como um produto do catálogo.",
                "title": "Subtipo"
              },
              "name": {
                "type": "string",
                "required": true,
                "indexed": true,
                "maxLength": 200,
                "description": "Nome do produto, como um humano o reconhece; é o filtro de texto usado para localizá-lo.",
                "title": "Nome"
              },
              "status": {
                "type": "enum",
                "required": true,
                "indexed": true,
                "derived": true,
                "values": [
                  {
                    "value": "Active",
                    "title": "Ativo"
                  },
                  {
                    "value": "Inactive",
                    "title": "Inativo"
                  },
                  {
                    "value": "Merged",
                    "title": "Mesclado"
                  },
                  {
                    "value": "Blocked",
                    "title": "Bloqueado"
                  }
                ],
                "title": "Situação",
                "description": "Situação do registro no MDM, mantida pelo motor."
              },
              "countryCode": {
                "type": "string",
                "required": true,
                "indexed": true,
                "pattern": "^[A-Z]{2}$",
                "maxLength": 2,
                "default": "US",
                "description": "Código ISO 3166-1 alpha-2 do país do produto.",
                "title": "País"
              },
              "tags": {
                "type": "string",
                "required": true,
                "collection": true,
                "derived": true,
                "description": "Papéis de módulo sobre o registro, incluindo compras.Produto; escrito pelo motor ao vincular o papel.",
                "title": "Papéis"
              }
            },
            "description": "Also columns of the index table; that is what makes them filterable and sortable. A field earns a column only when something has to filter or sort by it."
          },
          "base": {
            "type": "object",
            "owner": "platform",
            "fields": {
              "aliases": {
                "type": "string",
                "required": true,
                "collection": true,
                "description": "Outros nomes pelos quais o produto pode ser conhecido.",
                "title": "Outros nomes"
              },
              "relationshipRefs": {
                "type": "object",
                "required": true,
                "derived": true,
                "description": "Chaves compactas dos relacionamentos de nível 1, recalculadas pelo motor a cada vínculo.",
                "title": "Referências de relacionamento"
              }
            },
            "description": "What every record has, whatever its subtype, and which nothing filters by."
          },
          "product": {
            "type": "object",
            "owner": "platform",
            "fields": {
              "sku": {
                "type": "string",
                "description": "Unidade de manutenção de estoque (SKU) interna do produto.",
                "title": "SKU"
              },
              "productType": {
                "type": "enum",
                "values": [
                  {
                    "value": "Physical",
                    "title": "Físico"
                  },
                  {
                    "value": "Digital",
                    "title": "Digital"
                  },
                  {
                    "value": "Bundle",
                    "title": "Kit"
                  },
                  {
                    "value": "Consumable",
                    "title": "Consumível"
                  },
                  {
                    "value": "Other",
                    "title": "Outro"
                  }
                ],
                "title": "Tipo",
                "description": "Tipo do produto."
              },
              "category": {
                "type": "string",
                "title": "Categoria",
                "description": "Categoria do produto."
              },
              "brand": {
                "type": "string",
                "title": "Marca",
                "description": "Marca do produto."
              },
              "unitOfMeasure": {
                "type": "string",
                "description": "Unidade de medida (unidade, caixa, kg, litro, hora).",
                "title": "Unidade de medida"
              },
              "isInventoried": {
                "type": "boolean",
                "description": "Verdadeiro quando o estoque é controlado por localização.",
                "title": "Controla estoque"
              }
            },
            "description": "An inventory or catalog item that can be bought, stocked, sold or offered by suppliers."
          },
          "general": {
            "type": "object",
            "owner": "organization",
            "open": true,
            "description": "Campos promovidos pela organização quando mais de um módulo precisou deles; o módulo lê esta ramificação e não a declara."
          },
          "compras": {
            "type": "object",
            "owner": "module",
            "fields": {},
            "description": "Module namespace; the prompt asked for no data of this module about the record."
          }
        }
      }
    }
  }
} as const satisfies Ns5Readonly<Ns5OntologyEntityV3>;

export type ComprasEntityProdutoType = typeof comprasEntityProduto;

export default comprasEntityProduto;
