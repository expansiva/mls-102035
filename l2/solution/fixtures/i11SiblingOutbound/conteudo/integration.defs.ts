/// <mls fileReference="_102047_/l4/conteudo/integration.defs.ts" enhancement="_blank"/>

import type { Ns5IntegrationArtifact, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const conteudoIntegration = {
  "schemaVersion": "2026-11-20-ns5-integration-v5",
  "moduleName": "conteudo",
  "inbound": [
  {
    "id": "repositoryChanged",
    "from": "repoHost",
    "kind": "event",
    "event": "repositoryChanged",
    "entityRefs": [],
    "description": "O módulo repoHost publica repositoryChanged quando o repositório de conteúdo muda; o módulo atualiza a lista de pastas e arquivos markdown.",
    "entityEffects": []
  }
],
  "outbound": [],
  "plugins": [],
  "connections": [
    {
      "connectionId": "github",
      "operationId": "listRepositoryItems",
      "direction": "call",
      "usedBy": [
        "explorarConteudo.localizarPasta",
        "criarConteudo.escolherPasta",
        "editarSalvarArquivo.abrirArquivo"
      ],
      "description": "Lista as pastas e os arquivos markdown do repositório de conteúdo para o editor navegar pelas pastas blog, docs e site e localizar os arquivos.",
      "entityRefs": [
        "ContentFolder",
        "ContentFile"
      ],
      "effect": "list"
    },
    {
      "connectionId": "github",
      "operationId": "readFile",
      "direction": "call",
      "usedBy": [
        "explorarConteudo.lerArquivo",
        "editarSalvarArquivo.revisarConteudo"
      ],
      "description": "Lê o conteúdo markdown de um arquivo do repositório para o editor visualizar e revisar antes de editar.",
      "entityRefs": [
        "ContentFile"
      ],
      "effect": "read"
    },
    {
      "connectionId": "github",
      "operationId": "writeFile",
      "direction": "call",
      "usedBy": [
        "criarConteudo.criarArquivo",
        "publicarNovoConteudo.criarArquivo",
        "editarSalvarArquivo.salvarAlteracoes",
        "publicarEdicao.editarArquivo"
      ],
      "description": "Grava um arquivo markdown novo ou alterado no repositório de conteúdo, na pasta escolhida, com o título, o texto e a mensagem de registro da edição."
    }
  ]
} as const satisfies Ns5Readonly<Ns5IntegrationArtifact>;

export type ConteudoIntegrationType = typeof conteudoIntegration;

export default conteudoIntegration;
