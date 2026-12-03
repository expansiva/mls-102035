/// <mls fileReference="_102047_/l4/financeiro/journeys/consultarPosicaoNoPortal.defs.ts" enhancement="_blank"/>

import type { Ns5JourneyArtifact, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const consultarPosicaoNoPortalJourney = {
  "schemaVersion": "2026-09-10-ns5-journey-v1",
  "journeyId": "consultarPosicaoNoPortal",
  "business": {
    "actorRef": "pagador",
    "title": "Consultar títulos e recebimentos",
    "goal": "Conferir no portal apenas os próprios títulos e recebimentos.",
    "icon": "files",
    "entry": {
      "mode": "coldStart"
    },
    "steps": [
      {
        "stepId": "localizarMeusTitulos",
        "kind": "locate",
        "entity": "TituloReceber",
        "title": "Localizar meus títulos",
        "description": "Acesse a lista de títulos vinculados ao seu acesso no portal.",
        "icon": "search"
      },
      {
        "stepId": "consultarMeusTitulos",
        "kind": "inspect",
        "entity": "TituloReceber",
        "title": "Consultar meus títulos",
        "description": "Confira a origem, o vencimento, o valor e o saldo em aberto de seus títulos.",
        "icon": "file-text"
      },
      {
        "stepId": "consultarMeusRecebimentos",
        "kind": "inspect",
        "entity": "Recebimento",
        "title": "Consultar meus recebimentos",
        "description": "Consulte os recebimentos vinculados aos seus próprios títulos.",
        "icon": "receipt"
      }
    ],
    "outcome": {
      "statement": "O pagador confere no portal suas cobranças e seus pagamentos, sem visualizar dados de outros pagadores.",
      "evidence": [
        "A lista apresenta somente títulos do próprio pagador.",
        "Os recebimentos exibidos estão vinculados aos títulos do próprio pagador."
      ]
    }
  }
} as const satisfies Ns5Readonly<Ns5JourneyArtifact>;

export type ConsultarPosicaoNoPortalJourneyType = typeof consultarPosicaoNoPortalJourney;

export default consultarPosicaoNoPortalJourney;
