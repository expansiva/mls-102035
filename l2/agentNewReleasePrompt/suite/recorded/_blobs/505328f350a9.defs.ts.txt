/// <mls fileReference="_102047_/l4/conteudo/journeys/criarConteudo.defs.ts" enhancement="_blank"/>

import type { Ns5JourneyArtifact, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const criarConteudoJourney = {
  "schemaVersion": "2026-09-10-ns5-journey-v1",
  "journeyId": "criarConteudo",
  "business": {
    "actorRef": "editor",
    "title": "Criar novo conteúdo",
    "goal": "Criar um novo arquivo markdown escolhendo pasta, título e texto",
    "entry": {
      "mode": "coldStart"
    },
    "steps": [
      {
        "stepId": "escolherPasta",
        "kind": "locate",
        "entity": "ContentFolder",
        "title": "Escolher pasta",
        "description": "Selecionar a pasta do repositório (blog, docs ou site) para o novo conteúdo."
      },
      {
        "stepId": "criarArquivo",
        "kind": "act",
        "entity": "ContentFile",
        "effect": "create",
        "title": "Criar conteúdo",
        "description": "Definir título e texto e gravar o novo arquivo markdown no repositório via módulo de integração."
      }
    ],
    "outcome": {
      "statement": "O novo conteúdo foi publicado no repositório.",
      "evidence": [
        "Novo arquivo markdown disponível na pasta escolhida",
        "Histórico de publicação criado com autor e data"
      ]
    }
  }
} as const satisfies Ns5Readonly<Ns5JourneyArtifact>;

export type CriarConteudoJourneyType = typeof criarConteudoJourney;

export default criarConteudoJourney;
