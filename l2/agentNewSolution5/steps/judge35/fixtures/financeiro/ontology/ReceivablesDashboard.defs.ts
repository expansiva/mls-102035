/// <mls fileReference="_102020_/l4/financeiro/ontology/ReceivablesDashboard.defs.ts" enhancement="_blank"/>

import type { Ns5OntologyEntityV3, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const financeiroEntityReceivablesDashboard = {
  "schemaVersion": "2026-09-17-ns5-ontology-v3.1",
  "moduleName": "financeiro",
  "entityId": "ReceivablesDashboard",
  "title": "Painel de recebíveis",
  "description": "Visão calculada para o gerente financeiro, agrupada por origem no período de vencimento selecionado, com total dos títulos, total recebido líquido de estornos, saldo em aberto e saldo vencido dos títulos do recorte.",
  "displayField": "sourceModule",
  "relationships": {},
  "capabilities": {
    "aggregate.byWindow": "Consolida os valores de TituloReceber e dos respectivos registros de Recebimento em janelas diárias de vencimento, agrupadas pelo módulo de origem, para o painel do gerente financeiro.",
    "read.window": "Permite ao gerente financeiro consultar os totais dos recebíveis pelo período de vencimento e, opcionalmente, pelo módulo de origem, usando as colunas indexadas.",
    "refresh": "Recalcula o resumo relacional para o gerente financeiro quando títulos, recebimentos ou estornos mudam e na virada do dia da organização, quando um saldo em aberto pode passar a vencido."
  },
  "rules": [
    "dashboardManagerOnly",
    "dashboardDueDateGrouping",
    "dashboardNetReceipts",
    "dashboardOverdueBalance"
  ],
  "kind": "entity",
  "class": "supporting",
  "storage": {
    "target": "moduleDatabase",
    "table": "financeiro_receivablesdashboard",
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
      "windowStart": {
        "type": "timestamp",
        "required": true,
        "indexed": true,
        "derived": true,
        "title": "Início da janela de vencimento",
        "description": "Início do dia de vencimento dos títulos a receber, no fuso horário da organização. É usado para selecionar o período do painel, independentemente da data dos pagamentos."
      },
      "sourceModule": {
        "type": "string",
        "required": true,
        "indexed": true,
        "derived": true,
        "title": "Módulo de origem",
        "description": "Código do módulo que originou os títulos a receber, copiado dos títulos do grupo para permitir a consulta por origem."
      },
      "details": {
        "type": "object",
        "required": true,
        "derived": true,
        "title": "Totais do grupo",
        "description": "Indicadores recalculados a partir de TituloReceber e dos respectivos registros de Recebimento, por dia de vencimento e módulo de origem.",
        "fields": {
          "titleTotal": {
            "type": "number",
            "required": true,
            "derived": true,
            "title": "Total dos títulos",
            "description": "Soma do valor original dos títulos com vencimento no dia e na origem deste grupo, incluindo os títulos sem recebimento."
          },
          "netReceivedTotal": {
            "type": "number",
            "required": true,
            "derived": true,
            "title": "Total recebido líquido de estornos",
            "description": "Soma dos recebimentos efetivados dos títulos do grupo, inclusive parciais, descontados os estornos efetivados. O recorte usa o vencimento do título, não a data do recebimento ou do estorno."
          },
          "openBalance": {
            "type": "number",
            "required": true,
            "derived": true,
            "title": "Saldo em aberto",
            "description": "Soma dos valores ainda a receber dos títulos do grupo, após abater de cada título o que foi recebido líquido de estornos."
          },
          "overdueBalance": {
            "type": "number",
            "required": true,
            "derived": true,
            "title": "Saldo vencido",
            "description": "Parcela do saldo em aberto dos títulos do grupo cujo vencimento é anterior à data corrente no fuso horário da organização; títulos com vencimento hoje não entram nesse saldo."
          }
        }
      }
    }
  }
} as const satisfies Ns5Readonly<Ns5OntologyEntityV3>;

export type FinanceiroEntityReceivablesDashboardType = typeof financeiroEntityReceivablesDashboard;

export default financeiroEntityReceivablesDashboard;
