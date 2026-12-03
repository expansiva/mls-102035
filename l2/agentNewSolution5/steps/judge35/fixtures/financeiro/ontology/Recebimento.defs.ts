/// <mls fileReference="_102020_/l4/financeiro/ontology/Recebimento.defs.ts" enhancement="_blank"/>

import type { Ns5OntologyEntityV3, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const financeiroEntityRecebimento = {
  "schemaVersion": "2026-09-17-ns5-ontology-v3.1",
  "moduleName": "financeiro",
  "entityId": "Recebimento",
  "title": "Recebimento",
  "description": "Pagamento total ou parcial de um título em dinheiro, Pix ou cartão. No cartão, o recebimento só é registrado após confirmação da Stripe, sem duplicar a baixa. O estorno pelo caixa é permitido apenas no dia do registro, preserva o recebimento no extrato e, no cartão, depende da confirmação do estorno pela Stripe.",
  "displayField": "receivedAt",
  "relationships": {
    "receivable": {
      "relationshipId": "paymentReceivable",
      "to": "TituloReceber",
      "via": "Recebimento.receivableId",
      "cardinality": "N:1",
      "title": "Título a receber",
      "description": "Todo recebimento dá baixa em um único título, que determina o pagador para o portal e o extrato e pode ter vários recebimentos.",
      "mode": "fk",
      "required": "Em todo recebimento."
    },
    "stripePaymentIntent": {
      "relationshipId": "paymentStripeIntent",
      "to": "StripePaymentIntent",
      "via": "Recebimento.stripePaymentIntentId",
      "cardinality": "1:1",
      "title": "Intenção de pagamento na Stripe",
      "description": "Vincula o recebimento em cartão à intenção confirmada; cada intenção pode gerar no máximo uma baixa.",
      "mode": "fk",
      "required": "Quando a forma de pagamento for cartão; não se aplica a dinheiro nem a Pix."
    }
  },
  "capabilities": {
    "read.byId": "Abre pelo identificador um recebimento para conferência do caixa ou do gerente financeiro e, no portal, só o devolve se o título vinculado pertencer ao pagador da sessão.",
    "locate.byColumn": "Lista para o caixa os recebimentos por situação, com filtro na coluna indexada e ordenação pelos registros mais recentes.",
    "listByForeignKey": "Lista pela chave de um ou mais títulos os recebimentos, inclusive parciais e estornados, para conferência no caixa, emissão do extrato pelo gerente financeiro e consulta pelo pagador, limitada no portal aos próprios títulos.",
    "create": "Registra os pagamentos totais ou parciais do caixa em dinheiro ou Pix e cria o recebimento em cartão do caixa ou do portal somente quando o processo aplica a confirmação da Stripe.",
    "transition": "Permite ao caixa solicitar o estorno no dia do registro e altera a situação do recebimento sem apagar o movimento, aguardando a confirmação da Stripe para recompor o saldo em pagamentos com cartão.",
    "uniqueKey": "Impede na gravação, por índice único, que uma mesma intenção não nula da Stripe gere mais de um recebimento.",
    "transaction": "Serializa por título a validação do saldo e a aplicação da baixa ou do estorno em uma transação, evitando que operações do caixa e do processo de confirmação baixem valor acima do saldo ou recomponham o saldo duas vezes.",
    "financeiro.confirmCardPayment": "Valida a confirmação da Stripe, confere o título e o valor da intenção e aplica a baixa sem duplicidade para o caixa ou para o pagador, que só pode pagar o saldo integral de um título próprio no portal.",
    "financeiro.confirmCardReversal": "Concilia a confirmação do estorno integral na Stripe com a solicitação do caixa feita no dia do registro para efetivar o estorno uma única vez.",
    "financeiro.locateDailyReceipts": "Lista para o caixa os recebimentos do dia por intervalo na data de registro indexada, conforme o fuso da organização, dos mais recentes aos mais antigos."
  },
  "rules": [
    "paymentAmountWithinOpenBalance",
    "portalOwnReceivableOnly",
    "portalCardPaysFullOpenBalance",
    "cardPaymentRequiresStripeConfirmation",
    "oneReceiptPerStripeIntent",
    "receiptRegistrationTimestamp",
    "sameDayCashierReversal",
    "cardReversalRequiresStripeConfirmation",
    "reversedReceiptRemainsOnStatement",
    "atomicReceivableBalanceChange",
    "receiptReversalTimestamp"
  ],
  "kind": "entity",
  "class": "event",
  "storage": {
    "target": "moduleDatabase",
    "table": "financeiro_recebimento",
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
      "receivableId": {
        "type": "record",
        "required": true,
        "indexed": true,
        "to": [
          "TituloReceber"
        ],
        "title": "Título a receber",
        "description": "Título ao qual o recebimento dá baixa e pelo qual se identifica o pagador no portal e no extrato."
      },
      "stripePaymentIntentId": {
        "type": "record",
        "indexed": true,
        "to": [
          "StripePaymentIntent"
        ],
        "title": "Intenção de pagamento na Stripe",
        "description": "Referência à intenção confirmada pela Stripe, obrigatória para cartão e ausente para dinheiro e Pix."
      },
      "receivedAt": {
        "type": "timestamp",
        "required": true,
        "indexed": true,
        "title": "Data e hora do registro",
        "description": "Instante preenchido pelo módulo ao registrar o recebimento, usado para ordenar os movimentos e localizar os do dia no fuso da organização; no cartão, o registro só ocorre após a confirmação da Stripe."
      },
      "status": {
        "type": "enum",
        "required": true,
        "indexed": true,
        "values": [
          {
            "value": "confirmed",
            "title": "Confirmado",
            "description": "O valor recebido reduz o saldo em aberto do título."
          },
          {
            "value": "reversed",
            "title": "Estornado",
            "description": "O valor recebido deixa de reduzir o saldo do título, mas o registro permanece no extrato."
          }
        ],
        "title": "Situação do recebimento",
        "description": "Situação gravada pelo módulo para distinguir os recebimentos que dão baixa dos que já foram estornados."
      },
      "details": {
        "type": "object",
        "required": true,
        "title": "Dados do recebimento",
        "description": "Forma e valor do pagamento e, quando houver estorno, a data e hora em que foi efetivado.",
        "fields": {
          "paymentMethod": {
            "type": "enum",
            "required": true,
            "values": [
              {
                "value": "cash",
                "title": "Dinheiro",
                "description": "Pagamento recebido em espécie no caixa."
              },
              {
                "value": "pix",
                "title": "Pix",
                "description": "Pagamento recebido por Pix e registrado pelo caixa."
              },
              {
                "value": "card",
                "title": "Cartão",
                "description": "Pagamento com cartão confirmado pela Stripe."
              }
            ],
            "title": "Forma de pagamento",
            "description": "Forma usada para pagar o título."
          },
          "amount": {
            "type": "money",
            "required": true,
            "title": "Valor recebido",
            "description": "Valor efetivamente recebido e aplicado ao título, preservado mesmo quando estornado.",
            "min": 0.01
          },
          "reversedAt": {
            "type": "timestamp",
            "title": "Data e hora do estorno",
            "description": "Instante preenchido pelo módulo ao efetivar o estorno e recompor o saldo do título; no cartão, somente após a confirmação do estorno pela Stripe."
          }
        }
      }
    }
  },
  "uniqueKeys": [
    [
      "stripePaymentIntentId"
    ]
  ],
  "lifecycleStates": [
    {
      "state": "confirmed",
      "reachedBy": "command"
    },
    {
      "state": "reversed",
      "reachedBy": "actor"
    }
  ],
  "transitions": [
    {
      "transitionId": "receiveCash",
      "from": [],
      "to": "confirmed",
      "by": [
        "caixa"
      ],
      "description": "Ao escolher dinheiro, o caixa registra o valor total ou parcial recebido e cria o recebimento confirmado.",
      "payload": [
        "receivableId",
        "details.amount"
      ],
      "ruleRefs": [
        "paymentAmountWithinOpenBalance",
        "receiptRegistrationTimestamp",
        "atomicReceivableBalanceChange"
      ]
    },
    {
      "transitionId": "receivePix",
      "from": [],
      "to": "confirmed",
      "by": [
        "caixa"
      ],
      "description": "Ao escolher Pix, o caixa registra o valor total ou parcial recebido e cria o recebimento confirmado.",
      "payload": [
        "receivableId",
        "details.amount"
      ],
      "ruleRefs": [
        "paymentAmountWithinOpenBalance",
        "receiptRegistrationTimestamp",
        "atomicReceivableBalanceChange"
      ]
    },
    {
      "transitionId": "receiveCard",
      "from": [],
      "to": "confirmed",
      "by": [],
      "description": "O processo cria o recebimento confirmado somente após validar a confirmação da Stripe para o pagamento total ou parcial iniciado pelo caixa ou para o pagamento do saldo integral de um título próprio no portal.",
      "payload": [
        "receivableId",
        "stripePaymentIntentId",
        "details.amount"
      ],
      "ruleRefs": [
        "paymentAmountWithinOpenBalance",
        "portalOwnReceivableOnly",
        "portalCardPaysFullOpenBalance",
        "cardPaymentRequiresStripeConfirmation",
        "oneReceiptPerStripeIntent",
        "receiptRegistrationTimestamp",
        "atomicReceivableBalanceChange"
      ]
    },
    {
      "transitionId": "estornar",
      "from": [
        "confirmed"
      ],
      "to": "reversed",
      "by": [
        "caixa"
      ],
      "description": "O caixa solicita o estorno integral no mesmo dia do registro, no fuso da organização; em dinheiro ou Pix, o módulo efetiva o estorno nesse comando e, em cartão, mantém o recebimento confirmado até a Stripe confirmar o estorno solicitado, quando registra a data, recompõe o saldo uma única vez e mantém o movimento no extrato como estornado.",
      "payload": [],
      "ruleRefs": [
        "sameDayCashierReversal",
        "cardReversalRequiresStripeConfirmation",
        "reversedReceiptRemainsOnStatement",
        "atomicReceivableBalanceChange",
        "receiptReversalTimestamp"
      ]
    }
  ]
} as const satisfies Ns5Readonly<Ns5OntologyEntityV3>;

export type FinanceiroEntityRecebimentoType = typeof financeiroEntityRecebimento;

export default financeiroEntityRecebimento;
