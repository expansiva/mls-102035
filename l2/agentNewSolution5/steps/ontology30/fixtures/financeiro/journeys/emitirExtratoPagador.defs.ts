/// <mls fileReference="_102047_/l4/financeiro/journeys/emitirExtratoPagador.defs.ts" enhancement="_blank"/>

import type { Ns5JourneyArtifact, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const emitirExtratoPagadorJourney = {
  "schemaVersion": "2026-09-10-ns5-journey-v1",
  "journeyId": "emitirExtratoPagador",
  "business": {
    "actorRef": "gerenteFinanceiro",
    "title": "Emitir extrato por pagador",
    "goal": "Emitir um extrato dos títulos e recebimentos de um pagador.",
    "icon": "file-text",
    "entry": {
      "mode": "contextOrLookup"
    },
    "steps": [
      {
        "stepId": "localizarPagador",
        "kind": "locate",
        "entity": "Pagador",
        "title": "Localizar pagador do extrato",
        "description": "Use o pagador já selecionado ou localize aquele para o qual deseja emitir o extrato.",
        "icon": "search"
      },
      {
        "stepId": "conferirTitulosExtrato",
        "kind": "inspect",
        "entity": "TituloReceber",
        "title": "Conferir títulos do pagador",
        "description": "Confira os títulos do pagador, com origem, vencimento, valor e saldo em aberto.",
        "icon": "files"
      },
      {
        "stepId": "conferirRecebimentosExtrato",
        "kind": "inspect",
        "entity": "Recebimento",
        "title": "Conferir recebimentos do pagador",
        "description": "Confira os recebimentos vinculados aos títulos do pagador, incluindo os parciais e os estornados.",
        "icon": "receipt"
      },
      {
        "stepId": "emitirExtrato",
        "kind": "inspect",
        "entity": "TituloReceber",
        "title": "Emitir extrato do pagador",
        "description": "Emita o extrato com os títulos e os respectivos recebimentos que acabou de consultar.",
        "icon": "file-down"
      }
    ],
    "outcome": {
      "statement": "O gerente obtém um extrato consolidado dos títulos e recebimentos de um pagador.",
      "evidence": [
        "Extrato emitido para o pagador selecionado.",
        "Títulos, recebimentos vinculados e saldos em aberto apresentados no extrato."
      ]
    }
  }
} as const satisfies Ns5Readonly<Ns5JourneyArtifact>;

export type EmitirExtratoPagadorJourneyType = typeof emitirExtratoPagadorJourney;

export default emitirExtratoPagadorJourney;
