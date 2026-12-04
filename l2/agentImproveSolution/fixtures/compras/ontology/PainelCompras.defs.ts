/// <mls fileReference="_102047_/l4/compras/ontology/PainelCompras.defs.ts" enhancement="_blank"/>

import type { Ns5OntologyEntityV3, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const comprasEntityPainelCompras = {
  "schemaVersion": "2026-09-17-ns5-ontology-v3.1",
  "moduleName": "compras",
  "entityId": "PainelCompras",
  "title": "Painel de compras",
  "description": "Painel recalculado com as solicitações aguardando autorização, os pedidos em aberto e atrasados e o total comprado por fornecedor no mês.",
  "displayField": "periodo",
  "relationships": {},
  "capabilities": {
    "read.window": "Lê o painel por período e por fornecedor usando as colunas indexadas de tempo e grupo; o gerente de compras acompanha as solicitações aguardando autorização, os pedidos em aberto e atrasados e o total comprado por fornecedor.",
    "read.mdmRecord": "Lê o registro do fornecedor apontado pela chave de grupo para rotular a linha do total comprado; o gerente de compras vê o nome do fornecedor em cada linha do painel.",
    "rebuild": "Recomputa o painel inteiro a partir das solicitações de compra, dos pedidos e dos recebimentos, agrupando por mês e por fornecedor; a plataforma recalcula na publicação ou na migração do esquema."
  },
  "rules": [],
  "kind": "entity",
  "class": "core",
  "storage": {
    "target": "moduleDatabase",
    "table": "compras_painelcompras",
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
      "periodo": {
        "type": "timestamp",
        "required": true,
        "indexed": true,
        "derived": true,
        "title": "Período",
        "description": "Mês que a linha do painel resume, como o início do mês; é a coluna de tempo pela qual o painel é filtrado e a chave da série."
      },
      "fornecedorId": {
        "type": "string",
        "indexed": true,
        "derived": true,
        "title": "Fornecedor",
        "description": "Identificador MDM do fornecedor na linha do total comprado por fornecedor; ausente nas linhas de totais gerais do mês."
      },
      "details": {
        "type": "object",
        "required": true,
        "title": "Medidas do painel",
        "description": "As medidas recalculadas do painel: solicitações aguardando autorização, pedidos em aberto e atrasados e o total comprado por fornecedor no mês.",
        "fields": {
          "solicitacoesAguardandoAutorizacao": {
            "type": "integer",
            "required": true,
            "derived": true,
            "title": "Solicitações aguardando autorização",
            "description": "Quantidade de solicitações de compra aguardando autorização no período."
          },
          "pedidosEmAberto": {
            "type": "integer",
            "required": true,
            "derived": true,
            "title": "Pedidos em aberto",
            "description": "Quantidade de pedidos de compra em aberto no período."
          },
          "pedidosAtrasados": {
            "type": "integer",
            "required": true,
            "derived": true,
            "title": "Pedidos atrasados",
            "description": "Quantidade de pedidos de compra atrasados no período."
          },
          "totalComprado": {
            "type": "money",
            "required": true,
            "derived": true,
            "title": "Total comprado",
            "description": "Soma dos valores comprados do fornecedor no mês."
          }
        },
        "derived": true
      }
    }
  }
} as const satisfies Ns5Readonly<Ns5OntologyEntityV3>;

export type ComprasEntityPainelComprasType = typeof comprasEntityPainelCompras;

export default comprasEntityPainelCompras;
