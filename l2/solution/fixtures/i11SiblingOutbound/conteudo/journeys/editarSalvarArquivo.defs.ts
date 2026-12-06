/// <mls fileReference="_102047_/l4/conteudo/journeys/editarSalvarArquivo.defs.ts" enhancement="_blank"/>

import type { Ns5JourneyArtifact, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const editarSalvarArquivoJourney = {
  "schemaVersion": "2026-09-10-ns5-journey-v1",
  "journeyId": "editarSalvarArquivo",
  "business": {
    "actorRef": "editor",
    "title": "Editar e salvar arquivo",
    "goal": "Alterar um arquivo markdown e gravar no repositório",
    "entry": {
      "mode": "contextOrLookup"
    },
    "steps": [
      {
        "stepId": "abrirArquivo",
        "kind": "locate",
        "entity": "ContentFile",
        "title": "Abrir arquivo",
        "description": "Localizar o arquivo markdown a ser editado."
      },
      {
        "stepId": "revisarConteudo",
        "kind": "inspect",
        "entity": "ContentFile",
        "title": "Revisar conteúdo",
        "description": "Ler o conteúdo atual do arquivo antes de editar."
      },
      {
        "stepId": "salvarAlteracoes",
        "kind": "act",
        "entity": "ContentFile",
        "effect": "update",
        "title": "Salvar alterações",
        "description": "Gravar as alterações do arquivo no repositório de conteúdo via módulo de integração."
      }
    ],
    "outcome": {
      "statement": "O arquivo editado foi gravado no repositório de conteúdo.",
      "evidence": [
        "Alterações persistidas no repositório via módulo de integração",
        "Histórico de publicação atualizado com autor e data"
      ]
    }
  }
} as const satisfies Ns5Readonly<Ns5JourneyArtifact>;

export type EditarSalvarArquivoJourneyType = typeof editarSalvarArquivoJourney;

export default editarSalvarArquivoJourney;
