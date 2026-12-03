/// <mls fileReference="_102020_/l4/financeiro/ontology/TituloReceber.defs.ts" enhancement="_blank"/>

import type { Ns5OntologyEntityV3, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const financeiroEntityTituloReceber = {
  "schemaVersion": "2026-09-17-ns5-ontology-v3.1",
  "moduleName": "financeiro",
  "entityId": "TituloReceber",
  "title": "Título a receber",
  "description": "Cobrança registrada a partir de uma comanda fechada, mensalidade gerada ou ordem de serviço entregue, com pagador, valor, vencimento e referência única à cobrança de origem para impedir duplicidades. O saldo é calculado a partir dos recebimentos efetivos, sem contar os estornados; o título está vencido quando ainda há saldo após o vencimento.",
  "displayField": "sourceReference",
  "relationships": {
    "payer": {
      "relationshipId": "receivablePayer",
      "to": "Pagador",
      "via": "TituloReceber.payerId",
      "cardinality": "N:1",
      "title": "Pagador do título",
      "description": "Cada título pertence a um único pagador do cadastro mestre, vínculo que delimita o acesso no portal.",
      "mode": "fk",
      "required": true
    },
    "payments": {
      "relationshipId": "paymentReceivable",
      "to": "Recebimento",
      "via": "Recebimento.receivableId",
      "cardinality": "1:N",
      "title": "Recebimentos do título",
      "description": "O título pode ter vários recebimentos vinculados, usados para calcular o saldo e compor o extrato e as consultas do portal.",
      "mode": "fk",
      "direction": "to",
      "required": true
    }
  },
  "capabilities": {
    "create": "Registra o título com pagador, valor, vencimento e referência da cobrança quando o processo de entrada recebe uma comanda fechada, uma mensalidade gerada ou uma ordem de serviço entregue.",
    "uniqueKey": "Impede que o reenvio de uma cobrança gere outro título, aplicando na entrada a chave única de origem e referência.",
    "read.byId": "Abre um título pelo identificador já selecionado para conferência pelo caixa, consulta pelo gerente financeiro ou pagamento pelo pagador autenticado, restrito aos próprios títulos no portal.",
    "locate.byColumn": "Localiza títulos por origem ou referência nos índices do módulo para uso do caixa e do gerente financeiro.",
    "listByForeignKey": "Lista títulos pelo vínculo com o pagador para localização pelo caixa, emissão de extrato pelo gerente financeiro e consulta dos próprios títulos no portal com o pagador da sessão.",
    "read.mdmRecord": "Consulta o cadastro mestre pelo vínculo do título para mostrar ao caixa e ao gerente financeiro quem é o pagador, sem copiar seus dados cadastrais.",
    "financeiro.calculateReceivableBalance": "Calcula saldo, quitação e atraso na leitura do título a partir do valor original, do vencimento e dos recebimentos efetivados não estornados, para o caixa, o gerente financeiro e o pagador dos próprios títulos.",
    "financeiro.listOverdueReceivables": "Lista para o gerente financeiro os títulos com vencimento anterior à data atual e saldo positivo, selecionando candidatos pelo índice de vencimento e conferindo o saldo pelos recebimentos vinculados.",
    "financeiro.readReceivablesByPeriodAndSource": "Fornece ao painel do gerente financeiro os recebíveis do período de vencimento selecionado, filtrados ou agrupados pela origem da cobrança.",
    "financeiro.issuePayerStatement": "Emite para o gerente financeiro o extrato do pagador selecionado, reunindo seus títulos, saldos e recebimentos vinculados, inclusive parciais e estornados."
  },
  "rules": [
    "createReceivableFromSource",
    "uniqueSourceCharge",
    "positiveReceivableAmount",
    "receivableBalanceFromEffectivePayments",
    "receivableOverdueAfterDueDate",
    "preventOverpayment",
    "portalOwnReceivables",
    "portalCardPaysOpenBalance",
    "sameDayPaymentReversal"
  ],
  "writer": "inbound",
  "kind": "entity",
  "class": "core",
  "storage": {
    "target": "moduleDatabase",
    "table": "financeiro_tituloreceber",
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
      "payerId": {
        "type": "record",
        "required": true,
        "indexed": true,
        "to": [
          "Pagador"
        ],
        "title": "Pagador",
        "description": "Referência ao pagador no cadastro mestre; no portal, delimita os títulos e recebimentos acessíveis à pessoa autenticada."
      },
      "source": {
        "type": "enum",
        "required": true,
        "indexed": true,
        "values": [
          {
            "value": "restaurant",
            "title": "Restaurante",
            "description": "Cobrança de uma comanda fechada."
          },
          {
            "value": "gym",
            "title": "Academia",
            "description": "Cobrança de uma mensalidade gerada."
          },
          {
            "value": "technicalService",
            "title": "Assistência técnica",
            "description": "Cobrança de uma ordem de serviço entregue."
          }
        ],
        "title": "Origem",
        "description": "Módulo que gerou a cobrança, usado para localizar títulos e comparar recebíveis no painel."
      },
      "sourceReference": {
        "type": "string",
        "required": true,
        "indexed": true,
        "title": "Referência da cobrança de origem",
        "description": "Identificador estável da cobrança no módulo de origem, usado para localizar o título e impedir duplicidade em conjunto com a origem."
      },
      "dueDate": {
        "type": "date",
        "required": true,
        "indexed": true,
        "title": "Vencimento",
        "description": "Data de vencimento informada na origem, usada para ordenar títulos, delimitar períodos de vencimento e identificar atrasos."
      },
      "details": {
        "type": "object",
        "required": true,
        "title": "Detalhes do título",
        "description": "Dados da cobrança que não são usados como filtros de busca.",
        "fields": {
          "amount": {
            "type": "money",
            "required": true,
            "title": "Valor da cobrança",
            "description": "Valor original positivo informado pelo módulo de origem; baixas e estornos afetam o saldo, não este valor."
          },
          "openBalance": {
            "type": "money",
            "derived": true,
            "title": "Saldo em aberto",
            "description": "Valor original do título menos a soma dos recebimentos efetivados vinculados a ele, inclusive os parciais, sem contar pagamentos pendentes ou estornados."
          },
          "settled": {
            "type": "boolean",
            "derived": true,
            "title": "Quitado",
            "description": "O título está quitado quando seu saldo em aberto é zero após considerar os recebimentos efetivados e excluir os estornados."
          },
          "overdue": {
            "type": "boolean",
            "derived": true,
            "title": "Vencido",
            "description": "O título está vencido quando ainda tem saldo em aberto e seu vencimento é anterior à data atual da organização."
          }
        }
      }
    }
  },
  "uniqueKeys": [
    [
      "source",
      "sourceReference"
    ]
  ]
} as const satisfies Ns5Readonly<Ns5OntologyEntityV3>;

export type FinanceiroEntityTituloReceberType = typeof financeiroEntityTituloReceber;

export default financeiroEntityTituloReceber;
