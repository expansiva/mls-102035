/// <mls fileReference="_102047_/l4/inscricaoEvento/journeys/publicarEvento.defs.ts" enhancement="_blank"/>

import type { Ns5JourneyArtifact, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const publicarEventoJourney = {
  "schemaVersion": "2026-09-10-ns5-journey-v1",
  "journeyId": "publicarEvento",
  "business": {
    "actorRef": "organizador",
    "title": "Publicar evento",
    "goal": "Disponibilizar a página do evento para receber inscrições do público.",
    "icon": "globe",
    "entry": {
      "mode": "contextOrLookup"
    },
    "steps": [
      {
        "stepId": "localizarEvento",
        "kind": "locate",
        "entity": "Evento",
        "title": "Localizar evento cadastrado",
        "description": "Use o evento em aberto ou localize o evento cadastrado que deseja publicar.",
        "icon": "search"
      },
      {
        "stepId": "publicarEvento",
        "kind": "act",
        "entity": "Evento",
        "effect": "transition",
        "transitionRef": "publicar",
        "title": "Publicar o evento",
        "description": "Publique o evento para tornar sua página pública e permitir inscrições.",
        "icon": "globe"
      }
    ],
    "outcome": {
      "statement": "O público pode acessar a página do evento e se inscrever.",
      "evidence": [
        "Evento com status de publicado.",
        "Página pública acessível e apta a receber inscrições."
      ]
    }
  }
} as const satisfies Ns5Readonly<Ns5JourneyArtifact>;

export type PublicarEventoJourneyType = typeof publicarEventoJourney;

export default publicarEventoJourney;
