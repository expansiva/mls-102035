/// <mls fileReference="_102020_/l4/financeiro/ontology/index.defs.ts" enhancement="_blank"/>

import type { Ns5OntologyIndexV3, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const financeiroOntologyIndex = {
  "schemaVersion": "2026-09-17-ns5-ontology-v3.1",
  "moduleName": "financeiro",
  "businessDomain": "Financeiro — contas a receber da organização",
  "platformOntology": "/_102034_/l4/ontology/mdm.defs.ts",
  "moduleNamespace": {
    "key": "financeiro",
    "description": "Branch details.financeiro of the master records this module has a role on; only this module writes it."
  },
  "entities": [
    {
      "entityId": "Pagador",
      "kind": "role",
      "subtype": "Person"
    },
    {
      "entityId": "TituloReceber",
      "kind": "entity",
      "class": "core"
    },
    {
      "entityId": "Recebimento",
      "kind": "entity",
      "class": "event"
    },
    {
      "entityId": "StripePaymentIntent",
      "kind": "external"
    },
    {
      "entityId": "ReceivablesDashboard",
      "kind": "entity",
      "class": "supporting"
    }
  ],
  "relationships": [
    {
      "relationshipId": "receivablePayer",
      "from": "TituloReceber",
      "to": "Pagador",
      "type": "manyToOne",
      "required": true,
      "mode": "fk",
      "description": "Cada título pertence a um único pagador do cadastro mestre, vínculo que delimita o acesso no portal.",
      "field": "TituloReceber.payerId"
    },
    {
      "relationshipId": "paymentReceivable",
      "from": "Recebimento",
      "to": "TituloReceber",
      "type": "manyToOne",
      "required": true,
      "mode": "fk",
      "description": "Cada recebimento dá baixa em um único título, que pode ter vários recebimentos e determina o pagador para o portal e o extrato.",
      "field": "Recebimento.receivableId"
    },
    {
      "relationshipId": "paymentStripeIntent",
      "from": "Recebimento",
      "to": "StripePaymentIntent",
      "type": "oneToOne",
      "required": false,
      "mode": "fk",
      "description": "Somente o recebimento em cartão referencia a intenção confirmada na Stripe, e a mesma intenção não pode gerar duas baixas.",
      "field": "Recebimento.stripePaymentIntentId"
    }
  ]
} as const satisfies Ns5Readonly<Ns5OntologyIndexV3>;

export type FinanceiroOntologyIndexType = typeof financeiroOntologyIndex;

export default financeiroOntologyIndex;
