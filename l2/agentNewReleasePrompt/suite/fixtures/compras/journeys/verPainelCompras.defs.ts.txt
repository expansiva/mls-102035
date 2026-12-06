/// <mls fileReference="_102047_/l4/compras/journeys/verPainelCompras.defs.ts" enhancement="_blank"/>

import type { Ns5JourneyArtifact, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const verPainelComprasJourney = {
  "schemaVersion": "2026-09-10-ns5-journey-v1",
  "journeyId": "verPainelCompras",
  "business": {
    "actorRef": "gerenteCompras",
    "title": "Ver painel de compras",
    "goal": "Acompanhar o painel com solicitações aguardando autorização, pedidos em aberto e atrasados e o total comprado por fornecedor no mês.",
    "entry": {
      "mode": "coldStart"
    },
    "steps": [
      {
        "stepId": "verPainel",
        "kind": "inspect",
        "entity": "PainelCompras",
        "title": "Ver painel de compras",
        "description": "Ver solicitações aguardando autorização, pedidos em aberto e atrasados e o total comprado por fornecedor no mês."
      }
    ],
    "outcome": {
      "statement": "Painel de compras consultado com os indicadores do período.",
      "evidence": [
        "Solicitações aguardando autorização visíveis",
        "Pedidos em aberto, atrasados e total comprado por fornecedor no mês visíveis"
      ]
    }
  }
} as const satisfies Ns5Readonly<Ns5JourneyArtifact>;

export type VerPainelComprasJourneyType = typeof verPainelComprasJourney;

export default verPainelComprasJourney;
