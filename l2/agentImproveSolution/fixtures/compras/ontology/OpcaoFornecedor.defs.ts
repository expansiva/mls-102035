/// <mls fileReference="_102047_/l4/compras/ontology/OpcaoFornecedor.defs.ts" enhancement="_blank"/>

import type { Ns5OntologyEntityV3, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const comprasEntityOpcaoFornecedor = {
  "schemaVersion": "2026-09-17-ns5-ontology-v3.1",
  "moduleName": "compras",
  "entityId": "OpcaoFornecedor",
  "title": "Opção de fornecedor",
  "description": "Estimativa pesquisada de fornecedor e preço para a solicitação, com preço unitário, moeda, prazo de entrega, fonte e data da pesquisa.",
  "displayField": "fornecedorId",
  "relationships": {
    "solicitacao": {
      "relationshipId": "opcaoSolicitacao",
      "to": "SolicitacaoCompra",
      "via": "OpcaoFornecedor.solicitacaoId",
      "cardinality": "N:1",
      "title": "Solicitação de compra",
      "description": "A solicitação para a qual a opção de fornecedor e preço foi pesquisada.",
      "mode": "fk",
      "required": true
    },
    "fornecedor": {
      "relationshipId": "opcaoFornecedor",
      "to": "Fornecedor",
      "via": "OpcaoFornecedor.fornecedorId",
      "cardinality": "N:1",
      "title": "Fornecedor",
      "description": "O fornecedor da opção de preço pesquisada.",
      "mode": "fk",
      "required": true
    },
    "pedido": {
      "relationshipId": "pedidoOpcao",
      "to": "PedidoCompra",
      "via": "PedidoCompra.opcaoId",
      "cardinality": "1:1",
      "title": "Pedido de compra",
      "description": "O pedido de compra gerado a partir desta opção quando ela foi escolhida na autorização.",
      "mode": "fk",
      "direction": "to",
      "required": true
    }
  },
  "capabilities": {
    "read.byId": "Lê uma opção de fornecedor já conhecida; o gerente usa ao abrir a opção escolhida durante a autorização.",
    "locate.byColumn": "Lista as opções filtradas por fornecedor ou por solicitação, para o comprador e o gerente revisarem as estimativas pesquisadas.",
    "listByForeignKey": "Lista as opções de uma solicitação, exibidas pelo gerente na tela de autorização junto com o fornecedor e o preço de cada uma.",
    "create": "A IA cria a opção ao concluir a pesquisa de fornecedor e preço na etapa pesquisarOpcoes; ninguém digita uma opção e a pesquisa nunca autoriza nem compra.",
    "delete": "Remove uma opção antes da autorização, quando a pesquisa é refeita ou o comprador descarta uma estimativa.",
    "transaction": "Grava as até três opções pesquisadas de uma solicitação de uma só vez, tudo ou nada.",
    "read.mdmRecord": "Lê o fornecedor (empresa) da opção para mostrar razão social e CNPJ na tela de autorização, sem copiar dados do cadastro para a tabela."
  },
  "rules": [
    "maxTresOpcoesPorSolicitacao"
  ],
  "kind": "entity",
  "class": "supporting",
  "storage": {
    "target": "moduleDatabase",
    "table": "compras_opcaofornecedor",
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
        "description": "A solicitação de compra para a qual esta opção de fornecedor e preço foi pesquisada."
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
        "description": "O fornecedor desta opção de preço pesquisada."
      },
      "details": {
        "type": "object",
        "required": true,
        "filledBy": "system",
        "title": "Detalhes da opção",
        "description": "Dados pesquisados da estimativa: preço unitário, moeda, prazo de entrega, fonte e data da pesquisa.",
        "fields": {
          "precoUnitario": {
            "type": "money",
            "required": true,
            "filledBy": "system",
            "title": "Preço unitário",
            "description": "Preço unitário estimado do produto nesta opção, na moeda informada."
          },
          "moeda": {
            "type": "string",
            "required": true,
            "filledBy": "system",
            "title": "Moeda",
            "description": "Código ISO da moeda do preço unitário (ex.: BRL).",
            "pattern": "^[A-Z]{3}$",
            "maxLength": 3
          },
          "prazoEntrega": {
            "type": "date",
            "required": true,
            "filledBy": "system",
            "title": "Prazo de entrega",
            "description": "Data prevista em que o fornecedor entrega o produto, informada pela pesquisa."
          },
          "tipoFonte": {
            "type": "enum",
            "required": true,
            "filledBy": "system",
            "values": [
              {
                "value": "web",
                "title": "Pesquisa na web"
              },
              {
                "value": "compraAnterior",
                "title": "Compra anterior"
              }
            ],
            "title": "Tipo de fonte",
            "description": "De onde veio a estimativa: pesquisa na web ou compra anterior registrada no módulo."
          },
          "fonte": {
            "type": "text",
            "required": true,
            "filledBy": "system",
            "title": "Fonte",
            "description": "Endereço da página pesquisada, quando a fonte é a web, ou a referência da compra anterior de onde veio o preço."
          },
          "dataPesquisa": {
            "type": "timestamp",
            "required": true,
            "filledBy": "system",
            "title": "Data da pesquisa",
            "description": "Data e hora em que a IA pesquisou e registrou esta opção."
          },
          "escolhida": {
            "type": "boolean",
            "derived": true,
            "title": "Escolhida na autorização",
            "description": "Verdadeiro quando o gerente escolheu esta opção na autorização e o sistema gerou o pedido de compra a partir dela; lê se existe um pedido apontando para esta opção."
          }
        }
      }
    }
  }
} as const satisfies Ns5Readonly<Ns5OntologyEntityV3>;

export type ComprasEntityOpcaoFornecedorType = typeof comprasEntityOpcaoFornecedor;

export default comprasEntityOpcaoFornecedor;
