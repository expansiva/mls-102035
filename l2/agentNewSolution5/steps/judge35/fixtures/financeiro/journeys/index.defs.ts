/// <mls fileReference="_102047_/l4/financeiro/journeys/index.defs.ts" enhancement="_blank"/>

import type { Ns5JourneyIndexArtifact, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const financeiroJourneyIndex = {
  "schemaVersion": "2026-09-10-ns5-journey-v1",
  "moduleName": "financeiro",
  "journeys": [
    {
      "journeyId": "receberTitulo",
      "actorRef": "caixa",
      "title": "Receber pagamento de título"
    },
    {
      "journeyId": "estornarRecebimentoDoDia",
      "actorRef": "caixa",
      "title": "Estornar recebimento do dia"
    },
    {
      "journeyId": "acompanharRecebiveis",
      "actorRef": "gerenteFinanceiro",
      "title": "Acompanhar painel de recebíveis"
    },
    {
      "journeyId": "consultarTitulosVencidos",
      "actorRef": "gerenteFinanceiro",
      "title": "Consultar títulos vencidos"
    },
    {
      "journeyId": "emitirExtratoPagador",
      "actorRef": "gerenteFinanceiro",
      "title": "Emitir extrato por pagador"
    },
    {
      "journeyId": "consultarPosicaoNoPortal",
      "actorRef": "pagador",
      "title": "Consultar títulos e recebimentos"
    },
    {
      "journeyId": "pagarTituloNoPortal",
      "actorRef": "pagador",
      "title": "Pagar título pelo portal"
    }
  ],
  "systemDecisions": []
} as const satisfies Ns5Readonly<Ns5JourneyIndexArtifact>;

export type FinanceiroJourneyIndexType = typeof financeiroJourneyIndex;

export default financeiroJourneyIndex;
