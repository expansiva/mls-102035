/// <mls fileReference="_102047_/l4/financeiro/access.defs.ts" enhancement="_blank"/>

import type { Ns5AccessArtifact, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const financeiroAccess = {
  "schemaVersion": "2026-09-12-ns5-access-v3",
  "moduleName": "financeiro",
  "actors": [
    {
      "actorId": "caixa",
      "kind": "internal",
      "origin": "named",
      "title": "Caixa",
      "description": "Pessoa da organização que recebe os títulos a receber (dinheiro, pix ou cartão via Stripe), dá baixa parcial e estorna um recebimento no mesmo dia.",
      "personEntity": ""
    },
    {
      "actorId": "gerenteFinanceiro",
      "kind": "internal",
      "origin": "named",
      "title": "Gerente Financeiro",
      "description": "Pessoa da organização que acompanha o painel de recebíveis por período e por origem, consulta os títulos vencidos e emite extrato por pagador.",
      "personEntity": ""
    },
    {
      "actorId": "pagador",
      "kind": "external",
      "origin": "named",
      "title": "Pagador",
      "description": "Pessoa que acessa o portal, visualiza somente os próprios títulos e recebimentos e paga um título em aberto com cartão.",
      "personEntity": "Pagador"
    }
  ],
  "grants": [
    {
      "grantId": "caixaRecebimentos",
      "actorRef": "caixa",
      "title": "Caixa — títulos e recebimentos",
      "description": "Permite ao caixa localizar pagadores e títulos a receber, consultar o título, registrar recebimentos em dinheiro, pix ou cartão via Stripe com baixa total ou parcial e estornar um recebimento feito no mesmo dia.",
      "entityRefs": [
        "Pagador",
        "Titulo",
        "Recebimento"
      ],
      "dataScope": {
        "mode": "organization",
        "description": "Registros de toda a organização: o caixa trabalha com qualquer pagador, título e recebimento do contas a receber."
      },
      "disclosure": {
        "mode": "fullRecord",
        "description": "Lê o registro completo do pagador, do título e do recebimento para localizar, consultar, receber e estornar."
      }
    },
    {
      "grantId": "gerenteFinanceiroRecebiveis",
      "actorRef": "gerenteFinanceiro",
      "title": "Gerente financeiro — recebíveis, vencidos e extrato",
      "description": "Permite ao gerente financeiro acompanhar o painel de recebíveis por período e origem, consultar os títulos vencidos, visualizar títulos e recebimentos e emitir o extrato por pagador.",
      "entityRefs": [
        "Pagador",
        "Titulo",
        "Recebimento",
        "PainelRecebiveis",
        "Extrato"
      ],
      "dataScope": {
        "mode": "organization",
        "description": "Registros de toda a organização para o acompanhamento financeiro e a emissão de extratos."
      },
      "disclosure": {
        "mode": "fullRecord",
        "description": "Lê o registro completo dos pagadores, títulos, recebimentos e das consolidações do painel e do extrato."
      }
    },
    {
      "grantId": "pagadorPortal",
      "actorRef": "pagador",
      "title": "Pagador — portal do cliente",
      "description": "Permite ao pagador visualizar somente os próprios títulos e recebimentos e pagar um título em aberto com cartão.",
      "entityRefs": [
        "Titulo",
        "Recebimento"
      ],
      "dataScope": {
        "mode": "own",
        "description": "Somente os títulos e recebimentos do próprio pagador, alcançados a partir do pagador da sessão: Titulo.pagadorId e, via título, o Recebimento.",
        "anchorEntity": "Pagador"
      },
      "disclosure": {
        "mode": "fieldsOnly",
        "description": "Lê os próprios títulos por completo e os próprios recebimentos sem o identificador interno do Stripe nem a observação interna do caixa.",
        "deniedFields": [
          "Recebimento.details.stripePaymentIntentId",
          "Recebimento.details.observacao"
        ]
      }
    }
  ]
} as const satisfies Ns5Readonly<Ns5AccessArtifact>;

export type FinanceiroAccessType = typeof financeiroAccess;

export default financeiroAccess;
