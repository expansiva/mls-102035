/// <mls fileReference="_102047_/l4/inscricaoEvento/journeys/inscreverSeEmEvento.defs.ts" enhancement="_blank"/>

import type { Ns5JourneyArtifact, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const inscreverSeEmEventoJourney = {
  "schemaVersion": "2026-09-10-ns5-journey-v1",
  "journeyId": "inscreverSeEmEvento",
  "business": {
    "actorRef": "publico",
    "title": "Inscrever-se em evento",
    "goal": "Inscrever-se em um evento publicado e saber se a vaga foi confirmada ou se a inscrição entrou na lista de espera.",
    "icon": "clipboard-list",
    "entry": {
      "mode": "contextOrLookup"
    },
    "steps": [
      {
        "stepId": "acessarEvento",
        "kind": "locate",
        "entity": "Evento",
        "title": "Acessar página do evento",
        "description": "Abra a página pública em mãos ou localize o evento publicado.",
        "icon": "search"
      },
      {
        "stepId": "consultarEvento",
        "kind": "inspect",
        "entity": "Evento",
        "title": "Consultar dados do evento",
        "description": "Confira o título, a descrição, a data e o local do evento.",
        "icon": "calendar-days"
      },
      {
        "stepId": "enviarInscricao",
        "kind": "act",
        "entity": "Inscricao",
        "effect": "create",
        "title": "Enviar dados da inscrição",
        "description": "Envie seu nome e e-mail de contato para se inscrever; o mesmo e-mail não gera outra inscrição no evento, e, se não houver vagas, a inscrição entra na lista de espera por ordem de chegada.",
        "icon": "clipboard-list"
      },
      {
        "stepId": "verResultadoInscricao",
        "kind": "inspect",
        "entity": "Inscricao",
        "title": "Ver resultado da inscrição",
        "description": "Confira se a vaga foi confirmada, se a inscrição entrou na lista de espera ou se o e-mail já estava inscrito no evento.",
        "icon": "circle-check"
      }
    ],
    "outcome": {
      "statement": "O público recebe o resultado da inscrição, sem duplicidade de e-mail no mesmo evento.",
      "evidence": [
        "Resultado exibido: vaga confirmada, inclusão na lista de espera ou aviso de inscrição já existente."
      ]
    }
  }
} as const satisfies Ns5Readonly<Ns5JourneyArtifact>;

export type InscreverSeEmEventoJourneyType = typeof inscreverSeEmEventoJourney;

export default inscreverSeEmEventoJourney;
