/// <mls fileReference="_102047_/l4/conteudo/journeys/explorarConteudo.defs.ts" enhancement="_blank"/>

import type { Ns5JourneyArtifact, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const explorarConteudoJourney = {
  "schemaVersion": "2026-09-10-ns5-journey-v1",
  "journeyId": "explorarConteudo",
  "business": {
    "actorRef": "editor",
    "title": "Explorar conteúdo",
    "goal": "Navegar pelas pastas do repositório e ler arquivos markdown",
    "entry": {
      "mode": "coldStart"
    },
    "steps": [
      {
        "stepId": "localizarPasta",
        "kind": "locate",
        "entity": "ContentFolder",
        "title": "Explorar pastas",
        "description": "Navegar pelas pastas blog, docs e site do repositório de conteúdo."
      },
      {
        "stepId": "lerArquivo",
        "kind": "inspect",
        "entity": "ContentFile",
        "title": "Ler arquivo",
        "description": "Abrir e ler o conteúdo markdown do arquivo selecionado."
      }
    ],
    "outcome": {
      "statement": "O editor visualiza o conteúdo publicado no repositório.",
      "evidence": [
        "Arquivo markdown exibido com o conteúdo atual do repositório"
      ]
    }
  }
} as const satisfies Ns5Readonly<Ns5JourneyArtifact>;

export type ExplorarConteudoJourneyType = typeof explorarConteudoJourney;

export default explorarConteudoJourney;
