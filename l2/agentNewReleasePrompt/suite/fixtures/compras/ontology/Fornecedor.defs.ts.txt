/// <mls fileReference="_102047_/l4/compras/ontology/Fornecedor.defs.ts" enhancement="_blank"/>

import type { Ns5OntologyEntityV3, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const comprasEntityFornecedor = {
  "schemaVersion": "2026-09-17-ns5-ontology-v3.1",
  "moduleName": "compras",
  "entityId": "Fornecedor",
  "title": "Fornecedor",
  "description": "Empresa com CNPJ, razão social e contato que fornece produtos à organização.",
  "displayField": "details.identification.name",
  "relationships": {
    "produtoFornecedor": {
      "relationshipId": "produtoFornecedorFornecedor",
      "to": "ProdutoFornecedor",
      "via": "ProdutoFornecedor.fornecedorId",
      "cardinality": "1:N",
      "title": "Produtos fornecidos",
      "description": "Produtos que este fornecedor fornece, com o preço combinado.",
      "mode": "fk",
      "direction": "to",
      "required": true
    },
    "opcaoFornecedor": {
      "relationshipId": "opcaoFornecedor",
      "to": "OpcaoFornecedor",
      "via": "OpcaoFornecedor.fornecedorId",
      "cardinality": "1:N",
      "title": "Opções de preço pesquisadas",
      "description": "Opções de preço pesquisadas para solicitações, deste fornecedor.",
      "mode": "fk",
      "direction": "to",
      "required": true
    },
    "pedidoFornecedor": {
      "relationshipId": "pedidoFornecedor",
      "to": "PedidoCompra",
      "via": "PedidoCompra.fornecedorId",
      "cardinality": "1:N",
      "title": "Pedidos de compra",
      "description": "Pedidos de compra feitos a este fornecedor.",
      "mode": "fk",
      "direction": "to",
      "required": true
    }
  },
  "capabilities": {
    "read.byId": "Lê um fornecedor quando o id já é conhecido; usado pelas listas de produtos, opções e pedidos para preencher o fornecedor apontado.",
    "locate.byName": "Encontra fornecedores pelo nome digitado; usado pelo comprador para procurar se o fornecedor já está cadastrado antes de criar.",
    "locate.byDocument": "Encontra o fornecedor pelo CNPJ; usado no cadastro para deduplicar antes de criar.",
    "register.createOrAttach": "Cria o fornecedor quando não existe e o marca com o papel compras.Fornecedor; usado pelo comprador ao cadastrar um novo fornecedor.",
    "edit.platformFields": "Altera nome, CNPJ, razão social e endereços do fornecedor; usado pelo comprador para manter os dados cadastrais.",
    "link.contact": "Adiciona telefone ou e-mail de contato do fornecedor; usado pelo comprador ao registrar o contato do fornecedor.",
    "inactivate": "Tira o fornecedor de uso sem apagar e permite reativar; usado quando o fornecedor deixa de fornecer.",
    "listLinks": "Mostra os registros relacionados ao fornecedor, como produtos fornecidos e pedidos; usado na tela do fornecedor."
  },
  "rules": [
    "rule-foreign-namespace-refused",
    "rule-delete-blocked-by-relationships",
    "rule-identity-never-in-namespace",
    "rule-company-legal-name-required"
  ],
  "kind": "role",
  "subtype": "Company",
  "roleTag": "compras.Fornecedor",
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
              "name": {
                "type": "string",
                "required": true,
                "indexed": true,
                "maxLength": 200,
                "description": "Nome pelo qual o fornecedor é reconhecido; é o único texto usado para filtrar.",
                "title": "Nome"
              },
              "docType": {
                "type": "enum",
                "indexed": true,
                "values": [
                  {
                    "value": "CNPJ",
                    "title": "CNPJ"
                  }
                ],
                "title": "Tipo de documento",
                "description": "O documento do fornecedor é sempre o CNPJ.",
                "required": true
              },
              "docId": {
                "type": "string",
                "indexed": true,
                "description": "Número do CNPJ do fornecedor, único entre os registros permanentes.",
                "title": "CNPJ",
                "required": true
              },
              "countryCode": {
                "type": "string",
                "required": true,
                "indexed": true,
                "pattern": "^[A-Z]{2}$",
                "maxLength": 2,
                "default": "US",
                "description": "País do fornecedor, código ISO 3166-1 alfa-2.",
                "title": "País"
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
                "description": "Situação do registro na plataforma: ativo, inativo, mesclado ou bloqueado."
              },
              "tags": {
                "type": "string",
                "required": true,
                "collection": true,
                "derived": true,
                "description": "Papéis do módulo sobre o registro, como compras.Fornecedor.",
                "title": "Papéis"
              }
            },
            "description": "Os campos da plataforma que identificam o fornecedor e pelos quais ele é filtrado."
          },
          "base": {
            "type": "object",
            "owner": "platform",
            "fields": {
              "aliases": {
                "type": "string",
                "required": true,
                "collection": true,
                "description": "Outros nomes pelos quais o fornecedor é conhecido, como o nome fantasia.",
                "title": "Nomes alternativos"
              },
              "addresses": {
                "type": "object",
                "required": true,
                "collection": true,
                "of": "Address",
                "title": "Endereços",
                "description": "Endereços do fornecedor, como sede e local de entrega."
              },
              "contacts": {
                "type": "object",
                "required": true,
                "collection": true,
                "of": "ContactSummary",
                "derived": true,
                "description": "Resumo dos canais de contato do fornecedor (telefone, e-mail), ligados por HasContact.",
                "title": "Contatos"
              },
              "relationshipRefs": {
                "type": "object",
                "required": true,
                "derived": true,
                "description": "Chaves compactas dos relacionamentos, recalculadas a cada ligação.",
                "title": "Referências de relacionamento"
              }
            },
            "description": "O que todo registro tem, qualquer que seja o subtipo."
          },
          "company": {
            "type": "object",
            "owner": "platform",
            "fields": {
              "companyKind": {
                "type": "enum",
                "required": true,
                "values": [
                  {
                    "value": "LegalEntity",
                    "title": "Pessoa jurídica"
                  }
                ],
                "description": "O fornecedor é uma pessoa jurídica.",
                "title": "Tipo de empresa"
              },
              "legalName": {
                "type": "string",
                "required": true,
                "description": "Razão social oficial registrada do fornecedor.",
                "title": "Razão social"
              },
              "tradeName": {
                "type": "string",
                "description": "Nome fantasia do fornecedor; também entra em aliases para ser encontrado pelo filtro.",
                "title": "Nome fantasia"
              }
            },
            "description": "Dados específicos do subtipo Empresa."
          },
          "general": {
            "type": "object",
            "owner": "organization",
            "open": true,
            "description": "Campos promovidos pela organização quando mais de um módulo precisou deles; este módulo lê e não declara."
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

export type ComprasEntityFornecedorType = typeof comprasEntityFornecedor;

export default comprasEntityFornecedor;
