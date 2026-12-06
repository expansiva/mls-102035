/// <mls fileReference="_102047_/l4/repoHost/integration.defs.ts" enhancement="_blank"/>

import type { Ns5IntegrationArtifact, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const repoHostIntegration = {
  "schemaVersion": "2026-11-20-ns5-integration-v5",
  "moduleName": "repoHost",
  "inbound": [],
  "outbound": [
  {
    "id": "repositoryChanged",
    "on": "RepositoryChange.create",
    "to": "any",
    "kind": "event",
    "event": "repositoryChanged",
    "entityRefs": [
      "RepositoryChange"
    ],
    "description": "Publicado quando o módulo registra uma mudança do repositório como RepositoryChange, para que outros módulos saibam que o repositório mudou."
  }
],
  "plugins": [],
  "connections": [
    {
      "connectionId": "github",
      "operationId": "listRepositoryItems",
      "direction": "call",
      "usedBy": [
        "listRepositoryContent.listItems",
        "readFile.locateFile",
        "writeFile.locateItem"
      ],
      "description": "Lista as pastas e os arquivos do repositório para exibir o conteúdo e para localizar o arquivo ou a pasta desejada.",
      "entityRefs": [
        "RepositoryItem",
        "File"
      ],
      "effect": "list"
    },
    {
      "connectionId": "github",
      "operationId": "readFile",
      "direction": "call",
      "usedBy": [
        "readFile.readFileContent"
      ],
      "description": "Lê o conteúdo do arquivo selecionado do repositório.",
      "entityRefs": [
        "File"
      ],
      "effect": "read"
    },
    {
      "connectionId": "github",
      "operationId": "writeFile",
      "direction": "call",
      "usedBy": [
        "writeFile.writeFileContent"
      ],
      "description": "Grava um arquivo novo ou alterado no repositório com a mensagem de registro.",
      "entityRefs": [
        "File"
      ],
      "effect": "create"
    },
    {
      "connectionId": "github",
      "operationId": "repositoryChanged",
      "direction": "serve",
      "usedBy": [
        "Registra o aviso de mudança recebido do repositório como RepositoryChange."
      ],
      "description": "O GitHub avisa o módulo quando o repositório muda; o módulo registra o aviso como RepositoryChange para revisão.",
      "entityEffects": [
        {
          "entityId": "RepositoryChange",
          "effects": [
            "create"
          ]
        }
      ]
    }
  ],
  "externalSystems": [
    {
      "id": "github",
      "title": "GitHub",
      "description": "Serviço que hospeda o repositório de conteúdo da empresa. O módulo lista as pastas e os arquivos, lê um arquivo, grava um arquivo novo ou alterado com mensagem de registro e recebe o aviso quando o repositório muda.",
      "settings": [
        {
          "id": "repository",
          "title": "Repositório",
          "description": "Qual é o repositório de conteúdo do GitHub usado pela empresa.",
          "secret": false
        },
        {
          "id": "accessKey",
          "title": "Chave de acesso",
          "description": "Chave que dá acesso ao serviço de hospedagem do repositório.",
          "secret": true
        }
      ],
      "operations": [
        {
          "operationId": "listRepositoryItems",
          "direction": "call",
          "description": "Lista as pastas e os arquivos do repositório configurado."
        },
        {
          "operationId": "readFile",
          "direction": "call",
          "description": "Lê o conteúdo de um arquivo do repositório."
        },
        {
          "operationId": "writeFile",
          "direction": "call",
          "description": "Grava um arquivo novo ou alterado no repositório com a mensagem de registro."
        },
        {
          "operationId": "repositoryChanged",
          "direction": "serve",
          "description": "O GitHub avisa o módulo quando o repositório muda."
        }
      ]
    }
  ]
} as const satisfies Ns5Readonly<Ns5IntegrationArtifact>;

export type RepoHostIntegrationType = typeof repoHostIntegration;

export default repoHostIntegration;
