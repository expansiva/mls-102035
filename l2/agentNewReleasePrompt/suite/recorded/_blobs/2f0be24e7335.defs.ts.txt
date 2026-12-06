/// <mls fileReference="_102047_/l4/repoHost/access.defs.ts" enhancement="_blank"/>

import type { Ns5AccessArtifact, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const repoHostAccess = {
  "schemaVersion": "2026-09-12-ns5-access-v3",
  "moduleName": "repoHost",
  "actors": [
    {
      "actorId": "administrador",
      "kind": "internal",
      "origin": "named",
      "title": "Administrador",
      "description": "Administrador que informa qual é o repositório e a chave de acesso do serviço de hospedagem de conteúdo (GitHub).",
      "personEntity": ""
    }
  ],
  "grants": [
    {
      "grantId": "administraRepositorioConteudo",
      "actorRef": "administrador",
      "title": "Administração do repositório de conteúdo",
      "description": "Permite ao administrador configurar o repositório e a chave de acesso, listar pastas e arquivos, ler e gravar arquivos e revisar os avisos de mudança recebidos do serviço de hospedagem.",
      "entityRefs": [
        "Repository",
        "RepositoryItem",
        "File",
        "RepositoryChange"
      ],
      "dataScope": {
        "mode": "organization",
        "description": "Registros de toda a organização, sem vínculo a uma pessoa."
      },
      "disclosure": {
        "mode": "fieldsOnly",
        "description": "O administrador vê toda a configuração do repositório e os registros de pastas, arquivos e mudanças, exceto a chave de acesso, que nunca é devolvida pela tela; a tela apenas aceita informar uma nova chave.",
        "deniedFields": [
          "Repository.details.accessKey"
        ]
      }
    }
  ]
} as const satisfies Ns5Readonly<Ns5AccessArtifact>;

export type RepoHostAccessType = typeof repoHostAccess;

export default repoHostAccess;
