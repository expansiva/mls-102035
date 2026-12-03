/// <mls fileReference="_102047_/l4/inscricaoEvento/journeys/cancelarInscricao.defs.ts" enhancement="_blank"/>

import type { Ns5JourneyArtifact, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const cancelarInscricaoJourney = {
  "schemaVersion": "2026-09-10-ns5-journey-v1",
  "journeyId": "cancelarInscricao",
  "business": {
    "actorRef": "publico",
    "title": "Cancelar inscrição",
    "goal": "Cancelar a própria inscrição no evento.",
    "icon": "circle-x",
    "entry": {
      "mode": "contextOrLookup"
    },
    "steps": [
      {
        "stepId": "localizarPropriaInscricao",
        "kind": "locate",
        "entity": "Inscricao",
        "title": "Localizar a própria inscrição",
        "description": "Abra a própria inscrição em mãos ou localize-a no contexto do evento.",
        "icon": "search"
      },
      {
        "stepId": "cancelarPropriaInscricao",
        "kind": "act",
        "entity": "Inscricao",
        "effect": "transition",
        "transitionRef": "cancelar",
        "title": "Cancelar minha inscrição",
        "description": "Cancele a própria inscrição; se ela ocupava uma vaga e houver lista de espera, a primeira inscrição da fila é promovida automaticamente.",
        "icon": "circle-x"
      }
    ],
    "outcome": {
      "statement": "A inscrição é cancelada e, quando aplicável, a vaga é repassada à primeira pessoa da lista de espera.",
      "evidence": [
        "Confirmação de cancelamento da própria inscrição.",
        "Quando uma vaga é liberada e há fila, a primeira inscrição em espera passa a confirmada."
      ]
    }
  }
} as const satisfies Ns5Readonly<Ns5JourneyArtifact>;

export type CancelarInscricaoJourneyType = typeof cancelarInscricaoJourney;

export default cancelarInscricaoJourney;
