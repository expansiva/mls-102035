/// <mls fileReference="_102047_/l4/inscricaoEvento/journeys/acompanharInscricoes.defs.ts" enhancement="_blank"/>

import type { Ns5JourneyArtifact, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const acompanharInscricoesJourney = {
  "schemaVersion": "2026-09-10-ns5-journey-v1",
  "journeyId": "acompanharInscricoes",
  "business": {
    "actorRef": "organizador",
    "title": "Acompanhar e exportar inscrições",
    "goal": "Acompanhar as inscrições e a ocupação do evento e obter a lista de inscritos em CSV.",
    "icon": "list",
    "entry": {
      "mode": "contextOrLookup"
    },
    "steps": [
      {
        "stepId": "localizarEventoParaConsulta",
        "kind": "locate",
        "entity": "Evento",
        "title": "Localizar evento para consulta",
        "description": "Use o evento em aberto ou localize o evento cujas inscrições deseja acompanhar.",
        "icon": "search"
      },
      {
        "stepId": "verVagasOcupadas",
        "kind": "inspect",
        "entity": "Evento",
        "title": "Ver total de vagas ocupadas",
        "description": "Confira quantas vagas estão ocupadas por inscrições confirmadas.",
        "icon": "users"
      },
      {
        "stepId": "consultarInscritos",
        "kind": "inspect",
        "entity": "Inscricao",
        "title": "Consultar lista de inscritos",
        "description": "Consulte a lista de inscritos do evento.",
        "icon": "list"
      },
      {
        "stepId": "baixarListaCsv",
        "kind": "inspect",
        "entity": "Inscricao",
        "title": "Baixar lista em CSV",
        "description": "Baixe em CSV a lista de inscritos do evento já consultada.",
        "icon": "download"
      }
    ],
    "outcome": {
      "statement": "O organizador acompanha a ocupação do evento e obtém a lista de inscritos em CSV.",
      "evidence": [
        "Lista de inscritos e total de vagas ocupadas exibidos para o evento.",
        "Arquivo CSV da lista de inscritos disponível para download."
      ]
    }
  }
} as const satisfies Ns5Readonly<Ns5JourneyArtifact>;

export type AcompanharInscricoesJourneyType = typeof acompanharInscricoesJourney;

export default acompanharInscricoesJourney;
