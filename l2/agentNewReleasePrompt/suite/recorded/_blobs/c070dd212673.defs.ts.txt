/// <mls fileReference="_102047_/l4/financeiro/journeys/consultarMeusTitulos.defs.ts" enhancement="_blank"/>

import type { Ns5JourneyArtifact, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const consultarMeusTitulosJourney = {
  "schemaVersion": "2026-09-10-ns5-journey-v1",
  "journeyId": "consultarMeusTitulos",
  "business": {
    "actorRef": "pagador",
    "title": "Meus títulos",
    "goal": "Visualizar somente os próprios títulos e recebimentos.",
    "entry": {
      "mode": "coldStart"
    },
    "steps": [
      {
        "stepId": "listarMeusTitulos",
        "kind": "locate",
        "entity": "Titulo",
        "title": "Meus títulos",
        "description": "Listar apenas os títulos do próprio pagador."
      },
      {
        "stepId": "consultarTitulo",
        "kind": "inspect",
        "entity": "Titulo",
        "title": "Consultar título",
        "description": "Ver valor, vencimento, origem e situação do título."
      },
      {
        "stepId": "verRecebimentos",
        "kind": "inspect",
        "entity": "Recebimento",
        "title": "Meus recebimentos",
        "description": "Ver os recebimentos já realizados nos próprios títulos."
      }
    ],
    "outcome": {
      "statement": "O pagador visualizou somente os próprios títulos e recebimentos.",
      "evidence": [
        "Títulos listados apenas do pagador autenticado",
        "Recebimentos exibidos apenas do pagador"
      ]
    }
  }
} as const satisfies Ns5Readonly<Ns5JourneyArtifact>;

export type ConsultarMeusTitulosJourneyType = typeof consultarMeusTitulosJourney;

export default consultarMeusTitulosJourney;
