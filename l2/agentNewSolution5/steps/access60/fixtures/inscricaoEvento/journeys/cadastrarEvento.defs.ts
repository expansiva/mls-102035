/// <mls fileReference="_102047_/l4/inscricaoEvento/journeys/cadastrarEvento.defs.ts" enhancement="_blank"/>

import type { Ns5JourneyArtifact, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const cadastrarEventoJourney = {
  "schemaVersion": "2026-09-10-ns5-journey-v1",
  "journeyId": "cadastrarEvento",
  "business": {
    "actorRef": "organizador",
    "title": "Cadastrar evento",
    "goal": "Cadastrar um evento com os dados necessários para publicação.",
    "icon": "calendar-plus",
    "entry": {
      "mode": "coldStart"
    },
    "steps": [
      {
        "stepId": "cadastrarEvento",
        "kind": "act",
        "entity": "Evento",
        "effect": "create",
        "title": "Cadastrar novo evento",
        "description": "Informe o título, a descrição, a data, o local e o número de vagas e salve o evento sem publicá-lo.",
        "icon": "calendar-plus"
      }
    ],
    "outcome": {
      "statement": "O evento fica cadastrado e pronto para publicação.",
      "evidence": [
        "Evento salvo com título, descrição, data, local e número de vagas.",
        "Evento ainda não disponível para inscrições públicas."
      ]
    }
  }
} as const satisfies Ns5Readonly<Ns5JourneyArtifact>;

export type CadastrarEventoJourneyType = typeof cadastrarEventoJourney;

export default cadastrarEventoJourney;
