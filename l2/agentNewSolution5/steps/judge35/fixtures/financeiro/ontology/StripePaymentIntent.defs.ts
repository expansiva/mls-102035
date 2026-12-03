/// <mls fileReference="_102020_/l4/financeiro/ontology/StripePaymentIntent.defs.ts" enhancement="_blank"/>

import type { Ns5OntologyEntityV3, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const financeiroEntityStripePaymentIntent = {
  "schemaVersion": "2026-09-17-ns5-ontology-v3.1",
  "moduleName": "financeiro",
  "entityId": "StripePaymentIntent",
  "title": "Pagamento com cartão na Stripe",
  "description": "Intenção de pagamento mantida pela Stripe, usada no caixa e no portal para acompanhar a confirmação do cartão e identificar o pagamento a estornar. O módulo não armazena dados do cartão.",
  "displayField": "id",
  "relationships": {
    "recebimento": {
      "relationshipId": "paymentStripeIntent",
      "to": "Recebimento",
      "via": "Recebimento.stripePaymentIntentId",
      "cardinality": "1:1",
      "title": "Recebimento em cartão",
      "description": "Uma intenção confirmada na Stripe pode estar vinculada a, no máximo, um recebimento em cartão; recebimentos em dinheiro ou Pix não usam esse vínculo.",
      "mode": "fk",
      "direction": "to"
    }
  },
  "capabilities": {},
  "rules": [
    "requireConfirmedStripePayment",
    "preventDuplicateStripeSettlement",
    "restrictRefundToSameDay",
    "doNotStoreCardData"
  ],
  "kind": "external",
  "connectionId": "stripe",
  "record": {
    "fields": {
      "id": {
        "type": "string",
        "required": true,
        "title": "Identificador da intenção na Stripe",
        "description": "Identificador retornado pela Stripe, preservado sem alterações para vincular o recebimento em cartão e localizar o pagamento em caso de estorno."
      },
      "amount_received": {
        "type": "integer",
        "required": true,
        "title": "Valor recebido na Stripe",
        "description": "Valor efetivamente recebido pela Stripe, na menor unidade da moeda, usado para conferir o valor da baixa integral ou parcial.",
        "min": 0
      },
      "currency": {
        "type": "string",
        "required": true,
        "title": "Moeda do pagamento",
        "description": "Código de moeda retornado pela Stripe, usado para interpretar o valor recebido."
      }
    }
  }
} as const satisfies Ns5Readonly<Ns5OntologyEntityV3>;

export type FinanceiroEntityStripePaymentIntentType = typeof financeiroEntityStripePaymentIntent;

export default financeiroEntityStripePaymentIntent;
