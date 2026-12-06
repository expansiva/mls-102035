/// <mls fileReference="_102047_/l4/financeiro/journeys/index.defs.ts" enhancement="_blank"/>

import type { Ns5JourneyIndexArtifact, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const financeiroJourneyIndex = {
  "schemaVersion": "2026-09-10-ns5-journey-v1",
  "moduleName": "financeiro",
  "journeys": [
    {
      "journeyId": "receberTitulo",
      "actorRef": "caixa",
      "title": "Receber título"
    },
    {
      "journeyId": "estornarRecebimento",
      "actorRef": "caixa",
      "title": "Estornar recebimento"
    },
    {
      "journeyId": "consultarPainelRecebiveis",
      "actorRef": "gerenteFinanceiro",
      "title": "Painel de recebíveis"
    },
    {
      "journeyId": "consultarTitulosVencidos",
      "actorRef": "gerenteFinanceiro",
      "title": "Títulos vencidos"
    },
    {
      "journeyId": "emitirExtrato",
      "actorRef": "gerenteFinanceiro",
      "title": "Emitir extrato"
    },
    {
      "journeyId": "consultarMeusTitulos",
      "actorRef": "pagador",
      "title": "Meus títulos"
    },
    {
      "journeyId": "pagarTitulo",
      "actorRef": "pagador",
      "title": "Pagar título"
    }
  ],
  "systemDecisions": []
} as const satisfies Ns5Readonly<Ns5JourneyIndexArtifact>;

export type FinanceiroJourneyIndexType = typeof financeiroJourneyIndex;

export default financeiroJourneyIndex;
